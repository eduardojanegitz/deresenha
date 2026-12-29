import type { Accessory } from "@/engine/core";
import { EXTRA_DEFAULT_THEMES } from "@/rooms/extra";
import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { RuleError, type PieceKind } from "@/engine/core";
import { createRoomState, filmMoments, joinRoom, reduceRoom, rejoinRoom, viewRoom, viewRoomForTv, type RoomAction, type RoomState, type RoomView, type TvView } from "@/rooms/room";
import { CODE_ALPHABET, CODE_LENGTH } from "@/rooms/schema";
import { contentFor } from "./content";
import { createRoomCache } from "./roomCache";
import { after } from "next/server";
import { getGame } from "@/games/registry";
import { db } from "./db";
import { notifyRoom, pushEnabled } from "./push";
import { apagarNaTurma, guardarNovas, temNovas } from "./timinho";
import { countAfter } from "./usage";
import { roomUsage } from "@/usage/events";

/**
 * Serviço do Modo Sala: carrega o estado, aplica a regra pura (src/rooms/room.ts) e salva
 * com controle de versão. Duas ações simultâneas nunca se sobrescrevem: a segunda é
 * reaplicada sobre o estado novo. Uma ação repetida (mesmo id) é aplicada uma vez só.
 */

export class RoomError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const ROOM_TTL = "6 hours";
/** Conteúdo publicado no painel (com cache curto e reserva embutida). */
async function roomContent() {
  const [nota, infiltrado, quiz, prefere, limite, mentira, quem] = await Promise.all([
    contentFor("nota"),
    contentFor("infiltrado"),
    contentFor("quiz"),
    contentFor("voce-prefere"),
    contentFor("limite"),
    contentFor("mentira"),
    contentFor("quem-sou-eu"),
  ]);
  const ids = (b: { themes: { id: string }[] }) => b.themes.map((t) => t.id);
  return {
    pools: { nota: nota.challenges, infiltrado: infiltrado.challenges, quiz: quiz.challenges, prefere: prefere.challenges, limite: limite.challenges, mentira: mentira.challenges, quem: quem.challenges },
    themes: { nota: ids(nota), infiltrado: ids(infiltrado), quiz: ids(quiz), "voce-prefere": ids(prefere), limite: ids(limite), mentira: ids(mentira), "quem-sou-eu": ids(quem), ...EXTRA_DEFAULT_THEMES },
  };
}
/** Atualiza "visto por último" no máximo a cada tantos ms, para não escrever a cada consulta. */
const HEARTBEAT_EVERY_MS = 8_000;

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
const newToken = () => randomBytes(24).toString("base64url");
const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

interface RoomRow {
  id: string;
  version: number;
  state: RoomState;
  expired: boolean;
}

const copies = createRoomCache<RoomState>();
const NO_ROOM = "00000000-0000-0000-0000-000000000000";

async function loadRoom(code: string): Promise<RoomRow> {
  const rows = (await db()`select id, version, state, expires_at < now() as expired from rooms where code = ${code}`) as RoomRow[];
  const row = rows[0];
  if (!row) throw new RoomError(404, "not-found", "Não encontramos uma sala com esse código. Confira as letras.");
  if (row.expired) throw new RoomError(410, "expired", "Essa sala expirou. Crie uma nova para jogar.");
  return row;
}

interface Context {
  row: RoomRow;
  playerId: string;
  presence: Record<string, number>;
  /** A ação com este id já foi aplicada antes (envio repetido). */
  dup: boolean;
}

/**
 * Tudo que uma consulta ou ação precisa, numa ida só ao banco: a sala, quem está pedindo
 * (pela credencial), a presença de todos e se a ação já foi aplicada. Atualiza o "visto
 * por último" de quem pede no mesmo comando (só se o último sinal for antigo).
 * Quando o celular já tem a versão atual, o estado não é enviado de volta.
 */
async function loadContext(code: string, token: string | null, opts: { knownVersion?: number; clientActionId?: string } = {}): Promise<Context> {
  if (!token) throw new RoomError(401, "no-token", "Entre na sala com um apelido para continuar.");
  const known = opts.knownVersion ?? null;
  const copy = copies.get(code);
  const rows = (await db()`
    with r as (
      select id, version, case when version = ${known}::int or (id = ${copy?.id ?? NO_ROOM}::uuid and version = ${copy?.version ?? null}::int) then null else state end as state, expires_at < now() as expired
      from rooms where code = ${code}
    ),
    me as (
      select p.id, p.last_seen from room_players p join r on p.room_id = r.id where p.token_hash = ${hashToken(token)}
    ),
    hb as (
      update room_players set last_seen = now()
      where id = (select id from me) and (select last_seen from me) < now() - ${`${HEARTBEAT_EVERY_MS} milliseconds`}::interval
      returning id
    )
    select r.id, r.version, r.state, r.expired,
      (select id from me) as me,
      (select coalesce(json_object_agg(p.id, extract(epoch from p.last_seen) * 1000), '{}'::json) from room_players p where p.room_id = r.id and r.version is distinct from ${known}::int) as presence,
      exists (select 1 from room_actions a where a.room_id = r.id and a.client_action_id = ${opts.clientActionId ?? null}) as dup
    from r`) as (RoomRow & { me: string | null; presence: Record<string, number | string>; dup: boolean })[];
  const ctx = rows[0];
  if (!ctx) throw new RoomError(404, "not-found", "Não encontramos uma sala com esse código. Confira as letras.");
  if (ctx.expired) throw new RoomError(410, "expired", "Essa sala expirou. Crie uma nova para jogar.");
  if (!ctx.me) throw new RoomError(401, "bad-token", "Sua entrada nesta sala não vale mais. Entre de novo com um apelido.");
  const presence = Object.fromEntries(Object.entries(ctx.presence).map(([k, v]) => [k, Number(v)]));
  return { row: { id: ctx.id, version: ctx.version, state: current(code, ctx, copy), expired: false }, playerId: ctx.me, presence, dup: ctx.dup };
}

/** O estado que veio do banco (e fica guardado) ou, se ele só confirmou a versão, a cópia daqui. */
function current(code: string, row: { id: string; version: number; state: RoomState | null }, copy: ReturnType<typeof copies.get>): RoomState {
  if (row.state) copies.put(code, row.id, row.version, row.state);
  // Sem estado e sem cópia, quem perguntou já tem esta versão e não vai usar o estado.
  return row.state ?? copy?.state ?? (null as unknown as RoomState);
}

/** Momentos do Filme da noite, para quem está na sala. */
export async function getFilm(code: string, token: string | null) {
  const { row } = await loadContext(code, token);
  countAfter({ event: "recurso", detail: "filme" });
  return filmMoments(row.state);
}

/** Confere a credencial e devolve a sala e quem é (para rotas que não mexem no jogo). */
export async function authRoom(code: string, token: string | null) {
  const { row, playerId } = await loadContext(code, token);
  return { roomId: row.id, playerId };
}

function ruleToRoomError(e: unknown): never {
  if (e instanceof RuleError) throw new RoomError(e.code === "closed" ? 410 : 409, e.code, e.message);
  throw e;
}

/** Salva um novo estado somente se a versão ainda for a que lemos. */
async function save(row: RoomRow, next: RoomState): Promise<boolean> {
  const rows = (await db()`
    update rooms set state = ${JSON.stringify(next)}::jsonb, version = version + 1, status = ${next.status},
      updated_at = now(), expires_at = now() + ${ROOM_TTL}::interval
    where id = ${row.id} and version = ${row.version}
    returning version`) as { version: number }[];
  return rows.length > 0;
}

async function cleanupExpired() {
  // Apaga salas expiradas há mais de um dia (cascata remove participantes e ações).
  await db()`delete from rooms where expires_at < now() - interval '1 day'`;
}

/* ---------- operações públicas ---------- */

export async function createRoom(input: { nickname: string; piece: PieceKind; accessory?: Accessory | null }) {
  if (Math.random() < 0.1) await cleanupExpired().catch(() => {});
  const playerId = randomUUID();
  const token = newToken();
  const { themes } = await roomContent();
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = newCode();
    const state = createRoomState(code, { id: playerId, nickname: input.nickname.trim(), piece: input.piece, accessory: input.accessory ?? null }, Date.now(), themes);
    try {
      // Sala e credencial do anfitrião nascem juntas, numa transação.
      await db().transaction((sql) => [
        sql`insert into rooms (code, game, status, state) values (${code}, 'sala', 'lobby', ${JSON.stringify(state)}::jsonb)`,
        sql`insert into room_players (id, room_id, token_hash) select ${playerId}, id, ${hashToken(token)} from rooms where code = ${code}`,
      ]);
      countAfter({ event: "sala", detail: "" });
      return { code, token, playerId };
    } catch (e) {
      if (e instanceof Error && /duplicate key|unique/i.test(e.message)) continue; // código já usado: sorteia outro
      throw e;
    }
  }
  throw new RoomError(503, "busy", "Não conseguimos gerar um código agora. Tente de novo.");
}

export async function joinRoomByCode(code: string, input: { nickname: string; piece: PieceKind; accessory?: Accessory | null }, existingToken: string | null) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await loadRoom(code);
    // Reentrada: o celular já tem uma credencial válida para esta sala.
    if (existingToken) {
      const found = (await db()`select id from room_players where room_id = ${row.id} and token_hash = ${hashToken(existingToken)}`) as { id: string }[];
      if (found[0]) {
        let next: RoomState;
        try {
          next = rejoinRoom(row.state, found[0].id);
        } catch (e) {
          ruleToRoomError(e);
        }
        if (next === row.state || (await save(row, next))) return { code, token: existingToken, playerId: found[0].id };
        continue;
      }
    }
    const playerId = randomUUID();
    const token = newToken();
    let next: RoomState;
    try {
      next = joinRoom(row.state, { id: playerId, nickname: input.nickname, piece: input.piece, accessory: input.accessory ?? null }, Date.now());
    } catch (e) {
      ruleToRoomError(e);
    }
    const rows = (await db()`
      with upd as (
        update rooms set state = ${JSON.stringify(next)}::jsonb, version = version + 1, updated_at = now(), expires_at = now() + ${ROOM_TTL}::interval
        where id = ${row.id} and version = ${row.version} returning id
      )
      insert into room_players (id, room_id, token_hash) select ${playerId}, id, ${hashToken(token)} from upd
      returning id`) as { id: string }[];
    if (rows[0]) {
      countAfter({ event: "entrou", detail: "" });
      return { code, token, playerId };
    }
  }
  throw new RoomError(409, "busy", "A sala está movimentada. Tente entrar de novo.");
}

export async function getView(code: string, token: string | null, knownVersion?: number): Promise<{ version: number; view: RoomView | null }> {
  const { row, playerId, presence } = await loadContext(code, token, { knownVersion });
  if (knownVersion === row.version) return { version: row.version, view: null };
  return { version: row.version, view: viewRoom(row.state, playerId, presence, Date.now()) };
}

/**
 * O telão pergunta só pelo código, sem credencial: não é jogador, não ocupa lugar e não pode
 * agir. O que ele recebe é o que já pode aparecer na frente de todo mundo (`viewRoomForTv`).
 */
export async function getTvView(code: string, knownVersion?: number): Promise<{ version: number; view: TvView | null }> {
  const known = knownVersion ?? null;
  const copy = copies.get(code);
  const rows = (await db()`
    select r.id, r.version, case when r.version = ${known}::int or (r.id = ${copy?.id ?? NO_ROOM}::uuid and r.version = ${copy?.version ?? null}::int) then null else r.state end as state, r.expires_at < now() as expired,
      (select coalesce(json_object_agg(p.id, extract(epoch from p.last_seen) * 1000), '{}'::json) from room_players p where p.room_id = r.id and r.version is distinct from ${known}::int) as presence
    from rooms r where r.code = ${code}`) as (Omit<RoomRow, "state"> & { state: RoomState | null; presence: Record<string, number | string> })[];
  const row = rows[0];
  if (!row) throw new RoomError(404, "not-found", "Não encontramos uma sala com esse código. Confira as letras.");
  if (row.expired) throw new RoomError(410, "expired", "Essa sala expirou. Crie uma nova para jogar.");
  if (row.version === known) return { version: row.version, view: null };
  const state = current(code, row, copy);
  // Sem versão conhecida, é uma TV abrindo a sala agora.
  if (known === null) countAfter({ event: "recurso", detail: "tv" });
  const presence = Object.fromEntries(Object.entries(row.presence).map(([k, v]) => [k, Number(v)]));
  return { version: row.version, view: viewRoomForTv(state, presence, Date.now()) };
}

export async function act(code: string, token: string | null, clientActionId: string, action: RoomAction) {
  for (let attempt = 0; attempt < 5; attempt++) {
    // Uma ida ao banco para ler (sala, credencial, presença, repetição) e outra para gravar.
    const [{ row, playerId, presence, dup }, content] = await Promise.all([loadContext(code, token, { clientActionId }), roomContent()]);
    if (dup) return { version: row.version, view: viewRoom(row.state, playerId, presence, Date.now()) };
    const now = Date.now();
    let next: RoomState;
    try {
      next = reduceRoom(row.state, playerId, action, { now, rng: Math.random, pools: content.pools, presence });
    } catch (e) {
      ruleToRoomError(e);
    }
    // Figurinha apagada some primeiro da turma permanente. Se isso falhar, ela continua à vista e dá para tentar de novo.
    if (action.type === "baralho" && action.op === "apagar" && row.state.turma) await apagarNaTurma(row.state.turma.id, action.id, code);
    // Registro da ação e novo estado na mesma instrução: ou os dois acontecem, ou nenhum.
    // A linha da sala é travada e a versão conferida antes de registrar a ação.
    const rows = (await db()`
      with cur as (select id from rooms where id = ${row.id} and version = ${row.version} for update),
      ins as (
        insert into room_actions (room_id, client_action_id, player_id, type, version_after)
        select id, ${clientActionId}, ${playerId}, ${action.type}, ${row.version + 1} from cur
        on conflict do nothing returning room_id
      )
      update rooms set state = ${JSON.stringify(next)}::jsonb, version = version + 1, status = ${next.status},
        updated_at = now(), expires_at = now() + ${ROOM_TTL}::interval
      where id = ${row.id} and exists (select 1 from ins)
      returning version`) as { version: number }[];
    if (rows[0]) {
      copies.put(code, row.id, rows[0].version, next);
      countAfter(...roomUsage(row.state, next));
      if (temNovas(next)) after(() => guardarNovas(code).catch(() => {}));
      // A partida começou: avisa quem pediu (notificação push), depois de responder.
      if (row.state.status !== "playing" && next.status === "playing" && pushEnabled()) {
        const name = getGame(next.game)?.name ?? "A partida";
        after(() => notifyRoom(row.id, playerId, { title: "A partida começou!", body: `${name} na sala ${code}. Toque para entrar.`, url: `/sala/${code}`, tag: `sala-${code}` }));
      }
      return { version: rows[0].version, view: viewRoom(next, playerId, presence, now) };
    }
    // Nada salvo: ou outra ação passou na frente (tenta de novo) ou é repetida (o laço detecta).
  }
  throw new RoomError(409, "busy", "Muita coisa ao mesmo tempo. Tente de novo.");
}

