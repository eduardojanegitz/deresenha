import { assertRule, drawFresh, shuffle, type Player, type Rng, zeroScores } from "./core";

/**
 * Verdade ou desafio: na sua vez, escolha verdade ou desafio. Aparece a carta para todo mundo; você
 * responde em voz alta ou cumpre o desafio, e a turma vota se valeu. Verdade cumprida vale 1 ponto;
 * desafio cumprido, 2. Dá para trocar a carta uma vez por vez.
 */
export interface VerdadeConfig {
  /** Quantas vezes cada pessoa joga. */
  rounds: number;
}
export const DEFAULT_VERDADE_CONFIG: VerdadeConfig = { rounds: 2 };
export const VERDADE_MIN = 2;

export interface VerdadeCard {
  id: string;
  theme: string;
  kind: "verdade" | "desafio";
  text: string;
}

export interface VerdadeState {
  game: "verdade";
  config: VerdadeConfig;
  players: Player[];
  order: string[];
  turn: number;
  phase: "choose" | "do" | "result" | "end";
  playerId: string;
  kind: "verdade" | "desafio" | null;
  card: VerdadeCard | null;
  swapped: boolean;
  /** Voto de cada pessoa da turma: true = valeu. */
  votes: Record<string, boolean>;
  passed: boolean | null;
  scores: Record<string, number>;
  used: string[];
}

export type VerdadeAction =
  | { type: "choose"; kind: "verdade" | "desafio" }
  | { type: "swap" }
  | { type: "vote"; playerId: string; ok: boolean }
  | { type: "close"; absent?: string[] }
  | { type: "pass-turn"; absent: string[] }
  | { type: "next"; absent?: string[] };

export const verdadePoints = (kind: "verdade" | "desafio") => (kind === "desafio" ? 2 : 1);
const totalTurns = (s: VerdadeState) => s.order.length * s.config.rounds;

function nextTurn(s: VerdadeState, absent: readonly string[] = []): VerdadeState {
  let turn = s.turn;
  while (turn < totalTurns(s)) {
    turn += 1;
    const id = s.order[(turn - 1) % s.order.length]!;
    if (!absent.includes(id)) return { ...s, turn, phase: "choose", playerId: id, kind: null, card: null, swapped: false, votes: {}, passed: null };
  }
  return { ...s, phase: "end" };
}

function drawKind(s: VerdadeState, kind: "verdade" | "desafio", pool: readonly VerdadeCard[], rng: Rng) {
  const sub = pool.filter((c) => c.kind === kind);
  return drawFresh(rng, sub, s.used, s.card?.id);
}

export function createVerdade(config: VerdadeConfig, players: Player[], rng: Rng): VerdadeState {
  assertRule(players.length >= VERDADE_MIN, "players", `Precisa de pelo menos ${VERDADE_MIN} pessoas.`);
  const s: VerdadeState = {
    game: "verdade",
    config,
    players,
    order: shuffle(
      rng,
      players.map((p) => p.id),
    ),
    turn: 0,
    phase: "choose",
    playerId: "",
    kind: null,
    card: null,
    swapped: false,
    votes: {},
    passed: null,
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return nextTurn(s);
}

/** Fecha a votação: valeu se a maioria de quem votou disse que sim (empate conta a favor). */
function close(s: VerdadeState): VerdadeState {
  const all = Object.values(s.votes);
  const yes = all.filter(Boolean).length;
  const passed = yes * 2 >= all.length;
  const scores = { ...s.scores };
  if (passed && s.kind) scores[s.playerId] = (scores[s.playerId] ?? 0) + verdadePoints(s.kind);
  return { ...s, phase: "result", passed, scores };
}

export function reduceVerdade(s: VerdadeState, a: VerdadeAction, pool: readonly VerdadeCard[], rng: Rng): VerdadeState {
  switch (a.type) {
    case "choose": {
      assertRule(s.phase === "choose", "phase", "Já escolheu.");
      const d = drawKind(s, a.kind, pool, rng);
      return { ...s, phase: "do", kind: a.kind, card: d.item, used: d.used };
    }
    case "swap": {
      assertRule(s.phase === "do" && s.kind !== null, "phase", "Escolha antes de trocar.");
      assertRule(!s.swapped, "swapped", "Só dá para trocar uma vez.");
      assertRule(Object.keys(s.votes).length === 0, "phase", "A turma já começou a votar.");
      const d = drawKind(s, s.kind, pool, rng);
      return { ...s, card: d.item, used: d.used, swapped: true };
    }
    case "vote":
      assertRule(s.phase === "do", "phase", "A votação não está aberta.");
      assertRule(a.playerId !== s.playerId && s.players.some((p) => p.id === a.playerId), "forbidden", "Quem está na vez não vota.");
      return { ...s, votes: { ...s.votes, [a.playerId]: a.ok } };
    case "close":
      assertRule(s.phase === "do", "phase", "A votação não está aberta.");
      assertRule(Object.keys(s.votes).length > 0, "empty", "Ninguém votou ainda.");
      return close(s);
    case "pass-turn":
      assertRule(s.phase === "choose" || s.phase === "do", "phase", "A vez já acabou.");
      return nextTurn(s, a.absent);
    case "next":
      assertRule(s.phase === "result", "phase", "Feche a votação antes.");
      return nextTurn(s, a.absent);
  }
}

/** Fecha sozinho quando todos os presentes (menos quem está na vez) votaram. */
export function verdadeAllVoted(s: VerdadeState, absent: ReadonlySet<string>): boolean {
  const voters = s.players.filter((p) => p.id !== s.playerId && !absent.has(p.id));
  return s.phase === "do" && Object.keys(s.votes).length > 0 && voters.every((p) => s.votes[p.id] !== undefined);
}
export const closeVerdade = close;

export function viewVerdadeFor(s: VerdadeState, viewerId: string) {
  return {
    game: "verdade" as const,
    phase: s.phase,
    turn: s.turn,
    totalTurns: totalTurns(s),
    config: s.config,
    players: s.players,
    playerId: s.playerId,
    kind: s.kind,
    card: s.card,
    swapped: s.swapped,
    voted: Object.keys(s.votes),
    myVote: s.votes[viewerId] ?? null,
    yes: s.phase === "result" ? Object.values(s.votes).filter(Boolean).length : null,
    no: s.phase === "result" ? Object.values(s.votes).filter((v) => !v).length : null,
    passed: s.passed,
    scores: s.scores,
  };
}
export type VerdadeView = ReturnType<typeof viewVerdadeFor>;
