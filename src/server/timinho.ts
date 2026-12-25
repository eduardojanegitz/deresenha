import { createHash, randomInt } from "node:crypto";
import { RuleError } from "@/engine/core";
import { baralhoDaSala, comBaralho, esquecerFigurinhas, type RoomState } from "@/rooms/room";
import { apagarDaTurma, esquecerPessoa, juntarComSala, novoTimTurma, reduceTimTurma, syncTimTurma, verTimTurma, type AcaoTurma, type PessoaTurma, type TimCtx, type TimTurma, type TimTurmaVista } from "@/engine/timinho-turma";
import { db } from "./db";
import { RoomError } from "./rooms";

/**
 * Timinho da turma permanente. Usa as pessoas e o cookie da mesma turma da Bolsa (./turmas) e
 * guarda só o que é do jogo, numa tabela à parte, com o mesmo modelo: lê, aplica a regra pura e
 * grava se a versão ainda for a que leu.
 *
 * A sala leva uma cópia do baralho emprestada enquanto existe. Apagar uma figurinha passa por aqui
 * e chega em todas as cópias antes de sumir da turma: se algo falhar no meio, ela ainda aparece e
 * dá para tentar de novo.
 */
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
/** Sorteio de verdade: a semente da rodada decide o dia da turma inteira. */
const rng = () => randomInt(2 ** 32) / 2 ** 32;
const negado = () => new RoomError(401, "no-access", "Este aparelho não está nesta turma. Entre pelo convite ou com o seu link.");
const ocupado = () => new RoomError(409, "busy", "Muita coisa ao mesmo tempo. Tente de novo.");
const espera = (n: number) => new Promise((r) => setTimeout(r, 20 + Math.random() * 60 * (n + 1)));
function regra<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof RuleError) throw new RoomError(409, e.code, e.message);
    throw e;
  }
}
/** As salas acabam 6 horas depois da última ação; a folga cobre quem ainda está jogando. */
const SALA_MS = 24 * 60 * 60_000;

interface Lida {
  me: string | null;
  nome: string;
  invite: string;
  dono: string;
  pessoas: PessoaTurma[];
  version: number | null;
  state: TimTurma | null;
}
async function ler(id: string, token: string | null): Promise<Lida> {
  const rows = (await db()`
    select t.invite, t.state->>'name' as nome, t.state->>'owner' as dono, t.state->'people' as pessoas, x.version, x.state,
      (select p.id from turma_pessoas p join turma_aparelhos a on a.pessoa_id = p.id where p.turma_id = t.id and a.token_hash = ${hash(token ?? "")} limit 1) as me
    from turmas t left join timinho_turmas x on x.turma_id = t.id where t.id = ${id}::uuid`) as Lida[];
  if (!rows[0]) throw negado();
  return rows[0];
}
const contexto = (l: Lida): TimCtx => ({ now: Date.now(), rng, pessoas: l.pessoas });

async function gravar(id: string, version: number | null, state: TimTurma): Promise<number | null> {
  const json = JSON.stringify(state);
  const rows = (version === null
    ? await db()`insert into timinho_turmas (turma_id, state) values (${id}, ${json}::jsonb) on conflict do nothing returning version`
    : await db()`update timinho_turmas set state = ${json}::jsonb, version = version + 1, updated_at = now() where turma_id = ${id} and version = ${version} returning version`) as { version: number }[];
  return rows[0]?.version ?? null;
}

export interface TimResposta {
  nome: string;
  invite: string;
  me: string;
  dono: string;
  pessoas: PessoaTurma[];
  vista: TimTurmaVista;
  now: number;
}
const resposta = (l: Lida, s: TimTurma): TimResposta => ({ nome: l.nome, invite: l.invite, me: l.me!, dono: l.dono, pessoas: l.pessoas, vista: verTimTurma(s, l.me!, l.pessoas), now: Date.now() });

/** Lê, muda e grava. `muda` devolve o mesmo objeto quando não há o que gravar. */
async function mudar(id: string, token: string | null, muda: (s: TimTurma, l: Lida) => TimTurma | Promise<TimTurma>, comoMembro = true): Promise<{ l: Lida; s: TimTurma }> {
  for (let n = 0; n < 8; n++) {
    const l = await ler(id, token);
    if (comoMembro && !l.me) throw negado();
    const antes = l.state ?? novoTimTurma(Date.now());
    const s = await muda(antes, l);
    if (s === l.state || (await gravar(id, l.version, s)) !== null) return { l, s };
    await espera(n);
  }
  throw ocupado();
}

export async function verTiminho(id: string, token: string | null): Promise<TimResposta> {
  const { l, s } = await mudar(id, token, (x, lida) => syncTimTurma(x, contexto(lida)));
  return resposta(l, s);
}

export async function agirTiminho(id: string, token: string | null, a: AcaoTurma): Promise<TimResposta> {
  const { l, s } = await mudar(id, token, async (x, lida) => {
    const next = regra(() => reduceTimTurma(x, lida.me!, a, { ...contexto(lida), dono: lida.dono === lida.me }));
    if (a.type === "vetar") await apagarDasSalas(x, [a.id]);
    return next;
  });
  return resposta(l, s);
}

/* ---------- salas com o baralho emprestado ---------- */

interface Sala {
  id: string;
  version: number;
  state: RoomState;
}
const lerSala = async (codigo: string) => ((await db()`select id, version, state from rooms where code = ${codigo} and expires_at > now()`) as Sala[])[0];
const gravarSala = async (sala: Sala, state: RoomState) =>
  ((await db()`update rooms set state = ${JSON.stringify(state)}::jsonb, version = version + 1, updated_at = now() where id = ${sala.id} and version = ${sala.version} returning version`) as unknown[]).length > 0;

async function apagarDasSalas(s: TimTurma, ids: readonly string[], menos?: string) {
  if (ids.length === 0) return;
  for (const { codigo } of s.salas) {
    if (codigo === menos) continue;
    for (let n = 0; ; n++) {
      const sala = await lerSala(codigo);
      if (!sala) break;
      const next = esquecerFigurinhas(sala.state, ids, { now: Date.now(), rng: Math.random });
      if (next === sala.state || (await gravarSala(sala, next))) break;
      if (n > 6) throw ocupado();
      await espera(n);
    }
  }
}

/** Chamado pela sala, antes de ela mesma apagar: quem pediu já foi conferido lá. */
export async function apagarNaTurma(id: string, figurinha: string, sala: string) {
  const existe = (await db()`select 1 from timinho_turmas where turma_id = ${id}::uuid`).length > 0;
  if (!existe) return;
  await mudar(
    id,
    null,
    async (x) => {
      const next = apagarDaTurma(x, figurinha);
      if (next !== x) await apagarDasSalas(x, [figurinha], sala);
      return next;
    },
    false,
  );
}

/** Saiu da turma ou foi removida: as figurinhas dela somem na hora, daqui e das salas abertas. */
export async function esquecerNoTiminho(id: string, pessoa: string) {
  const rows = (await db()`select state from timinho_turmas where turma_id = ${id}::uuid`) as { state: TimTurma }[];
  if (!rows[0]) return;
  await mudar(
    id,
    null,
    async (x) => {
      await apagarDasSalas(x, x.baralho.figurinhas.filter((f) => f.amigo === pessoa).map((f) => f.id));
      return esquecerPessoa(x, pessoa);
    },
    false,
  );
}

/** Antes de apagar a turma inteira: nenhuma sala pode ficar com cópia. */
export async function esquecerTudoNoTiminho(id: string) {
  const rows = (await db()`select state from timinho_turmas where turma_id = ${id}::uuid`) as { state: TimTurma }[];
  if (rows[0]) await apagarDasSalas(rows[0].state, rows[0].state.baralho.figurinhas.map((f) => f.id));
}

/** Quem é quem na sala, pela credencial de participante. */
async function naSala(codigo: string, credencial: string | null) {
  const sala = await lerSala(codigo);
  if (!sala) throw new RoomError(404, "not-found", "Não encontramos essa sala.");
  const p = (await db()`select id from room_players where room_id = ${sala.id} and token_hash = ${hash(credencial ?? "")}`) as { id: string }[];
  const eu = sala.state.players.find((x) => x.id === p[0]?.id && !x.left);
  if (!eu) throw new RoomError(401, "no-access", "Você não está nesta sala.");
  return { sala, eu: eu.id };
}

/**
 * Liga a sala à turma e deixa os dois baralhos iguais. Quem comanda escolhe a turma na primeira vez
 * (`turma`); depois, cada pessoa da turma que está na sala só avisa que é ela, com o próprio cookie.
 */
export async function ligarSala(codigo: string, credencial: string | null, token: string | null, turma?: string): Promise<{ ok: boolean }> {
  for (let n = 0; n < 6; n++) {
    const { sala, eu } = await naSala(codigo, credencial);
    const id = turma ?? sala.state.turma?.id;
    if (!id) return { ok: false };
    if (!sala.state.turma || sala.state.turma.id !== id) {
      if (sala.state.hostId !== eu) throw new RoomError(403, "host-only", "Só quem comanda a sala pode fazer isso.");
      if (sala.state.turma) throw new RoomError(409, "turma", `Esta sala já está ligada à turma ${sala.state.turma.nome}.`);
    }
    if (sala.state.status === "playing") throw new RoomError(409, "phase", "Espere a partida acabar.");
    const lida = await ler(id, token);
    if (!lida.me) {
      if (turma) throw negado();
      return { ok: false };
    }
    if (await igualar(sala, id, { [eu]: lida.me })) return { ok: true };
    await espera(n);
  }
  throw ocupado();
}

/** Falso: a sala mudou no meio, e quem chamou decide se tenta de novo. */
async function igualar(sala: Sala, id: string, mais: Record<string, string>): Promise<boolean> {
  const antes = sala.state.turma;
  // Uma conta fica com um lugar só na sala.
  const novas = Object.values(mais);
  const pessoas = { ...Object.fromEntries(Object.entries(antes?.pessoas ?? {}).filter(([, p]) => !novas.includes(p))), ...mais };
  const ate = Date.now() + SALA_MS;
  let daSala = baralhoDaSala(sala.state);
  const { l } = await mudar(
    id,
    null,
    (x, lida) => {
      const junto = regra(() => juntarComSala(x, baralhoDaSala(sala.state), pessoas, antes?.guardadas ?? []));
      daSala = junto.sala;
      const salas = [...junto.turma.salas.filter((y) => y.codigo !== sala.state.code), { codigo: sala.state.code, ate }];
      return syncTimTurma({ ...junto.turma, salas }, contexto(lida));
    },
    false,
  );
  const next = comBaralho({ ...sala.state, turma: { id, nome: l.nome, pessoas, guardadas: daSala!.figurinhas.map((f) => f.id) } }, daSala!);
  return gravarSala(sala, next);
}

/** Depois de cada convocação, as figurinhas novas vão sozinhas para a turma. */
export async function guardarNovas(codigo: string) {
  for (let n = 0; n < 4; n++) {
    const sala = await lerSala(codigo);
    if (!sala?.state.turma || !temNovas(sala.state)) return;
    if (await igualar(sala, sala.state.turma.id, {})) return;
    await espera(n);
  }
}
export const temNovas = (s: RoomState) => !!s.turma && s.status !== "playing" && !!baralhoDaSala(s)?.figurinhas.some((f) => !s.turma!.guardadas.includes(f.id));
