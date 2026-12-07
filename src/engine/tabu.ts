import { assertRule, drawFresh, shuffle, type Player, type Rng, zeroScores } from "./core";

/**
 * Palavra proibida: na sua vez, você vê uma palavra e quatro palavras proibidas. Descreva a palavra
 * em voz alta sem falar nenhuma das proibidas; a turma grita o palpite. Quando alguém acertar,
 * toque no nome dessa pessoa: vocês dois ganham 1 ponto e vem a próxima carta. Dá para pular, e
 * quem ouvir uma palavra proibida aperta "Falou proibida!" e a carta é perdida.
 */
export interface TabuConfig {
  /** Quantas vezes cada pessoa descreve. */
  rounds: number;
  seconds: number;
}
export const DEFAULT_TABU_CONFIG: TabuConfig = { rounds: 1, seconds: 60 };
export const TABU_MIN = 3;
export const TABU_SECONDS = [45, 60, 90];

export interface TabuCard {
  id: string;
  word: string;
  banned: string[];
}

export type TabuResult = { cardId: string; word: string; banned: string[]; result: "hit" | "skip" | "foul"; guesserId?: string; buzzerId?: string };

export interface TabuState {
  game: "tabu";
  config: TabuConfig;
  players: Player[];
  order: string[];
  /** Vez atual, contando de 1 até order.length * rounds. */
  turn: number;
  phase: "ready" | "play" | "summary" | "end";
  describerId: string;
  card: TabuCard;
  deadline: number | null;
  /** Cartas desta vez, na ordem. */
  log: TabuResult[];
  scores: Record<string, number>;
  used: string[];
}

export type TabuAction =
  | { type: "start"; now: number }
  | { type: "hit"; guesserId: string }
  | { type: "skip" }
  | { type: "buzz"; playerId: string }
  | { type: "time-up" }
  | { type: "pass-turn"; absent: string[] }
  | { type: "next"; absent?: string[] };

const totalTurns = (s: TabuState) => s.order.length * s.config.rounds;

function draw(s: TabuState, pool: readonly TabuCard[], rng: Rng): Pick<TabuState, "card" | "used"> {
  const d = drawFresh(rng, pool, s.used, s.card?.id);
  return { card: d.item, used: d.used };
}

function nextTurn(s: TabuState, pool: readonly TabuCard[], rng: Rng, absent: readonly string[] = []): TabuState {
  // Pula quem saiu da sala; se acabaram as vezes, fim.
  let turn = s.turn;
  while (turn < totalTurns(s)) {
    turn += 1;
    const id = s.order[(turn - 1) % s.order.length]!;
    if (!absent.includes(id)) return { ...s, ...draw(s, pool, rng), turn, phase: "ready", describerId: id, deadline: null, log: [] };
  }
  return { ...s, phase: "end", deadline: null };
}

export function createTabu(config: TabuConfig, players: Player[], pool: readonly TabuCard[], rng: Rng): TabuState {
  assertRule(players.length >= TABU_MIN, "players", `Precisa de pelo menos ${TABU_MIN} pessoas.`);
  const s: TabuState = {
    game: "tabu",
    config,
    players,
    order: shuffle(
      rng,
      players.map((p) => p.id),
    ),
    turn: 0,
    phase: "ready",
    describerId: "",
    card: undefined as unknown as TabuCard,
    deadline: null,
    log: [],
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return nextTurn(s, pool, rng);
}

export function reduceTabu(s: TabuState, a: TabuAction, pool: readonly TabuCard[], rng: Rng): TabuState {
  const entry = (result: TabuResult["result"], extra: Partial<TabuResult> = {}): TabuResult => ({ cardId: s.card.id, word: s.card.word, banned: s.card.banned, result, ...extra });
  switch (a.type) {
    case "start":
      assertRule(s.phase === "ready", "phase", "A vez já começou.");
      return { ...s, phase: "play", deadline: a.now + s.config.seconds * 1000 };
    case "hit": {
      assertRule(s.phase === "play", "phase", "O tempo acabou.");
      assertRule(a.guesserId !== s.describerId && s.players.some((p) => p.id === a.guesserId), "guesser", "Escolha quem acertou.");
      const scores = { ...s.scores, [s.describerId]: (s.scores[s.describerId] ?? 0) + 1, [a.guesserId]: (s.scores[a.guesserId] ?? 0) + 1 };
      return { ...s, ...draw(s, pool, rng), scores, log: [...s.log, entry("hit", { guesserId: a.guesserId })] };
    }
    case "skip":
      assertRule(s.phase === "play", "phase", "O tempo acabou.");
      return { ...s, ...draw(s, pool, rng), log: [...s.log, entry("skip")] };
    case "buzz":
      assertRule(s.phase === "play", "phase", "O tempo acabou.");
      assertRule(a.playerId !== s.describerId && s.players.some((p) => p.id === a.playerId), "forbidden", "Só quem está chutando pode apitar.");
      return { ...s, ...draw(s, pool, rng), log: [...s.log, entry("foul", { buzzerId: a.playerId })] };
    case "time-up":
      if (s.phase !== "play") return s;
      return { ...s, phase: "summary", deadline: null };
    case "pass-turn":
      // Quem ia descrever saiu da sala: passa para a próxima pessoa.
      assertRule(s.phase === "ready" || s.phase === "play", "phase", "A vez já acabou.");
      return nextTurn(s, pool, rng, a.absent);
    case "next":
      assertRule(s.phase === "summary", "phase", "Espere o tempo acabar.");
      return nextTurn(s, pool, rng, a.absent);
  }
}

export function viewTabuFor(s: TabuState, viewerId: string) {
  const describing = s.describerId === viewerId;
  return {
    game: "tabu" as const,
    phase: s.phase,
    turn: s.turn,
    totalTurns: totalTurns(s),
    config: s.config,
    players: s.players,
    describerId: s.describerId,
    // A carta só aparece para quem descreve.
    card: describing && s.phase === "play" ? s.card : null,
    log: s.log,
    scores: s.scores,
  };
}
export type TabuView = ReturnType<typeof viewTabuFor>;
