import { assertRule, drawFresh, shuffle, type Player, type Rng, zeroScores } from "./core";
import type { PromptItem } from "./provavel";

/**
 * Termômetro: aparece um assunto ("Abacaxi na pizza") e uma pessoa da vez. Ela diz, em segredo,
 * quanto gosta disso de 0 a 10; o resto chuta a nota dela. Acertou em cheio: 3 pontos; errou por 1: 2;
 * por 2: 1. A pessoa da vez ganha 1 ponto se alguém acertar em cheio (a turma te conhece!).
 */
export interface TermometroConfig {
  rounds: number;
}
export const DEFAULT_TERMOMETRO_CONFIG: TermometroConfig = { rounds: 8 };
export const TERMOMETRO_MIN = 3;

export interface TermometroState {
  game: "termometro";
  config: TermometroConfig;
  players: Player[];
  /** Ordem de quem é a vez. */
  order: string[];
  round: number;
  phase: "guess" | "reveal" | "end";
  item: PromptItem;
  targetId: string;
  /** Nota da pessoa da vez e chutes dos outros (0 a 10). */
  values: Record<string, number>;
  gained: Record<string, number>;
  scores: Record<string, number>;
  used: string[];
}

export type TermometroAction =
  | { type: "set"; playerId: string; value: number }
  | { type: "reveal" }
  | { type: "swap" }
  | { type: "skip-target"; absent?: string[] }
  | { type: "next" };

/** Pontos por distância do chute até a nota de verdade. */
export const termometroPoints = (diff: number) => (diff === 0 ? 3 : diff === 1 ? 2 : diff === 2 ? 1 : 0);

function begin(s: TermometroState, pool: readonly PromptItem[], rng: Rng): TermometroState {
  const d = drawFresh(rng, pool, s.used, s.item?.id);
  const round = s.round + 1;
  return { ...s, round, phase: "guess", item: d.item, used: d.used, targetId: s.order[(round - 1) % s.order.length]!, values: {}, gained: {} };
}

export function createTermometro(config: TermometroConfig, players: Player[], pool: readonly PromptItem[], rng: Rng): TermometroState {
  assertRule(players.length >= TERMOMETRO_MIN, "players", `Precisa de pelo menos ${TERMOMETRO_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhum assunto para os temas escolhidos.");
  const s: TermometroState = {
    game: "termometro",
    config,
    players,
    order: shuffle(
      rng,
      players.map((p) => p.id),
    ),
    round: 0,
    phase: "guess",
    item: undefined as unknown as PromptItem,
    targetId: "",
    values: {},
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return begin(s, pool, rng);
}

export function reduceTermometro(s: TermometroState, a: TermometroAction, pool: readonly PromptItem[], rng: Rng): TermometroState {
  switch (a.type) {
    case "set":
      assertRule(s.phase === "guess", "phase", "Os chutes já fecharam.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      assertRule(Number.isInteger(a.value) && a.value >= 0 && a.value <= 10, "value", "Escolha de 0 a 10.");
      return { ...s, values: { ...s.values, [a.playerId]: a.value } };
    case "reveal": {
      assertRule(s.phase === "guess", "phase", "Já revelou.");
      const truth = s.values[s.targetId];
      assertRule(truth !== undefined, "target", "A pessoa da vez ainda não deu a nota dela.");
      const gained: Record<string, number> = {};
      let exact = false;
      Object.entries(s.values).forEach(([id, v]) => {
        if (id === s.targetId) return;
        const pts = termometroPoints(Math.abs(v - truth));
        if (pts) gained[id] = pts;
        if (pts === 3) exact = true;
      });
      if (exact) gained[s.targetId] = 1;
      const scores = { ...s.scores };
      Object.entries(gained).forEach(([id, v]) => (scores[id] = (scores[id] ?? 0) + v));
      return { ...s, phase: "reveal", gained, scores };
    }
    case "swap": {
      assertRule(s.phase === "guess" && Object.keys(s.values).length === 0, "phase", "Só dá para trocar antes do primeiro chute.");
      const d = drawFresh(rng, pool, s.used, s.item.id);
      return { ...s, item: d.item, used: d.used };
    }
    case "skip-target": {
      // A pessoa da vez saiu: passa para a próxima da ordem que ainda está na sala.
      assertRule(s.phase === "guess", "phase", "Só dá para pular antes de revelar.");
      const away = new Set([...(a.absent ?? []), s.targetId]);
      const start = s.order.indexOf(s.targetId);
      for (let i = 1; i <= s.order.length; i++) {
        const id = s.order[(start + i) % s.order.length]!;
        if (!away.has(id)) return { ...s, targetId: id, values: {} };
      }
      return s;
    }
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng);
  }
}

export function viewTermometroFor(s: TermometroState, viewerId: string) {
  const open = s.phase !== "guess";
  return {
    game: "termometro" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    item: s.item,
    targetId: s.targetId,
    set: Object.keys(s.values),
    myValue: s.values[viewerId] ?? null,
    values: open ? s.values : {},
    gained: open ? s.gained : {},
    scores: s.scores,
  };
}
export type TermometroView = ReturnType<typeof viewTermometroFor>;
