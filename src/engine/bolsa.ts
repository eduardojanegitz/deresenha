import { assertRule, PIECE_KINDS, pick, shuffle, type PieceKind, type Rng } from "./core";
import { normalizeAnswer as normalizeText } from "./stop";
import { buyShares, chanceOf, moved, prizeOf, sellValue, type Side } from "./bolsa-preco";

/**
 * Bolsa da Resenha: palpites de sim ou não sobre a vida da turma, com moeda de mentira.
 * Não conhece sala, código nem celular: fala de CONTAS, e quem usa diz qual pessoa é qual conta
 * (na Bolsa da Noite, a sala; na Bolsa da Turma, um cadastro que dura).
 *
 * O saldo não é guardado: é sempre a soma do extrato. As apostas são secretas até o palpite
 * acabar, e `viewBolsa` é o único caminho para fora.
 */
export const BOLSA_MIN = 3;
export const BOLSA_START = 1000;
export const BET_MIN = 10;
/** Abaixo disto, e sem nada apostado, a pessoa quebrou. */
export const BROKE_UNDER = 50;
export const VALE_AMOUNT = 200;
export const VOTE_MS = 30_000;
/** Aviso de "já aconteceu" sem resposta: as apostas reabrem. */
export const NOTICE_MS = 3 * 60_000;
/** Prazo vencido e ninguém resolve: o palpite não pode prender as resenhas da turma para sempre. */
export const JUDGE_MS = 30 * 60_000;
/** Cotação que piorou mais que isto desde a tela mostrada pede confirmação. */
export const PRICE_SLACK = 5;
export const MAX_OPEN = 8;
export const MAX_OPEN_EACH = 3;
export const TEXT_MAX = 90;
export const DEADLINE_MIN_MS = 60_000;
/** A sala expira 6 horas depois da última ação. */
export const DEADLINE_MAX_MS = 6 * 60 * 60_000;

/** O que muda entre a noite, com todo mundo junto, e a turma, cada um na sua hora. */
export interface BolsaRules {
  voteMs: number;
  noticeMs: number;
  judgeMs: number;
  maxOpen: number;
  maxOpenEach: number;
  deadlineMinMs: number;
  deadlineMaxMs: number;
  /** Completa "O prazo vai de...". */
  deadlineText: string;
}
export const NOITE: BolsaRules = { voteMs: VOTE_MS, noticeMs: NOTICE_MS, judgeMs: JUDGE_MS, maxOpen: MAX_OPEN, maxOpenEach: MAX_OPEN_EACH, deadlineMinMs: DEADLINE_MIN_MS, deadlineMaxMs: DEADLINE_MAX_MS, deadlineText: "1 minuto a 6 horas" };
const HOUR = 60 * 60_000;
export const TURMA: BolsaRules = { voteMs: 24 * HOUR, noticeMs: 24 * HOUR, judgeMs: 48 * HOUR, maxOpen: 12, maxOpenEach: 3, deadlineMinMs: HOUR, deadlineMaxMs: 45 * 24 * HOUR, deadlineText: "1 hora até o penúltimo dia da temporada" };
const LEDGER_MAX = 600;
const CLOSED_MAX = 20;
const FEED_MAX = 40;

export type MoveKind = "inicio" | "aposta" | "venda" | "premio" | "devolucao" | "vale" | "mesada" | "subtotal";
/** Uma linha do extrato. */
export interface Move {
  n: number;
  at: number;
  conta: string;
  /** Entra (positivo) ou sai (negativo). */
  v: number;
  kind: MoveKind;
  /** De qual palpite. */
  p?: number;
}

export interface Trade {
  n: number;
  conta: string;
  side: Side;
  amount: number;
  /** Chance do lado escolhido na hora de apostar. */
  chance: number;
  /** Forma sorteada: a peça que sobe na gangorra vai disfarçada. */
  piece: PieceKind;
}

/** "rolando": só nos de "Quem ganha a próxima?", enquanto a partida acontece. O placar resolve. */
export type PalpitePhase = "aberto" | "rolando" | "aviso" | "apuracao" | "votacao" | "resolvido" | "anulado";
export interface Palpite {
  id: number;
  /** Grupo do "Quem ganha a próxima?": um palpite por pessoa, resolvidos pelo placar. */
  auto?: number;
  text: string;
  by: string;
  /** `conta` nula: a pessoa ainda não chegou, só se sabe o nome. */
  target: { conta: string | null; name: string } | null;
  closesAt: number;
  phase: PalpitePhase;
  /** Vantagem do Vai sobre o Não vai (ver ./bolsa-preco). */
  d: number;
  pos: Record<string, { side: Side; shares: number; paid: number }>;
  /** Apostas que ainda valem: quem pula fora leva as dele. */
  trades: Trade[];
  confirms: Record<string, Side>;
  /** Quem já avisou "já aconteceu": uma vez por pessoa. */
  noticed: string[];
  /** Fim do prazo do aviso, da apuração ou da votação. */
  until: number | null;
  votes: Record<string, Side>;
  result: Side | null;
  closedAt: number | null;
  /** Ganho ou perda de cada um, só depois que acaba. */
  nets: Record<string, number>;
}

export type Vale =
  | { phase: "voto"; options: string[]; votes: Record<string, number>; until: number }
  | { phase: "decide" | "pagando"; mico: string }
  | { phase: "assistindo" };

export type BolsaEventKind = "novo" | "aposta" | "fora" | "virada" | "aviso" | "reabriu" | "apuracao" | "votacao" | "resultado" | "anulado" | "vale-pedido" | "vale-pago" | "proxima" | "placar";
/** Acontecimento público. Nunca diz quem apostou, quem confirmou ou quem tirou do ar. */
export interface BolsaEvent {
  n: number;
  at: number;
  kind: BolsaEventKind;
  p?: number;
  side?: Side;
  amount?: number;
  /** Só nos acontecimentos do Vale-Resenha. */
  conta?: string;
}

export interface BolsaState {
  seq: number;
  contas: Record<string, { name: string }>;
  palpites: Palpite[];
  ledger: Move[];
  feed: BolsaEvent[];
  vales: Record<string, Vale>;
  /** Os recordes da noite ficam aqui porque palpite antigo é apagado. */
  zebra: { conta: string; text: string; chance: number; prize: number } | null;
  blunder: { conta: string; text: string; lost: number } | null;
}

export interface BolsaCtx {
  now: number;
  rng: Rng;
  /** Contas de quem está na sala agora. */
  present: readonly string[];
  /** Frases de onde saem os micos. */
  micos: readonly string[];
  /** Sem dizer nada, valem as regras da noite. */
  rules?: BolsaRules;
}
const rulesOf = (ctx: BolsaCtx) => ctx.rules ?? NOITE;

export type BolsaAction =
  | { type: "create"; text: string; closesAt: number; target: { conta?: string; name?: string } | null }
  | { type: "bet"; p: number; side: Side; amount: number; seen: number }
  | { type: "sell"; p: number; seen: number }
  | { type: "withdraw"; p: number }
  | { type: "confirm"; p: number; result: Side }
  | { type: "deny"; p: number }
  | { type: "vote"; p: number; side: Side }
  | { type: "vale-ask" }
  | { type: "vale-vote"; conta: string; i: number }
  | { type: "vale-answer"; ok: boolean }
  | { type: "vale-paid"; conta: string };

/* ---------- extrato ---------- */

export const isClosed = (p: Pick<Palpite, "phase">) => p.phase === "resolvido" || p.phase === "anulado";
const sum = (list: readonly Move[]) => list.reduce((t, m) => t + m.v, 0);
export const balanceOf = (s: BolsaState, conta: string) => sum(s.ledger.filter((m) => m.conta === conta));
const netOn = (s: BolsaState, conta: string, p: number) => sum(s.ledger.filter((m) => m.conta === conta && m.p === p));
const openIds = (s: BolsaState) => new Set(s.palpites.filter((p) => !isClosed(p)).map((p) => p.id));

/** Saldo sem os palpites em andamento: o que os outros podem ver sem descobrir quem apostou. */
export function publicBalance(s: BolsaState, conta: string) {
  const open = openIds(s);
  return sum(s.ledger.filter((m) => m.conta === conta && !(m.p !== undefined && open.has(m.p))));
}

function pay(s: BolsaState, now: number, conta: string, v: number, kind: MoveKind, p?: number): BolsaState {
  if (v === 0) return s;
  const seq = s.seq + 1;
  return { ...s, seq, ledger: [...s.ledger, { n: seq, at: now, conta, v, kind, ...(p === undefined ? {} : { p }) }] };
}
function say(s: BolsaState, now: number, e: Omit<BolsaEvent, "n" | "at">): BolsaState {
  const seq = s.seq + 1;
  return { ...s, seq, feed: [...s.feed, { ...e, n: seq, at: now }].slice(-FEED_MAX) };
}

const lastGroup = (s: BolsaState) => Math.max(0, ...s.palpites.map((p) => p.auto ?? 0));

/** Extrato comprido: o que já acabou vira um subtotal por pessoa. A soma de ninguém muda. */
function compact(s: BolsaState, now: number): BolsaState {
  const closed = s.palpites.filter((p) => isClosed(p) && p.auto === undefined);
  // De "Quem ganha a próxima?" só fica o grupo mais recente, para não empurrar os outros para fora.
  const group = lastGroup(s);
  const old = new Set([...closed.slice(0, Math.max(0, closed.length - CLOSED_MAX)), ...s.palpites.filter((p) => isClosed(p) && p.auto !== undefined && p.auto !== group)].map((p) => p.id));
  const next = old.size > 0 ? { ...s, palpites: s.palpites.filter((p) => !old.has(p.id)) } : s;
  if (next.ledger.length <= LEDGER_MAX) return next;
  const open = openIds(next);
  const live = next.ledger.filter((m) => m.p !== undefined && open.has(m.p));
  let seq = next.seq;
  const totals = Object.keys(next.contas).map((conta): Move => ({ n: ++seq, at: now, conta, v: publicBalance(next, conta), kind: "subtotal" }));
  return { ...next, seq, ledger: [...totals, ...live] };
}

/* ---------- contas ---------- */

export const createBolsa = (): BolsaState => ({ seq: 0, contas: {}, palpites: [], ledger: [], feed: [], vales: {}, zebra: null, blunder: null });

const setP = (s: BolsaState, id: number, patch: Partial<Palpite>): BolsaState => ({ ...s, palpites: s.palpites.map((p) => (p.id === id ? { ...p, ...patch } : p)) });

/** Conta nova (com o saldo inicial) ou de volta. Se havia palpite à espera desse nome, vira o alvo. */
export function openConta(s: BolsaState, id: string, name: string, now: number): BolsaState {
  let next = s;
  if (!s.contas[id]) next = pay({ ...s, contas: { ...s.contas, [id]: { name } } }, now, id, BOLSA_START, "inicio");
  else if (s.contas[id].name !== name) next = { ...s, contas: { ...s.contas, [id]: { name } } };
  for (const p of next.palpites) {
    if (isClosed(p) || !p.target || p.target.conta || normalizeText(p.target.name) !== normalizeText(name)) continue;
    // Quem saiu e voltou pode ter apostado antes de alguém fazer dele o alvo: recebe de volta.
    const { [id]: held, ...pos } = p.pos;
    if (held) next = pay(next, now, id, held.paid, "devolucao", p.id);
    const without = <T>({ [id]: _, ...rest }: Record<string, T>) => rest;
    next = setP(next, p.id, { target: { conta: id, name }, pos, trades: p.trades.filter((t) => t.conta !== id), confirms: without(p.confirms), votes: without(p.votes) });
  }
  return next;
}

/** Resenhas para todo mundo de uma vez. Quem estava só assistindo volta a poder apostar. */
export function payAll(s: BolsaState, v: number, now: number): BolsaState {
  const next = Object.keys(s.contas).reduce((acc, conta) => pay(acc, now, conta, v, "mesada"), s);
  return { ...next, vales: Object.fromEntries(Object.entries(next.vales).filter(([, x]) => x.phase !== "assistindo")) };
}
export const payOne = (s: BolsaState, conta: string, v: number, now: number) => pay(s, now, conta, v, "mesada");

/**
 * Apaga uma conta e tudo que fala dela. Palpites sobre a pessoa somem (as apostas voltam para quem
 * apostou) e o que ela tinha apostado sai da gangorra. A cotação fica como estava.
 */
export function removeConta(s: BolsaState, id: string, now: number): BolsaState {
  const name = normalizeText(s.contas[id]?.name ?? "");
  const cites = (text: string) => name.length >= 3 && ` ${normalizeText(text)} `.includes(` ${name} `);
  const about = s.palpites.filter((p) => isTarget(p, id) || cites(p.text));
  let next = s;
  for (const p of about) if (!isClosed(p)) next = annul(next, p, now, true);
  const gone = new Set(about.map((p) => p.id));
  const texts = new Set(about.map((p) => p.text));
  const without = <T>({ [id]: _, ...rest }: Record<string, T>) => rest;
  const palpites = next.palpites
    .filter((p) => !gone.has(p.id))
    .map((p): Palpite => {
      const confirms = without(p.confirms);
      // Se o aviso no ar era só dela, as apostas reabrem.
      const back = p.phase === "aviso" && Object.keys(confirms).length === 0;
      return { ...p, by: p.by === id ? "" : p.by, pos: without(p.pos), trades: p.trades.filter((t) => t.conta !== id), confirms, votes: without(p.votes), noticed: p.noticed.filter((c) => c !== id), nets: without(p.nets), ...(back ? { phase: "aberto", until: null } : {}) };
    });
  const vales = Object.fromEntries(Object.entries(without(next.vales)).map(([c, v]) => [c, v.phase === "voto" ? { ...v, votes: without(v.votes) } : v]));
  const keep = <T extends { conta: string; text: string }>(x: T | null) => (x && x.conta !== id && !texts.has(x.text) && !cites(x.text) ? x : null);
  return {
    ...next,
    contas: without(next.contas),
    palpites,
    ledger: next.ledger.filter((m) => m.conta !== id),
    feed: next.feed.filter((e) => e.conta !== id && !(e.p !== undefined && gone.has(e.p))),
    vales,
    zebra: keep(next.zebra),
    blunder: keep(next.blunder),
  };
}

/* ---------- fim de um palpite ---------- */

function resolve(s: BolsaState, p: Palpite, result: Side, now: number, quiet = false): BolsaState {
  let next = s;
  for (const [conta, x] of Object.entries(p.pos)) if (x.side === result) next = pay(next, now, conta, prizeOf(x.shares), "premio", p.id);
  const nets = Object.fromEntries([...new Set(next.ledger.filter((m) => m.p === p.id).map((m) => m.conta))].map((c) => [c, netOn(next, c, p.id)]));
  let { zebra, blunder } = next;
  for (const t of p.trades) {
    if (t.side !== result || t.chance >= 50 || (zebra && zebra.chance <= t.chance)) continue;
    zebra = { conta: t.conta, text: p.text, chance: t.chance, prize: prizeOf(p.pos[t.conta]!.shares) };
  }
  for (const [conta, x] of Object.entries(p.pos)) {
    const lost = -(nets[conta] ?? 0);
    if (x.side !== result && lost > (blunder?.lost ?? 0)) blunder = { conta, text: p.text, lost };
  }
  next = setP({ ...next, zebra, blunder }, p.id, { phase: "resolvido", result, until: null, closedAt: now, nets });
  return quiet ? next : say(next, now, { kind: "resultado", p: p.id, side: result });
}

/** Todo mundo recebe de volta. Quem pulou fora com lucro fica com ele; quem pulou perdendo recupera. */
function annul(s: BolsaState, p: Palpite, now: number, quiet = false): BolsaState {
  let next = s;
  for (const conta of new Set(s.ledger.filter((m) => m.p === p.id).map((m) => m.conta))) next = pay(next, now, conta, Math.max(0, -netOn(s, conta, p.id)), "devolucao", p.id);
  next = setP(next, p.id, { phase: "anulado", until: null, closedAt: now });
  return quiet ? next : say(next, now, { kind: "anulado", p: p.id });
}

/* ---------- "Quem ganha a próxima?" ---------- */

const inGroup = (s: BolsaState, phase: PalpitePhase) => s.palpites.filter((p) => p.auto !== undefined && p.phase === phase);
export const nextIsOpen = (s: BolsaState) => inGroup(s, "aberto").length > 0;

/** Abre um palpite por pessoa. Com o grupo já no ar, só entra quem chegou depois. */
export function openNext(s: BolsaState, by: string, contas: readonly string[], now: number): BolsaState {
  const live = nextIsOpen(s);
  const base = live ? s : compact(s, now);
  let seq = base.seq;
  const auto = live ? lastGroup(base) : seq + 1;
  const has = new Set(base.palpites.filter((p) => p.auto === auto).map((p) => p.target?.conta));
  const fresh = contas
    .filter((c) => base.contas[c] && !has.has(c))
    .map((conta): Palpite => {
      const name = base.contas[conta]!.name;
      return { id: ++seq, auto, text: `${name} ganha a próxima?`, by, target: { conta, name }, closesAt: now + DEADLINE_MAX_MS, phase: "aberto", d: 0, pos: {}, trades: [], confirms: {}, noticed: [], until: null, votes: {}, result: null, closedAt: null, nets: {} };
    });
  if (fresh.length === 0) return s;
  const next = { ...base, seq, palpites: [...base.palpites, ...fresh] };
  return live ? next : say(next, now, { kind: "proxima" });
}

/** Encerra palpites do grupo. O que ficou sem aposta nenhuma some, em vez de virar notícia. */
function closeNext(s: BolsaState, list: readonly Palpite[], resultOf: (p: Palpite) => Side | null, now: number): BolsaState {
  let next = s;
  for (const p of list) {
    const side = p.trades.length > 0 ? resultOf(p) : null;
    next = side ? resolve(next, p, side, now, true) : annul(next, p, now, true);
  }
  const empty = new Set(list.filter((p) => p.trades.length === 0).map((p) => p.id));
  return { ...next, palpites: next.palpites.filter((p) => !empty.has(p.id)) };
}

/** A partida começou: ninguém aposta mais. Quem não está jogando (ou jogo sem placar) sai do ar. */
export function lockNext(s: BolsaState, playing: readonly string[], now: number): BolsaState {
  const group = inGroup(s, "aberto");
  if (group.length === 0) return s;
  const out = group.filter((p) => !playing.includes(p.target!.conta!));
  const next = closeNext(s, out, () => null, now);
  const refunded = out.some((p) => p.trades.length > 0) ? say(next, now, { kind: "anulado" }) : next;
  return { ...refunded, palpites: refunded.palpites.map((p) => (p.auto !== undefined && p.phase === "aberto" ? { ...p, phase: "rolando", text: `${p.target!.name} ganha esta partida?` } : p)) };
}

/** A partida acabou. Sem vencedor (abandonada ou sem placar), todo mundo recebe de volta. */
export function settleNext(s: BolsaState, winners: readonly string[], present: readonly string[], now: number): BolsaState {
  const group = inGroup(s, "rolando");
  if (group.length === 0) return s;
  const valid = (p: Palpite) => winners.length > 0 && present.includes(p.target!.conta!);
  const next = closeNext(s, group, (p) => (valid(p) ? (winners.includes(p.target!.conta!) ? "vai" : "nao") : null), now);
  const bets = group.filter((p) => p.trades.length > 0);
  return bets.length === 0 ? next : say(next, now, { kind: bets.some(valid) ? "placar" : "anulado" });
}

const find = (s: BolsaState, id: number) => {
  const p = s.palpites.find((x) => x.id === id);
  assertRule(p && !isClosed(p), "gone", "Esse palpite já acabou.");
  return p;
};
const isTarget = (p: Palpite, conta: string) => !!p.target && p.target.conta === conta;
const judges = (p: Palpite, present: readonly string[]) => present.filter((id) => !isTarget(p, id));

const openVote = (s: BolsaState, p: Palpite, ctx: BolsaCtx) => say(setP(s, p.id, { phase: "votacao", until: ctx.now + rulesOf(ctx).voteMs, votes: {} }), ctx.now, { kind: "votacao", p: p.id });

/** Já dá para saber o resultado? `early`: aviso antes do prazo, que sempre precisa de duas pessoas. */
function settle(s: BolsaState, p: Palpite, ctx: BolsaCtx, early: boolean): BolsaState {
  const by = (side: Side) => Object.keys(p.confirms).filter((id) => p.confirms[id] === side);
  const [vai, nao] = [by("vai"), by("nao")];
  if (vai.length > 0 && nao.length > 0) return openVote(s, p, ctx);
  const side: Side = vai.length > 0 ? "vai" : "nao";
  const who = side === "vai" ? vai : nao;
  const small = !early && ctx.present.length <= BOLSA_MIN && who.some((id) => id !== p.by);
  return who.length >= 2 || small ? resolve(s, p, side, ctx.now) : s;
}

function countVotes(s: BolsaState, p: Palpite, now: number): BolsaState {
  const all = Object.values(p.votes);
  const vai = all.filter((v) => v === "vai").length;
  // Quem criou não decide sozinho nem na votação.
  if (vai * 2 === all.length || Object.keys(p.votes).every((id) => id === p.by)) return annul(s, p, now);
  return resolve(s, p, vai * 2 > all.length ? "vai" : "nao", now);
}

function closeValeVote(s: BolsaState, conta: string, v: Extract<Vale, { phase: "voto" }>, rng: Rng): BolsaState {
  const count = v.options.map((_, i) => Object.values(v.votes).filter((x) => x === i).length);
  const mico = pick(rng, v.options.filter((_, i) => count[i] === Math.max(...count)));
  return { ...s, vales: { ...s.vales, [conta]: { phase: "decide", mico } } };
}

/** Tudo que o relógio já resolveu. Roda antes de qualquer ação: aposta atrasada nunca entra. */
export function syncBolsa(s: BolsaState, ctx: BolsaCtx): BolsaState {
  let next = s;
  for (const { id } of s.palpites) {
    const p = next.palpites.find((x) => x.id === id);
    if (!p || isClosed(p)) continue;
    if (p.auto !== undefined) {
      // Ninguém começou outra partida até o limite: devolve.
      if (p.phase === "aberto" && ctx.now >= p.closesAt) next = closeNext(next, [p], () => null, ctx.now);
      continue;
    }
    if ((p.phase === "aberto" || p.phase === "aviso") && ctx.now >= p.closesAt) {
      next = say(setP(next, id, { phase: "apuracao", until: ctx.now + rulesOf(ctx).judgeMs }), ctx.now, { kind: "apuracao", p: id });
      // O aviso que estava no ar já conta como uma confirmação.
      if (Object.keys(p.confirms).length > 0) next = settle(next, next.palpites.find((x) => x.id === id)!, ctx, false);
    } else if (p.phase === "aviso" && ctx.now >= p.until!) {
      next = say(setP(next, id, { phase: "aberto", until: null, confirms: {} }), ctx.now, { kind: "reabriu", p: id });
    } else if (p.phase === "apuracao" && ctx.now >= p.until!) next = Object.keys(p.confirms).length > 0 ? openVote(next, p, ctx) : annul(next, p, ctx.now);
    else if (p.phase === "votacao" && ctx.now >= p.until!) next = countVotes(next, p, ctx.now);
  }
  for (const [conta, v] of Object.entries(s.vales)) if (v.phase === "voto" && ctx.now >= v.until) next = closeValeVote(next, conta, v, ctx.rng);
  return next;
}

/** Quando algo muda sozinho: a hora de um celular avisar o servidor. */
export function nextTick(s: BolsaState): number | null {
  const times = [
    ...s.palpites.flatMap((p) => (p.phase === "aberto" ? [p.closesAt] : p.phase === "aviso" ? [Math.min(p.closesAt, p.until!)] : p.until !== null ? [p.until] : [])),
    ...Object.values(s.vales).flatMap((v) => (v.phase === "voto" ? [v.until] : [])),
  ];
  return times.length > 0 ? Math.min(...times) : null;
}

/* ---------- ações ---------- */

/** Máximo que ainda dá para pôr num palpite: metade do saldo, contando o que já está nele. */
export function maxBet(balance: number, paid: number) {
  return Math.min(balance, Math.max(BET_MIN, Math.floor((balance + paid) / 2)) - paid);
}
const hasOpenBet = (s: BolsaState, conta: string) => s.palpites.some((p) => !isClosed(p) && p.pos[conta]);
export const isBroke = (s: BolsaState, conta: string) => balanceOf(s, conta) < BROKE_UNDER && !hasOpenBet(s, conta);

export function reduceBolsa(s: BolsaState, me: string, a: BolsaAction, ctx: BolsaCtx): BolsaState {
  const { now } = ctx;
  const rules = rulesOf(ctx);
  assertRule(s.contas[me], "conta", "Você ainda não tem conta nesta Bolsa.");
  const notTarget = (p: Palpite) => assertRule(!isTarget(p, me), "target", "Esse palpite é sobre você. Você só pode assistir ou tirar do ar.");
  switch (a.type) {
    case "create": {
      const text = a.text.trim().replace(/\s+/g, " ");
      assertRule(text.length >= 5 && text.length <= TEXT_MAX, "text", `Escreva um palpite de 5 a ${TEXT_MAX} letras.`);
      assertRule(!/r\s*\$|\bpix\b/i.test(text), "money", "Aqui só valem resenhas, nada de dinheiro de verdade.");
      assertRule(a.closesAt >= now + rules.deadlineMinMs && a.closesAt <= now + rules.deadlineMaxMs, "deadline", `O prazo vai de ${rules.deadlineText}.`);
      const open = s.palpites.filter((p) => !isClosed(p) && p.auto === undefined);
      assertRule(open.length < rules.maxOpen, "many", `Já tem ${rules.maxOpen} palpites no ar. Espere um acabar.`);
      assertRule(open.filter((p) => p.by === me).length < rules.maxOpenEach, "many", `Você já tem ${rules.maxOpenEach} palpites no ar.`);
      assertRule(!open.some((p) => normalizeText(p.text) === normalizeText(text)), "same", "Esse palpite já está no ar.");
      const given = a.target?.conta ? s.contas[a.target.conta] : null;
      assertRule(!a.target?.conta || given, "target", "Essa pessoa não está na Bolsa.");
      const name = a.target?.name?.trim().replace(/\s+/g, " ").slice(0, 24) ?? "";
      // Nome escrito à mão, ou citado na frase, de quem já tem conta: a pessoa é o alvo e pode tirar do ar.
      const words = ` ${normalizeText(text)} `;
      const here = Object.keys(s.contas).find((id) => {
        const n = normalizeText(s.contas[id]!.name);
        return name ? n === normalizeText(name) : n.length >= 3 && words.includes(` ${n} `);
      });
      const conta = a.target?.conta ?? here ?? null;
      const target = conta ? { conta, name: s.contas[conta]!.name } : name ? { conta: null, name } : null;
      // Só aqui se resume o extrato: nunca na mesma ação que paga alguém, para toda linha aparecer.
      const base = compact(s, now);
      const id = base.seq + 1;
      const p: Palpite = { id, text, by: me, target, closesAt: a.closesAt, phase: "aberto", d: 0, pos: {}, trades: [], confirms: {}, noticed: [], until: null, votes: {}, result: null, closedAt: null, nets: {} };
      return say({ ...base, seq: id, palpites: [...base.palpites, p] }, now, { kind: "novo", p: id });
    }

    case "bet": {
      const p = find(s, a.p);
      notTarget(p);
      assertRule(p.phase === "aberto", "closed", "As apostas desse palpite estão fechadas.");
      assertRule(s.vales[me]?.phase !== "assistindo", "watching", "Você está só assistindo. Peça o Vale-Resenha para voltar.");
      const held = p.pos[me];
      assertRule(!held || held.side === a.side, "side", `Você já está no ${held?.side === "vai" ? "Vai" : "Não vai"}. Pule fora antes de trocar de lado.`);
      const max = maxBet(balanceOf(s, me), held?.paid ?? 0);
      assertRule(Number.isInteger(a.amount) && a.amount >= BET_MIN, "amount", `A menor aposta é ${BET_MIN}.`);
      assertRule(a.amount <= max, "max", max >= BET_MIN ? `Aqui você pode pôr no máximo mais ${max}.` : "Você já pôs o máximo neste palpite.");
      const chance = chanceOf(p.d, a.side);
      assertRule(chance - a.seen <= PRICE_SLACK, "price-moved", "A cotação mudou enquanto você pensava. Confira o novo valor.");
      const shares = buyShares(p.d, a.side, a.amount);
      const total = (held?.shares ?? 0) + shares;
      assertRule(prizeOf(shares) > a.amount, "sure", "Isso já está tão certo que não rende nada.");
      const d = moved(p.d, a.side, shares);
      let next = pay(s, now, me, -a.amount, "aposta", p.id);
      const trade: Trade = { n: next.seq, conta: me, side: a.side, amount: a.amount, chance, piece: pick(ctx.rng, PIECE_KINDS) };
      next = setP(next, p.id, { d, pos: { ...p.pos, [me]: { side: a.side, shares: total, paid: (held?.paid ?? 0) + a.amount } }, trades: [...p.trades, trade] });
      return flip(say(next, now, { kind: "aposta", p: p.id, side: a.side, amount: a.amount }), p, d, now);
    }

    case "sell": {
      const p = find(s, a.p);
      assertRule(p.phase === "aberto", "closed", "Agora não dá mais para pular fora.");
      const held = p.pos[me];
      assertRule(held, "none", "Você não apostou nesse palpite.");
      assertRule(a.seen - chanceOf(p.d, held.side) <= PRICE_SLACK, "price-moved", "A cotação mudou enquanto você pensava. Confira o novo valor.");
      const { [me]: _, ...pos } = p.pos;
      const d = moved(p.d, held.side, -held.shares);
      const next = setP(pay(s, now, me, sellValue(p.d, held.side, held.shares), "venda", p.id), p.id, { d, pos, trades: p.trades.filter((t) => t.conta !== me) });
      return flip(say(next, now, { kind: "fora", p: p.id, side: held.side }), p, d, now);
    }

    case "withdraw": {
      const p = find(s, a.p);
      assertRule(isTarget(p, me), "forbidden", "Só quem é o assunto do palpite pode tirar do ar.");
      return annul(s, p, now);
    }

    case "confirm": {
      const p = find(s, a.p);
      notTarget(p);
      assertRule(p.auto === undefined, "auto", "Esse se resolve sozinho, pelo placar do jogo.");
      assertRule(p.phase !== "votacao", "voting", "A turma já está votando.");
      if (p.confirms[me]) return s;
      const patch: Partial<Palpite> = { confirms: { ...p.confirms, [me]: a.result } };
      if (p.phase === "aberto") {
        assertRule(!p.noticed.includes(me), "noticed", "Você já avisou uma vez. Agora é esperar o prazo ou outra pessoa avisar.");
        const next = setP(s, p.id, { ...patch, phase: "aviso", until: now + rulesOf(ctx).noticeMs, noticed: [...p.noticed, me] });
        return say(next, now, { kind: "aviso", p: p.id, side: a.result });
      }
      if (p.phase === "aviso") assertRule(Object.values(p.confirms).includes(a.result), "claim", "O aviso diz outra coisa. Se não aconteceu, toque em Ainda não.");
      const next = setP(s, p.id, patch);
      return settle(next, find(next, p.id), ctx, p.phase === "aviso");
    }

    case "deny": {
      const p = find(s, a.p);
      notTarget(p);
      assertRule(p.phase === "aviso", "phase", "Não tem aviso para negar.");
      return say(setP(s, p.id, { phase: "aberto", until: null, confirms: {} }), now, { kind: "reabriu", p: p.id });
    }

    case "vote": {
      const p = find(s, a.p);
      notTarget(p);
      assertRule(p.phase === "votacao", "phase", "Essa votação já acabou.");
      const votes = { ...p.votes, [me]: a.side };
      const next = setP(s, p.id, { votes });
      return judges(p, ctx.present).every((id) => votes[id]) ? countVotes(next, { ...p, votes }, now) : next;
    }

    case "vale-ask": {
      const v = s.vales[me];
      assertRule(isBroke(s, me), "not-broke", `O Vale-Resenha é para quem tem menos de ${BROKE_UNDER} e nada apostado.`);
      assertRule(!v || v.phase === "assistindo", "asked", "Seu pedido já está com a turma.");
      const options = shuffle(ctx.rng, ctx.micos).slice(0, 3);
      return say({ ...s, vales: { ...s.vales, [me]: { phase: "voto", options, votes: {}, until: now + rulesOf(ctx).voteMs } } }, now, { kind: "vale-pedido", conta: me });
    }

    case "vale-vote": {
      const v = s.vales[a.conta];
      assertRule(a.conta !== me, "self", "Quem escolhe o mico é a turma.");
      assertRule(v?.phase === "voto", "phase", "Essa escolha já acabou.");
      assertRule(v.options[a.i], "choice", "Escolha um dos micos.");
      const voted = { ...v, votes: { ...v.votes, [me]: a.i } };
      const next = { ...s, vales: { ...s.vales, [a.conta]: voted } };
      return ctx.present.every((id) => id === a.conta || voted.votes[id] !== undefined) ? closeValeVote(next, a.conta, voted, ctx.rng) : next;
    }

    case "vale-answer": {
      const v = s.vales[me];
      assertRule(v?.phase === "decide", "phase", "Não tem mico esperando sua resposta.");
      return { ...s, vales: { ...s.vales, [me]: a.ok ? { phase: "pagando", mico: v.mico } : { phase: "assistindo" } } };
    }

    case "vale-paid": {
      assertRule(a.conta !== me, "self", "Outra pessoa precisa confirmar que você pagou.");
      assertRule(s.vales[a.conta]?.phase === "pagando", "phase", "Esse mico já foi resolvido.");
      const { [a.conta]: _, ...vales } = s.vales;
      return say(pay({ ...s, vales }, now, a.conta, VALE_AMOUNT, "vale"), now, { kind: "vale-pago", conta: a.conta });
    }
  }
}

/** A turma mudou de ideia: o lado favorito trocou. */
function flip(s: BolsaState, before: Palpite, d: number, now: number): BolsaState {
  return before.d * d < 0 ? say(s, now, { kind: "virada", p: before.id, side: d > 0 ? "vai" : "nao" }) : s;
}

/* ---------- fim do pregão ---------- */

export interface BolsaResult {
  at: number;
  rows: { conta: string; name: string; balance: number }[];
  zebra: (NonNullable<BolsaState["zebra"]> & { name: string }) | null;
  blunder: (NonNullable<BolsaState["blunder"]> & { name: string }) | null;
}

/** Fecha tudo: o que ficou sem resultado é devolvido. */
export function finishBolsa(s: BolsaState, now: number): BolsaResult {
  let end = s;
  for (const p of s.palpites) if (!isClosed(p)) end = annul(end, p, now);
  const name = (conta: string) => s.contas[conta]?.name ?? "?";
  const named = <T extends { conta: string }>(x: T | null) => (x ? { ...x, name: name(x.conta) } : null);
  const rows = Object.keys(s.contas).map((conta) => ({ conta, name: name(conta), balance: balanceOf(end, conta) }));
  return { at: now, rows: rows.sort((a, b) => b.balance - a.balance), zebra: named(end.zebra), blunder: named(end.blunder) };
}

/* ---------- projeção ---------- */

export interface PalpiteView {
  id: number;
  /** Grupo do "Quem ganha a próxima?". */
  auto: number | null;
  text: string;
  by: string;
  target: Palpite["target"];
  aboutMe: boolean;
  closesAt: number;
  phase: PalpitePhase;
  until: number | null;
  /** Resenhas em jogo agora. É a única conta que o alvo recebe. */
  total: number;
  /** Vantagem e chance do Vai. Nulas para o alvo enquanto o palpite está no ar. */
  d: number | null;
  chance: number | null;
  /** Peças na gangorra. `conta` só aparece na minha e, depois que acaba, em todas. */
  trades: { n: number; side: Side; piece: PieceKind; amount: number; conta: string | null }[];
  mine: { side: Side; paid: number; prize: number; sell: number } | null;
  /** Quanto eu ainda posso pôr aqui. */
  max: number;
  /** O que o aviso diz, e quantos já confirmaram. */
  claim: Side | null;
  confirmed: number;
  myConfirm: Side | null;
  canNotice: boolean;
  voted: number;
  myVote: Side | null;
  result: Side | null;
  closedAt: number | null;
  nets: Record<string, number>;
}

export interface BolsaView {
  balance: number;
  broke: boolean;
  palpites: PalpiteView[];
  /** Saldos sem contar o que está no ar, para não entregar quem apostou. */
  ranking: { conta: string; name: string; balance: number }[];
  feed: BolsaEvent[];
  extrato: Move[];
  vales: { conta: string; phase: Vale["phase"]; options: string[]; mico: string | null; until: number | null; voted: number; myVote: number | null }[];
  nextTick: number | null;
}

export function viewBolsa(s: BolsaState, me: string): BolsaView {
  const balance = balanceOf(s, me);
  const hidden = new Set(s.palpites.filter((p) => !isClosed(p) && isTarget(p, me)).map((p) => p.id));
  return {
    balance,
    broke: !!s.contas[me] && isBroke(s, me),
    palpites: s.palpites.map((p): PalpiteView => {
      const closed = isClosed(p);
      const blind = hidden.has(p.id);
      const held = p.pos[me];
      return {
        id: p.id,
        auto: p.auto ?? null,
        text: p.text,
        by: p.by,
        target: p.target,
        aboutMe: isTarget(p, me),
        closesAt: p.closesAt,
        phase: p.phase,
        until: p.until,
        total: Object.values(p.pos).reduce((t, x) => t + x.paid, 0),
        d: blind ? null : p.d,
        chance: blind ? null : chanceOf(p.d),
        trades: blind ? [] : p.trades.map((t) => ({ n: t.n, side: t.side, piece: t.piece, amount: t.amount, conta: closed || t.conta === me ? t.conta : null })),
        mine: held ? { side: held.side, paid: held.paid, prize: prizeOf(held.shares), sell: sellValue(p.d, held.side, held.shares) } : null,
        max: s.contas[me] && !closed && !isTarget(p, me) ? Math.max(0, maxBet(balance, held?.paid ?? 0)) : 0,
        claim: p.phase === "aviso" ? (Object.values(p.confirms)[0] ?? null) : null,
        confirmed: Object.keys(p.confirms).length,
        myConfirm: p.confirms[me] ?? null,
        canNotice: p.auto === undefined && !p.noticed.includes(me),
        voted: Object.keys(p.votes).length,
        myVote: p.votes[me] ?? null,
        result: p.result,
        closedAt: p.closedAt,
        nets: closed ? p.nets : {},
      };
    }),
    ranking: Object.entries(s.contas)
      .map(([conta, c]) => ({ conta, name: c.name, balance: publicBalance(s, conta) }))
      .sort((a, b) => b.balance - a.balance),
    // O alvo não recebe os avisos de aposta: eles contam para que lado a turma está indo.
    feed: s.feed.filter((e) => !(e.p !== undefined && hidden.has(e.p) && ["aposta", "fora", "virada"].includes(e.kind))).slice(-20),
    extrato: s.ledger.filter((m) => m.conta === me).slice(-30),
    vales: Object.entries(s.vales).map(([conta, v]) => ({
      conta,
      phase: v.phase,
      options: v.phase === "voto" ? v.options : [],
      mico: v.phase === "decide" || v.phase === "pagando" ? v.mico : null,
      until: v.phase === "voto" ? v.until : null,
      voted: v.phase === "voto" ? Object.keys(v.votes).length : 0,
      myVote: v.phase === "voto" ? (v.votes[me] ?? null) : null,
    })),
    nextTick: nextTick(s),
  };
}
