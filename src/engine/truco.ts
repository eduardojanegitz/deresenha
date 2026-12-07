import { assertRule, shuffle, type Player, type Rng } from "./core";

/**
 * Truco (Paulista ou Mineiro) para 2, 4 ou 6 pessoas, em duplas que se alternam na mesa
 * (time 0 nos lugares pares, time 1 nos ímpares). Quem sobra assiste e provoca (plateia).
 *
 * - Baralho de 40 cartas (sem 8, 9, 10). Força comum: 4 5 6 7 Q J K A 2 3.
 * - Paulista: vira uma carta; a manilha é a próxima força (depois do 3 vem o 4). Entre manilhas:
 *   ouros < espadas < copas < paus (zap). Mineiro: manilhas fixas 4♣ > 7♥ > A♠ > 7♦.
 * - Cada mão tem até 3 vazas; leva a mão quem fizer 2. Empate (cangou): a primeira vaza decide
 *   se foi a outra que empatou; se a primeira empatou, a próxima decide; tudo empatado, ninguém pontua.
 * - Mão vale 1. Truco pede 3, depois 6, 9 e 12. Quem pediu não pode aumentar de novo em seguida.
 *   Correu: o outro time leva o que valia antes do pedido.
 * - Mão de onze: o time com 11 vê as cartas do parceiro e decide se joga (vale 3) ou corre (o outro
 *   leva 1). Sem truco. Mão de ferro (os dois com 11): todo mundo joga sem ver as próprias cartas.
 * - A partir da segunda vaza dá para jogar carta coberta (não vale nada).
 * - Partida até 12 pontos.
 */
export type TrucoVariant = "paulista" | "mineiro";
export interface TrucoConfig {
  variant: TrucoVariant;
  /** Segundos por jogada (0 = sem tempo). */
  seconds: number;
}
export const DEFAULT_TRUCO_CONFIG: TrucoConfig = { variant: "paulista", seconds: 25 };
export const TRUCO_MIN = 2;
export const TRUCO_SECONDS = [15, 25, 40, 0];
export const TRUCO_TARGET = 12;
/** Pausa entre uma mão e a próxima, para todo mundo ver o resultado. */
export const TRUCO_PAUSE_MS = 4500;
/** Tempo para responder um truco ou decidir a mão de onze. */
export const TRUCO_ANSWER_MS = 20_000;

export const RANKS = "4567QJKA23";
/** Ordem de força das manilhas no Paulista: ouros, espadas, copas, paus. */
export const SUITS = "oecp";
export const SUIT_SYMBOL: Record<string, string> = { o: "♦", e: "♠", c: "♥", p: "♣" };
const MINEIRO_MANILHAS = ["7o", "Ae", "7c", "4p"];
export const STAKES = [1, 3, 6, 9, 12];

export const TRUCO_SAYS = [
  "Vem pro pau! 💪",
  "Tá com medo? 🐔",
  "Essa é nossa!",
  "Pede seis se tiver coragem!",
  "Mão boa, hein? 😏",
  "Blefe descarado!",
  "Calma que eu tenho zap",
  "Parceiro, confia!",
  "Ih, deu ruim…",
  "Corre não, covarde!",
  "Que mão de alface 🥬",
  "Chora não! 😭",
];
export const TRUCO_SIGNALS = ["Tenho zap ♣", "Tenho copas ♥", "Tenho espadilha ♠", "Tenho pica-fumo ♦", "Tenho três", "Tenho dois", "Tô sem nada", "Truca!", "Não truca"];

export type Team = 0 | 1;
export interface TrucoPlay {
  playerId: string;
  card: string;
  covered: boolean;
}
export interface TrucoRound {
  winner: Team | null;
  plays: TrucoPlay[];
  /** Quem jogou a carta que levou a vaza (ou quem abriu, se empatou). */
  topId: string;
}
export interface TrucoHandResult {
  winner: Team | null;
  points: number;
  reason: "rounds" | "ran" | "tie" | "eleven-ran";
  /** Quem correu, se alguém correu. */
  ranId?: string;
}
export interface TrucoStats {
  trucos: Record<string, number>;
  runs: Record<string, number>;
  zaps: Record<string, number>;
  vazas: Record<string, number>;
}

export interface TrucoState {
  game: "truco";
  config: TrucoConfig;
  /** Só quem está jogando (a plateia fica em `audience`). */
  players: Player[];
  audience: Player[];
  /** Lugares na mesa, em ordem de jogo. Time = índice % 2. */
  seats: string[];
  phase: "eleven" | "play" | "hand-end" | "end";
  hand: number;
  dealer: number;
  vira: string | null;
  cards: Record<string, string[]>;
  table: TrucoPlay[];
  rounds: TrucoRound[];
  turn: number;
  /** Quem abriu a vaza atual. */
  leader: number;
  stake: number;
  raisedBy: Team | null;
  pending: { by: string; team: Team; to: number } | null;
  elevenTeam: Team | null;
  iron: boolean;
  teamScores: [number, number];
  last: TrucoHandResult | null;
  deadline: number | null;
  signals: Record<string, { idx: number; at: number }>;
  says: Record<string, { idx: number; at: number }>;
  stats: TrucoStats;
  /** Pontos por pessoa (os do time dela), para o placar da noite. */
  scores: Record<string, number>;
}

export type TrucoAction =
  | { type: "play"; playerId: string; index: number; covered: boolean; now: number }
  | { type: "truco"; playerId: string; now: number }
  | { type: "answer"; playerId: string; choice: "accept" | "run" | "raise"; now: number }
  | { type: "eleven"; playerId: string; play: boolean; now: number }
  | { type: "signal"; playerId: string; idx: number; now: number }
  | { type: "say"; playerId: string; idx: number; now: number }
  | { type: "time-up"; now: number; absent?: string[] }
  | { type: "auto"; now: number; absent: string[] };

export const teamOf = (s: Pick<TrucoState, "seats">, id: string): Team => (s.seats.indexOf(id) % 2) as Team;
const other = (t: Team): Team => (t === 0 ? 1 : 0);
const nextStake = (v: number) => STAKES[STAKES.indexOf(v) + 1] ?? null;

/** Rank da manilha no Paulista (a força seguinte à da vira). */
export function manilhaRank(vira: string): string {
  return RANKS[(RANKS.indexOf(vira[0]!) + 1) % RANKS.length]!;
}

export function isManilha(card: string, variant: TrucoVariant, vira: string | null): boolean {
  if (variant === "mineiro") return MINEIRO_MANILHAS.includes(card);
  return !!vira && card[0] === manilhaRank(vira);
}

/** Força de uma carta: 0 a 9 pela ordem comum; manilhas de 100 a 103. */
export function cardStrength(card: string, variant: TrucoVariant, vira: string | null): number {
  if (variant === "mineiro") {
    const m = MINEIRO_MANILHAS.indexOf(card);
    if (m >= 0) return 100 + m;
  } else if (vira && card[0] === manilhaRank(vira)) return 100 + SUITS.indexOf(card[1]!);
  return RANKS.indexOf(card[0]!);
}

export const isZap = (card: string, variant: TrucoVariant, vira: string | null) => isManilha(card, variant, vira) && cardStrength(card, variant, vira) === 103;

export function trucoDeck(): string[] {
  return [...RANKS].flatMap((r) => [...SUITS].map((s) => r + s));
}

/** Quem leva a mão olhando as vazas jogadas (undefined = ainda não decidiu; null = ninguém). */
export function handWinner(rounds: readonly (Team | null)[]): Team | null | undefined {
  const [r1, r2, r3] = rounds;
  if (rounds.length < 2) return undefined;
  if (rounds.length === 2) {
    if (r1 !== null && r1 === r2) return r1!;
    if (r1 === null && r2 !== null) return r2!;
    if (r1 !== null && r2 === null) return r1!;
    return undefined;
  }
  if (r3 !== null && r3 !== undefined) return r3;
  // A terceira empatou: vale a primeira; se tudo empatou, ninguém leva.
  return r1 ?? null;
}

function zero(ids: string[]) {
  return Object.fromEntries(ids.map((id) => [id, 0]));
}

function deal(s: TrucoState, rng: Rng, now: number): TrucoState {
  const deck = shuffle(rng, trucoDeck());
  const cards: Record<string, string[]> = {};
  s.seats.forEach((id, i) => (cards[id] = deck.slice(i * 3, i * 3 + 3)));
  const vira = s.config.variant === "paulista" ? deck[s.seats.length * 3]! : null;
  const dealer = (s.dealer + 1) % s.seats.length;
  const first = (dealer + 1) % s.seats.length;
  const [a, b] = s.teamScores;
  const iron = a === TRUCO_TARGET - 1 && b === TRUCO_TARGET - 1;
  const elevenTeam: Team | null = iron ? null : a === TRUCO_TARGET - 1 ? 0 : b === TRUCO_TARGET - 1 ? 1 : null;
  const base: TrucoState = {
    ...s,
    hand: s.hand + 1,
    dealer,
    vira,
    cards,
    table: [],
    rounds: [],
    turn: first,
    leader: first,
    stake: 1,
    raisedBy: null,
    pending: null,
    elevenTeam,
    iron,
    last: null,
    signals: {},
  };
  if (elevenTeam !== null) return { ...base, phase: "eleven", deadline: now + TRUCO_ANSWER_MS };
  return { ...base, phase: "play", deadline: turnDeadline(base, now) };
}

const turnDeadline = (s: TrucoState, now: number) => (s.config.seconds ? now + s.config.seconds * 1000 : null);

export function createTruco(config: TrucoConfig, all: Player[], rng: Rng, now: number): TrucoState {
  assertRule(all.length >= TRUCO_MIN, "players", "Truco precisa de pelo menos 2 pessoas.");
  const order = shuffle(rng, all);
  const n = order.length >= 6 ? 6 : order.length >= 4 ? 4 : 2;
  const players = order.slice(0, n);
  const ids = players.map((p) => p.id);
  const s: TrucoState = {
    game: "truco",
    config,
    players,
    audience: order.slice(n),
    seats: ids,
    phase: "play",
    hand: 0,
    // O primeiro deal avança o carteador: começa no último para o lugar 0 abrir.
    dealer: n - 2 < 0 ? 0 : n - 2,
    vira: null,
    cards: {},
    table: [],
    rounds: [],
    turn: 0,
    leader: 0,
    stake: 1,
    raisedBy: null,
    pending: null,
    elevenTeam: null,
    iron: false,
    teamScores: [0, 0],
    last: null,
    deadline: null,
    signals: {},
    says: {},
    stats: { trucos: zero(ids), runs: zero(ids), zaps: zero(ids), vazas: zero(ids) },
    scores: zero(ids),
  };
  return deal(s, rng, now);
}

function award(s: TrucoState, result: TrucoHandResult, now: number): TrucoState {
  const teamScores: [number, number] = [...s.teamScores];
  if (result.winner !== null) teamScores[result.winner] = Math.min(TRUCO_TARGET, teamScores[result.winner] + result.points);
  const scores = Object.fromEntries(s.seats.map((id) => [id, teamScores[teamOf(s, id)]]));
  const done = teamScores[0] >= TRUCO_TARGET || teamScores[1] >= TRUCO_TARGET;
  return { ...s, teamScores, scores, last: result, pending: null, phase: done ? "end" : "hand-end", deadline: done ? null : now + TRUCO_PAUSE_MS };
}

function closeRound(s: TrucoState, now: number): TrucoState {
  const v = s.config.variant;
  const power = (p: TrucoPlay) => (p.covered ? -1 : cardStrength(p.card, v, s.vira));
  const max = Math.max(...s.table.map(power));
  const tops = s.table.filter((p) => power(p) === max && max >= 0);
  const teams = new Set(tops.map((p) => teamOf(s, p.playerId)));
  const winner: Team | null = teams.size === 1 ? [...teams][0]! : null;
  const topId = winner !== null ? tops[0]!.playerId : s.seats[s.leader]!;
  const stats = { ...s.stats, vazas: { ...s.stats.vazas } };
  if (winner !== null) stats.vazas[topId] = (stats.vazas[topId] ?? 0) + 1;
  const rounds = [...s.rounds, { winner, plays: s.table, topId }];
  const decided = handWinner(rounds.map((r) => r.winner));
  const next = { ...s, rounds, table: [], stats };
  if (decided !== undefined) return award(next, { winner: decided, points: decided === null ? 0 : s.stake, reason: decided === null ? "tie" : "rounds" }, now);
  const leader = s.seats.indexOf(topId);
  return { ...next, leader, turn: leader, deadline: turnDeadline(next, now) };
}

function playCard(s: TrucoState, id: string, index: number, covered: boolean, now: number): TrucoState {
  const hand = s.cards[id] ?? [];
  assertRule(Number.isInteger(index) && index >= 0 && index < hand.length, "card", "Escolha uma carta.");
  assertRule(!covered || (s.rounds.length > 0 && !s.iron), "covered", "Carta coberta só a partir da segunda vaza.");
  const card = hand[index]!;
  const stats = isZap(card, s.config.variant, s.vira) && !covered ? { ...s.stats, zaps: { ...s.stats.zaps, [id]: (s.stats.zaps[id] ?? 0) + 1 } } : s.stats;
  const table = [...s.table, { playerId: id, card, covered }];
  const cards = { ...s.cards, [id]: hand.filter((_, i) => i !== index) };
  const next = { ...s, cards, table, stats };
  if (table.length === s.seats.length) return closeRound(next, now);
  const turn = (s.turn + 1) % s.seats.length;
  return { ...next, turn, deadline: turnDeadline(next, now) };
}

/** A carta mais fraca da mão (para quando o tempo acaba ou a pessoa saiu). */
export function weakestIndex(s: TrucoState, id: string): number {
  const hand = s.cards[id] ?? [];
  let best = 0;
  hand.forEach((c, i) => cardStrength(c, s.config.variant, s.vira) < cardStrength(hand[best]!, s.config.variant, s.vira) && (best = i));
  return best;
}

/** A pessoa da vez pode pedir truco (ou aumentar)? */
export function canTruco(s: TrucoState, id: string): boolean {
  if (s.phase !== "play" || s.pending || s.elevenTeam !== null || s.iron) return false;
  if (s.seats[s.turn] !== id) return false;
  const team = teamOf(s, id);
  return s.raisedBy !== team && nextStake(s.stake) !== null;
}

function answer(s: TrucoState, id: string, choice: "accept" | "run" | "raise", now: number): TrucoState {
  const p = s.pending!;
  if (choice === "run") {
    const runs = { ...s.stats.runs, [id]: (s.stats.runs[id] ?? 0) + 1 };
    return award({ ...s, stats: { ...s.stats, runs } }, { winner: p.team, points: s.stake, reason: "ran", ranId: id }, now);
  }
  const team = teamOf(s, id);
  if (choice === "accept") return { ...s, stake: p.to, raisedBy: p.team, pending: null, deadline: turnDeadline(s, now) };
  const to = nextStake(p.to);
  assertRule(to !== null, "max", "Já está valendo 12.");
  const trucos = { ...s.stats.trucos, [id]: (s.stats.trucos[id] ?? 0) + 1 };
  return { ...s, stake: p.to, raisedBy: p.team, pending: { by: id, team, to }, stats: { ...s.stats, trucos }, deadline: now + TRUCO_ANSWER_MS };
}

export function reduceTruco(s: TrucoState, a: TrucoAction, rng: Rng): TrucoState {
  const seated = (id: string) => s.seats.includes(id);
  switch (a.type) {
    case "play": {
      assertRule(s.phase === "play", "phase", "Agora não dá para jogar.");
      assertRule(!s.pending, "pending", "Responda o truco primeiro.");
      assertRule(s.seats[s.turn] === a.playerId, "turn", "Não é a sua vez.");
      return playCard(s, a.playerId, a.index, a.covered, a.now);
    }
    case "truco": {
      assertRule(canTruco(s, a.playerId), "truco", "Agora não dá para trucar.");
      const to = nextStake(s.stake)!;
      const trucos = { ...s.stats.trucos, [a.playerId]: (s.stats.trucos[a.playerId] ?? 0) + 1 };
      return { ...s, pending: { by: a.playerId, team: teamOf(s, a.playerId), to }, stats: { ...s.stats, trucos }, deadline: a.now + TRUCO_ANSWER_MS };
    }
    case "answer": {
      assertRule(s.phase === "play" && !!s.pending, "phase", "Não tem truco para responder.");
      assertRule(seated(a.playerId) && teamOf(s, a.playerId) !== s.pending!.team, "forbidden", "Quem responde é o outro time.");
      return answer(s, a.playerId, a.choice, a.now);
    }
    case "eleven": {
      assertRule(s.phase === "eleven", "phase", "Não é mão de onze.");
      assertRule(seated(a.playerId) && teamOf(s, a.playerId) === s.elevenTeam, "forbidden", "Quem decide é o time que tem 11.");
      if (!a.play) {
        const runs = { ...s.stats.runs, [a.playerId]: (s.stats.runs[a.playerId] ?? 0) + 1 };
        return award({ ...s, stats: { ...s.stats, runs } }, { winner: other(s.elevenTeam!), points: 1, reason: "eleven-ran", ranId: a.playerId }, a.now);
      }
      const next = { ...s, phase: "play" as const, stake: 3 };
      return { ...next, deadline: turnDeadline(next, a.now) };
    }
    case "signal": {
      assertRule(seated(a.playerId) && s.seats.length > 2, "forbidden", "Sinal é para o parceiro.");
      assertRule(Number.isInteger(a.idx) && a.idx >= 0 && a.idx < TRUCO_SIGNALS.length, "signal", "Sinal inválido.");
      return { ...s, signals: { ...s.signals, [a.playerId]: { idx: a.idx, at: a.now } } };
    }
    case "say": {
      assertRule(seated(a.playerId) || s.audience.some((p) => p.id === a.playerId), "forbidden", "Você não está na mesa.");
      assertRule(Number.isInteger(a.idx) && a.idx >= 0 && a.idx < TRUCO_SAYS.length, "say", "Fala inválida.");
      return { ...s, says: { ...s.says, [a.playerId]: { idx: a.idx, at: a.now } } };
    }
    case "time-up": {
      if (s.phase === "hand-end") return deal(s, rng, a.now);
      if (s.phase === "eleven") return reduceTruco(s, { type: "eleven", playerId: s.seats.find((id) => teamOf(s, id) === s.elevenTeam)!, play: true, now: a.now }, rng);
      if (s.phase !== "play") return s;
      if (s.pending) {
        // Ninguém respondeu: aceita.
        const responder = s.seats.find((id) => teamOf(s, id) !== s.pending!.team)!;
        return answer(s, responder, "accept", a.now);
      }
      const id = s.seats[s.turn]!;
      return playCard(s, id, weakestIndex(s, id), false, a.now);
    }
    case "auto": {
      // Quem saiu da sala: joga a carta mais fraca na vez dele, e o truco é aceito se o time todo saiu.
      if (s.phase !== "play") return s;
      if (s.pending) {
        const responders = s.seats.filter((id) => teamOf(s, id) !== s.pending!.team);
        if (responders.every((id) => a.absent.includes(id))) return answer(s, responders[0]!, "accept", a.now);
        return s;
      }
      const id = s.seats[s.turn]!;
      if (a.absent.includes(id)) return playCard(s, id, weakestIndex(s, id), false, a.now);
      return s;
    }
  }
}

export function viewTrucoFor(s: TrucoState, viewerId: string) {
  const seat = s.seats.indexOf(viewerId);
  const myTeam: Team | null = seat >= 0 ? ((seat % 2) as Team) : null;
  const mine = s.cards[viewerId] ?? [];
  const partnerIds = myTeam === null ? [] : s.seats.filter((id) => id !== viewerId && teamOf(s, id) === myTeam);
  const showPartners = s.phase === "eleven" && myTeam === s.elevenTeam && myTeam !== null;
  return {
    game: "truco" as const,
    phase: s.phase,
    config: s.config,
    players: s.players,
    audience: s.audience,
    seats: s.seats,
    hand: s.hand,
    dealer: s.dealer,
    vira: s.vira,
    manilha: s.config.variant === "paulista" && s.vira ? manilhaRank(s.vira) : null,
    // Na mão de ferro ninguém vê as próprias cartas.
    myCards: s.iron ? mine.map(() => null) : mine,
    counts: Object.fromEntries(s.seats.map((id) => [id, s.cards[id]?.length ?? 0])),
    partnerCards: showPartners ? Object.fromEntries(partnerIds.map((id) => [id, s.cards[id] ?? []])) : null,
    // Carta coberta não aparece para ninguém.
    table: s.table.map((p) => ({ playerId: p.playerId, covered: p.covered, card: p.covered ? null : p.card })),
    rounds: s.rounds.map((r) => ({ winner: r.winner, topId: r.topId, plays: r.plays.map((p) => ({ playerId: p.playerId, covered: p.covered, card: p.covered ? null : p.card })) })),
    turnId: s.phase === "play" ? (s.seats[s.turn] ?? null) : null,
    stake: s.stake,
    pending: s.pending,
    canTruco: canTruco(s, viewerId),
    canCover: s.rounds.length > 0 && !s.iron,
    elevenTeam: s.elevenTeam,
    iron: s.iron,
    teamScores: s.teamScores,
    myTeam,
    last: s.last,
    // Sinal do parceiro aparece; o dos adversários, só que existiu.
    signals: Object.fromEntries(Object.entries(s.signals).map(([id, v]) => [id, partnerIds.includes(id) || id === viewerId ? v : { idx: -1, at: v.at }])),
    says: s.says,
    stats: s.phase === "end" ? s.stats : null,
    scores: s.scores,
  };
}
export type TrucoView = ReturnType<typeof viewTrucoFor>;
