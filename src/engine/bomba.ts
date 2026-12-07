import { assertRule, drawFresh, randInt, shuffle, type Player, type Rng, zeroScores } from "./core";
import type { PromptItem } from "./provavel";

/**
 * Bomba-relógio: sai um tema ("Marcas de carro") e a bomba começa com alguém. Quem está com
 * ela fala em voz alta uma coisa do tema e aperta "passar". A bomba explode num momento
 * secreto (entre 20 e 45 segundos); quem estiver segurando perde a rodada. Cada bomba
 * sobrevivida vale 1 ponto, e no fim quem explodiu mais leva a fama.
 */
export interface BombaConfig {
  rounds: number;
}
export const DEFAULT_BOMBA_CONFIG: BombaConfig = { rounds: 5 };
export const BOMBA_MIN = 3;
/** Intervalo do pavio, em segundos. */
export const BOMBA_FUSE: [number, number] = [20, 45];
/** Tempo mínimo segurando a bomba, para dar tempo de falar. */
export const BOMBA_MIN_HOLD_MS = 900;

export interface BombaState {
  game: "bomba";
  config: BombaConfig;
  players: Player[];
  order: string[];
  round: number;
  phase: "play" | "boom" | "end";
  topic: PromptItem;
  holderId: string;
  /** Segredo: quando explode. Não vai para os celulares. */
  explodesAt: number;
  lastPassAt: number;
  passes: number;
  loserId: string | null;
  losses: Record<string, number>;
  scores: Record<string, number>;
  used: string[];
}

export type BombaAction =
  | { type: "pass"; playerId: string; now: number; absent?: string[] }
  | { type: "explode" }
  | { type: "skip-holder"; now: number; absent: string[] }
  | { type: "next"; now: number; absent?: string[] };

function nextOf(s: BombaState, id: string, absent: readonly string[] = []): string {
  const start = s.order.indexOf(id);
  for (let i = 1; i <= s.order.length; i++) {
    const cand = s.order[(start + i) % s.order.length]!;
    if (!absent.includes(cand)) return cand;
  }
  return id;
}

function begin(s: BombaState, pool: readonly PromptItem[], rng: Rng, now: number, absent: readonly string[] = []): BombaState {
  const d = drawFresh(rng, pool, s.used, s.topic?.id);
  // Quem explodiu começa a próxima (se ainda estiver na sala).
  const first = s.loserId && !absent.includes(s.loserId) ? s.loserId : nextOf(s, s.order[s.order.length - 1]!, absent);
  return {
    ...s,
    round: s.round + 1,
    phase: "play",
    topic: d.item,
    used: d.used,
    holderId: first,
    explodesAt: now + randInt(rng, BOMBA_FUSE[0], BOMBA_FUSE[1]) * 1000,
    lastPassAt: now,
    passes: 0,
    loserId: null,
  };
}

export function createBomba(config: BombaConfig, players: Player[], pool: readonly PromptItem[], rng: Rng, now: number): BombaState {
  assertRule(players.length >= BOMBA_MIN, "players", `Precisa de pelo menos ${BOMBA_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhum tema disponível.");
  const ids = players.map((p) => p.id);
  const s: BombaState = {
    game: "bomba",
    config,
    players,
    order: shuffle(rng, ids),
    round: 0,
    phase: "play",
    topic: undefined as unknown as PromptItem,
    holderId: "",
    explodesAt: 0,
    lastPassAt: now,
    passes: 0,
    loserId: null,
    losses: zeroScores(ids),
    scores: zeroScores(ids),
    used: [],
  };
  return begin(s, pool, rng, now);
}

export function reduceBomba(s: BombaState, a: BombaAction, pool: readonly PromptItem[], rng: Rng): BombaState {
  switch (a.type) {
    case "pass":
      assertRule(s.phase === "play", "phase", "A bomba já explodiu.");
      assertRule(a.playerId === s.holderId, "forbidden", "A bomba não está com você.");
      assertRule(a.now < s.explodesAt, "phase", "Tarde demais: explodiu!");
      assertRule(a.now - s.lastPassAt >= BOMBA_MIN_HOLD_MS, "fast", "Fale uma coisa do tema antes de passar!");
      return { ...s, holderId: nextOf(s, s.holderId, a.absent), lastPassAt: a.now, passes: s.passes + 1 };
    case "explode": {
      if (s.phase !== "play") return s;
      const loser = s.holderId;
      const scores = { ...s.scores };
      s.players.forEach((p) => p.id !== loser && (scores[p.id] = (scores[p.id] ?? 0) + 1));
      return { ...s, phase: "boom", loserId: loser, losses: { ...s.losses, [loser]: (s.losses[loser] ?? 0) + 1 }, scores };
    }
    case "skip-holder":
      // Quem estava com a bomba saiu da sala: ela pula para o próximo.
      assertRule(s.phase === "play", "phase", "A bomba já explodiu.");
      return { ...s, holderId: nextOf(s, s.holderId, a.absent), lastPassAt: a.now };
    case "next":
      assertRule(s.phase === "boom", "phase", "Espere a bomba explodir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng, a.now, a.absent);
  }
}

export function viewBombaFor(s: BombaState) {
  return {
    game: "bomba" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    order: s.order,
    topic: s.topic,
    holderId: s.holderId,
    passes: s.passes,
    lastPassAt: s.lastPassAt,
    loserId: s.loserId,
    losses: s.losses,
    scores: s.scores,
  };
}
export type BombaView = ReturnType<typeof viewBombaFor>;
