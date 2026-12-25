import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import { TURMA_MICOS } from "@/content/bolsa-turma";
import { RuleError, type Accessory, type PieceKind } from "@/engine/core";
import { createTurma, joinTurma, reduceTurma, syncTurma, turmaDueAt, viewTurma, type TurmaAction, type TurmaCtx, type TurmaState, type TurmaView } from "@/engine/turma";
import { CODE_ALPHABET } from "@/rooms/schema";
import { DEVICE_CODE_LENGTH, INVITE_LENGTH } from "@/turma/schema";
import { db } from "./db";
import { RoomError } from "./rooms";
import { esquecerNoTiminho, esquecerTudoNoTiminho } from "./timinho";

/**
 * Serviço da Bolsa da Turma. Mesmo modelo das salas (./rooms): lê o estado, aplica a regra pura
 * (src/engine/turma.ts) e grava só se a versão ainda for a que leu.
 *
 * Quem é quem vem de um cookie do servidor, um por aparelho, com conta em uma ou mais turmas. O
 * banco guarda só o hash do cookie, do link pessoal e do código curto.
 */

const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const secret = () => randomBytes(24).toString("base64url");
const code = (length: number) => Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
const CODE_TTL = "10 minutes";

export interface Face {
  nickname: string;
  piece: PieceKind;
  accessory?: Accessory | null;
}
const ctxAt = (now: number): TurmaCtx => ({ now, rng: Math.random, micos: TURMA_MICOS });
const iso = (at: number) => new Date(at).toISOString();

const denied = () => new RoomError(401, "no-access", "Este aparelho não está nesta turma. Entre pelo convite ou com o seu link.");
const busy = () => new RoomError(409, "busy", "Muita coisa ao mesmo tempo. Tente de novo.");

/** Outra pessoa passou na frente: espera um tiquinho, cada uma o seu, e refaz a conta. */
const wait = (attempt: number) => new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * (attempt + 1)));

/** Regra quebrada vira resposta com a mensagem dela. */
function rule<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof RuleError) throw new RoomError(409, e.code, e.message);
    throw e;
  }
}

interface Row {
  id: string;
  version: number;
  invite: string;
  state: TurmaState;
}
interface Context {
  row: Row;
  me: string;
  dup: boolean;
}

/** A turma, quem pede e se a ação já foi aplicada, numa ida só. O estado só vem se mudou ou se algo venceu. */
async function load(id: string, token: string | null, opts: { known?: number; actionId?: string } = {}): Promise<Omit<Context, "row"> & { row: Omit<Row, "state"> & { state: TurmaState | null } }> {
  if (!token) throw denied();
  const rows = (await db()`
    with me as (
      select p.id, p.last_seen from turma_pessoas p join turma_aparelhos a on a.pessoa_id = p.id
      where p.turma_id = ${id}::uuid and a.token_hash = ${hash(token)} limit 1
    ),
    hb as (
      update turma_pessoas set last_seen = now() where id = (select id from me) and last_seen < now() - interval '10 minutes' returning id
    )
    select t.id, t.version, t.invite, (select id from me) as me,
      case when t.version = ${opts.known ?? null}::int and t.due_at > now() then null else t.state end as state,
      exists (select 1 from turma_acoes x where x.turma_id = t.id and x.client_action_id = ${opts.actionId ?? null}) as dup
    from turmas t where t.id = ${id}::uuid`) as (Row & { me: string | null; dup: boolean })[];
  const r = rows[0];
  // Turma que não existe e turma dos outros dão a mesma resposta.
  if (!r?.me) throw denied();
  return { row: { id: r.id, version: r.version, invite: r.invite, state: r.state }, me: r.me, dup: r.dup };
}

/** Só confere de quem é o aparelho. */
export const contaDe = async (id: string, token: string | null) => (await load(id, token)).me;

export interface TurmaReply {
  version: number;
  /** Nulo: nada mudou desde a versão que o aparelho já tem. */
  view: (TurmaView & { invite: string }) | null;
}
const reply = (version: number, invite: string, state: TurmaState, me: string, now: number): TurmaReply => ({ version, view: { ...viewTurma(state, me, now), invite } });

/* ---------- criar e entrar ---------- */

/** O cookie deste aparelho, se o servidor o conhece. Um inventado nunca é aproveitado. */
async function knownToken(token: string | null) {
  if (!token) return null;
  const rows = await db()`select 1 from turma_aparelhos where token_hash = ${hash(token)} limit 1`;
  return rows.length > 0 ? token : null;
}

export async function cleanup() {
  await db()`delete from turma_acoes where created_at < now() - interval '2 days'`;
  await db()`delete from turma_codigos where expires_at < now()`;
}

export async function newTurma(input: Face & { name: string }, current: string | null) {
  if (Math.random() < 0.1) await cleanup().catch(() => {});
  const token = (await knownToken(current)) ?? secret();
  const [id, me] = [randomUUID(), randomUUID()];
  const state = rule(() => createTurma(input.name, { id: me, nickname: input.nickname, piece: input.piece, accessory: input.accessory ?? null }, Date.now()));
  await db().transaction((sql) => [
    sql`insert into turmas (id, invite, state, due_at) values (${id}, ${code(INVITE_LENGTH)}, ${JSON.stringify(state)}::jsonb, ${iso(turmaDueAt(state))})`,
    sql`insert into turma_pessoas (id, turma_id) values (${me}, ${id})`,
    sql`insert into turma_aparelhos (token_hash, pessoa_id) values (${hash(token)}, ${me})`,
  ]);
  return { id, token };
}

async function byInvite(invite: string): Promise<Row> {
  const rows = (await db()`select id, version, invite, state from turmas where invite = ${invite}`) as Row[];
  if (!rows[0]) throw new RoomError(404, "invite", "Esse convite não vale mais. Peça o link novo para a turma.");
  return rows[0];
}
const memberOf = async (id: string, token: string | null) => !!token && (await db()`select 1 from turma_aparelhos a join turma_pessoas p on p.id = a.pessoa_id where p.turma_id = ${id} and a.token_hash = ${hash(token)}`).length > 0;

/** O que o convite mostra antes de entrar. */
export async function peekInvite(invite: string, token: string | null) {
  const row = await byInvite(invite);
  const inside = await memberOf(row.id, token);
  return { name: row.state.name, people: row.state.people.length, id: inside ? row.id : null };
}

export async function joinByInvite(invite: string, input: Face, current: string | null) {
  const token = (await knownToken(current)) ?? secret();
  for (let attempt = 0; attempt < 8; attempt++) {
    const row = await byInvite(invite);
    // Tocar duas vezes no convite não cria duas contas.
    if (await memberOf(row.id, token)) return { id: row.id, token };
    const now = Date.now();
    const me = randomUUID();
    const next = rule(() => joinTurma(syncTurma(row.state, ctxAt(now)), { id: me, nickname: input.nickname, piece: input.piece, accessory: input.accessory ?? null }, now));
    const rows = await db()`
      with upd as (
        update turmas set state = ${JSON.stringify(next)}::jsonb, version = version + 1, due_at = ${iso(turmaDueAt(next))}, updated_at = now()
        where id = ${row.id} and version = ${row.version} returning id
      ),
      pes as (insert into turma_pessoas (id, turma_id) select ${me}::uuid, id from upd returning id)
      insert into turma_aparelhos (token_hash, pessoa_id) select ${hash(token)}, id from pes returning pessoa_id`;
    if (rows[0]) return { id: row.id, token };
    await wait(attempt);
  }
  throw busy();
}

/* ---------- ver e agir ---------- */

export async function getTurma(id: string, token: string | null, known?: number): Promise<TurmaReply> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { row, me } = await load(id, token, { known });
    if (!row.state) return { version: row.version, view: null };
    const now = Date.now();
    const next = syncTurma(row.state, ctxAt(now));
    if (next === row.state) return reply(row.version, row.invite, next, me, now);
    // Prazo, mesada ou fim do mês: quem abriu primeiro grava, os outros leem o resultado.
    const rows = (await db()`
      update turmas set state = ${JSON.stringify(next)}::jsonb, version = version + 1, due_at = ${iso(turmaDueAt(next))}, updated_at = now()
      where id = ${id} and version = ${row.version} returning version`) as { version: number }[];
    if (rows[0]) return reply(rows[0].version, row.invite, next, me, now);
  }
  throw busy();
}

export async function actTurma(id: string, token: string | null, actionId: string, action: TurmaAction): Promise<TurmaReply> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const { row, me, dup } = await load(id, token, { actionId });
    const now = Date.now();
    if (dup) return reply(row.version, row.invite, row.state!, me, now);
    const next = rule(() => reduceTurma(row.state!, me, action, ctxAt(now)));
    const gone = action.type === "leave" ? me : action.type === "remove" ? action.person : null;
    // Ação registrada, estado novo e conta apagada na mesma instrução: ou tudo, ou nada.
    const rows = (await db()`
      with cur as (select id from turmas where id = ${id} and version = ${row.version} for update),
      ins as (
        insert into turma_acoes (turma_id, client_action_id) select id, ${actionId} from cur
        on conflict do nothing returning turma_id
      ),
      del as (delete from turma_pessoas where id = ${gone}::uuid and turma_id = ${id} and exists (select 1 from ins))
      update turmas set state = ${JSON.stringify(next)}::jsonb, version = version + 1, due_at = ${iso(turmaDueAt(next))}, updated_at = now()
      where id = ${id} and exists (select 1 from ins)
      returning version`) as { version: number }[];
    if (rows[0]) {
      // As figurinhas de quem saiu somem já. Se falhar, a próxima visita ao Timinho termina o serviço.
      if (gone) await esquecerNoTiminho(id, gone).catch(() => {});
      if (next.people.length === 0) await db()`delete from turmas where id = ${id} and version = ${rows[0].version}`;
      return action.type === "leave" ? { version: rows[0].version, view: null } : reply(rows[0].version, row.invite, next, me, now);
    }
    await wait(attempt);
  }
  throw busy();
}

/** Apaga a turma inteira, com tudo que é dela em todos os jogos. Só quem cuida da turma. */
export async function dropTurma(id: string, token: string | null) {
  const { row, me } = await load(id, token);
  if (row.state!.owner !== me) throw new RoomError(403, "forbidden", "Só quem cuida da turma pode fazer isso.");
  await esquecerTudoNoTiminho(id);
  await db()`delete from turmas where id = ${id}::uuid`;
}

export async function myTurmas(token: string | null) {
  if (!token) return [];
  return (await db()`
    select t.id, t.state->>'name' as name, jsonb_array_length(t.state->'people') as people, p.id as me,
      (select x->>'nickname' from jsonb_array_elements(t.state->'people') x where x->>'id' = p.id::text) as nickname
    from turma_aparelhos a join turma_pessoas p on p.id = a.pessoa_id join turmas t on t.id = p.turma_id
    where a.token_hash = ${hash(token)} order by p.created_at`) as { id: string; name: string; people: number; me: string; nickname: string }[];
}

/* ---------- convite, link pessoal e código ---------- */

/** Troca o convite: o link antigo para de funcionar. Só quem cuida da turma. */
export async function newInvite(id: string, token: string | null) {
  await actTurma(id, token, randomUUID(), { type: "invite-made" });
  const invite = code(INVITE_LENGTH);
  await db()`update turmas set invite = ${invite}, version = version + 1 where id = ${id}`;
  return { invite };
}

/** Link pessoal novo, para mim ou (quem cuida) para alguém que perdeu o acesso. O anterior deixa de valer. */
export async function newLink(id: string, token: string | null, person?: string) {
  const { me } = await load(id, token);
  const who = person ?? me;
  // Confere quem pode e avisa a turma antes de criar o link.
  if (who !== me) await actTurma(id, token, randomUUID(), { type: "link-made", person: who });
  const link = secret();
  await db()`update turma_pessoas set link_hash = ${hash(link)} where id = ${who}::uuid and turma_id = ${id}`;
  return { link };
}

/** `keep`: o endereço de aviso deste aparelho. Os outros param de receber junto. */
export async function signOutOthers(id: string, token: string | null, keep?: string) {
  const { me } = await load(id, token);
  await db().transaction((sql) => [sql`delete from turma_aparelhos where pessoa_id = ${me} and token_hash <> ${hash(token!)}`, sql`delete from turma_codigos where pessoa_id = ${me}`, sql`delete from turma_avisos where pessoa_id = ${me} and endpoint <> ${keep ?? ""}`]);
}

/** Código curto que leva todas as contas deste aparelho para outro. */
export async function newDeviceCode(token: string | null) {
  const mine = await myTurmas(token);
  if (mine.length === 0) throw new RoomError(409, "none", "Este aparelho ainda não está em nenhuma turma.");
  const value = code(DEVICE_CODE_LENGTH);
  const ids = mine.map((t) => t.me);
  const [, rows] = await db().transaction((sql) => [
    sql`delete from turma_codigos where pessoa_id = any(${ids}::uuid[])`,
    sql`insert into turma_codigos (code_hash, pessoa_id, expires_at) select ${hash(value)}, x, now() + ${CODE_TTL}::interval from unnest(${ids}::uuid[]) x returning expires_at`,
  ]);
  return { code: value, expiresAt: new Date((rows as { expires_at: string }[])[0]!.expires_at).getTime() };
}

type Account = { id: string; turma: string; nickname: string; piece: PieceKind; accessory: Accessory | null };

/** De quem é o link ou o código. Só com `confirm` este aparelho passa a ter a conta. */
export async function enterWith(key: { link: string } | { code: string }, confirm: boolean, current: string | null): Promise<{ accounts: Account[]; token: string | null }> {
  const byLink = "link" in key;
  const h = hash(byLink ? key.link : key.code);
  const found = (await db()`
    select p.id as me, t.id, t.state->>'name' as turma, x->>'nickname' as nickname, x->>'piece' as piece, x->>'accessory' as accessory
    from turma_pessoas p join turmas t on t.id = p.turma_id cross join lateral jsonb_array_elements(t.state->'people') x
    where x->>'id' = p.id::text and (
      (${byLink} and p.link_hash = ${h}) or
      (not ${byLink} and p.id in (select pessoa_id from turma_codigos where code_hash = ${h} and expires_at > now()))
    )`) as (Account & { me: string })[];
  const invalid = () => (byLink ? new RoomError(404, "link", "Esse link não vale mais. Peça um novo para quem cuida da turma.") : new RoomError(404, "code", "Código errado ou vencido. Gere outro no aparelho em que você já está."));
  if (found.length === 0) throw invalid();
  const accounts = found.map(({ me: _, ...a }) => a);
  if (!confirm) return { accounts, token: null };

  const token = (await knownToken(current)) ?? secret();
  let ids = found.map((a) => a.me);
  // O código vale uma vez: quem apaga primeiro é quem entra.
  if (!byLink) ids = ((await db()`delete from turma_codigos where code_hash = ${h} and expires_at > now() returning pessoa_id`) as { pessoa_id: string }[]).map((r) => r.pessoa_id);
  if (ids.length === 0) throw invalid();
  // Uma conta por turma em cada aparelho: a que entra toma o lugar da que estava.
  await db().transaction((sql) => [
    sql`delete from turma_aparelhos a using turma_pessoas p where a.token_hash = ${hash(token)} and p.id = a.pessoa_id
        and p.turma_id in (select turma_id from turma_pessoas where id = any(${ids}::uuid[]))`,
    sql`insert into turma_aparelhos (token_hash, pessoa_id) select ${hash(token)}, x from unnest(${ids}::uuid[]) x on conflict do nothing`,
  ]);
  return { accounts, token };
}
