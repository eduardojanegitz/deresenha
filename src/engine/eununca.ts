import { assertRule, drawFresh, type Player, type Rng, zeroScores } from "./core";
import type { PromptItem } from "./provavel";

/**
 * Eu Nunca: aparece "Eu nunca…" e cada um responde no próprio celular se já fez ou nunca fez.
 * As respostas aparecem juntas, com nome. Cada "já fiz" soma um ponto de experiência:
 * no fim, a turma descobre quem é o mais vivido e quem é o santinho.
 */
export interface EuNuncaConfig {
  rounds: number;
}
export const DEFAULT_EU_NUNCA_CONFIG: EuNuncaConfig = { rounds: 10 };
export const EU_NUNCA_MIN = 2;

export interface EuNuncaState {
  game: "eu-nunca";
  config: EuNuncaConfig;
  players: Player[];
  round: number;
  phase: "answer" | "reveal" | "end";
  prompt: PromptItem;
  /** true = já fiz. */
  answers: Record<string, boolean>;
  scores: Record<string, number>;
  used: string[];
}

export type EuNuncaAction = { type: "answer"; playerId: string; did: boolean } | { type: "swap" } | { type: "reveal" } | { type: "next" };

function begin(s: EuNuncaState, pool: readonly PromptItem[], rng: Rng): EuNuncaState {
  const d = drawFresh(rng, pool, s.used, s.prompt?.id);
  return { ...s, round: s.round + 1, phase: "answer", prompt: d.item, used: d.used, answers: {} };
}

export function createEuNunca(config: EuNuncaConfig, players: Player[], pool: readonly PromptItem[], rng: Rng): EuNuncaState {
  assertRule(players.length >= EU_NUNCA_MIN, "players", `Precisa de pelo menos ${EU_NUNCA_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma frase para os temas escolhidos.");
  const s: EuNuncaState = {
    game: "eu-nunca",
    config,
    players,
    round: 0,
    phase: "answer",
    prompt: undefined as unknown as PromptItem,
    answers: {},
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return begin(s, pool, rng);
}

export function reduceEuNunca(s: EuNuncaState, a: EuNuncaAction, pool: readonly PromptItem[], rng: Rng): EuNuncaState {
  switch (a.type) {
    case "answer":
      assertRule(s.phase === "answer", "phase", "As respostas desta rodada já foram reveladas.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      return { ...s, answers: { ...s.answers, [a.playerId]: a.did } };
    case "swap": {
      assertRule(s.phase === "answer" && Object.keys(s.answers).length === 0, "phase", "Só dá para trocar antes da primeira resposta.");
      const d = drawFresh(rng, pool, s.used, s.prompt.id);
      return { ...s, prompt: d.item, used: d.used };
    }
    case "reveal": {
      assertRule(s.phase === "answer", "phase", "Já revelou.");
      assertRule(Object.keys(s.answers).length > 0, "empty", "Ninguém respondeu ainda.");
      const scores = { ...s.scores };
      Object.entries(s.answers).forEach(([id, did]) => did && (scores[id] = (scores[id] ?? 0) + 1));
      return { ...s, phase: "reveal", scores };
    }
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng);
  }
}

export function viewEuNuncaFor(s: EuNuncaState, viewerId: string) {
  return {
    game: "eu-nunca" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    prompt: s.prompt,
    answered: Object.keys(s.answers),
    myAnswer: s.answers[viewerId] ?? null,
    answers: s.phase === "answer" ? {} : s.answers,
    scores: s.scores,
  };
}
export type EuNuncaView = ReturnType<typeof viewEuNuncaFor>;
