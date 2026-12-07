import { assertRule, drawFresh, type Player, type Rng, zeroScores } from "./core";
import type { PromptItem } from "./provavel";

/**
 * Concordo ou discordo: aparece uma frase polêmica ("Café sem açúcar é melhor") e cada um
 * diz, em segredo, se concorda e quantas pessoas da turma vão concordar. Acertou a conta
 * exata: 3 pontos; errou por 1: 1 ponto. A opinião em si não vale ponto, só a leitura da turma.
 */
export interface ConcordoConfig {
  rounds: number;
}
export const DEFAULT_CONCORDO_CONFIG: ConcordoConfig = { rounds: 8 };
export const CONCORDO_MIN = 3;

export interface ConcordoState {
  game: "concordo";
  config: ConcordoConfig;
  players: Player[];
  round: number;
  phase: "vote" | "reveal" | "end";
  item: PromptItem;
  opinions: Record<string, boolean>;
  guesses: Record<string, number>;
  /** Quantos concordaram (na revelação). */
  agreed: number;
  gained: Record<string, number>;
  scores: Record<string, number>;
  used: string[];
}

export type ConcordoAction = { type: "answer"; playerId: string; agree: boolean; guess: number } | { type: "reveal" } | { type: "swap" } | { type: "next" };

export const concordoPoints = (diff: number) => (diff === 0 ? 3 : diff === 1 ? 1 : 0);

function begin(s: ConcordoState, pool: readonly PromptItem[], rng: Rng): ConcordoState {
  const d = drawFresh(rng, pool, s.used, s.item?.id);
  return { ...s, round: s.round + 1, phase: "vote", item: d.item, used: d.used, opinions: {}, guesses: {}, agreed: 0, gained: {} };
}

export function createConcordo(config: ConcordoConfig, players: Player[], pool: readonly PromptItem[], rng: Rng): ConcordoState {
  assertRule(players.length >= CONCORDO_MIN, "players", `Precisa de pelo menos ${CONCORDO_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma frase para os temas escolhidos.");
  const s: ConcordoState = {
    game: "concordo",
    config,
    players,
    round: 0,
    phase: "vote",
    item: undefined as unknown as PromptItem,
    opinions: {},
    guesses: {},
    agreed: 0,
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return begin(s, pool, rng);
}

export function reduceConcordo(s: ConcordoState, a: ConcordoAction, pool: readonly PromptItem[], rng: Rng): ConcordoState {
  switch (a.type) {
    case "answer":
      assertRule(s.phase === "vote", "phase", "A votação já fechou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      assertRule(Number.isInteger(a.guess) && a.guess >= 0 && a.guess <= s.players.length, "guess", `Escolha de 0 a ${s.players.length}.`);
      return { ...s, opinions: { ...s.opinions, [a.playerId]: a.agree }, guesses: { ...s.guesses, [a.playerId]: a.guess } };
    case "reveal": {
      assertRule(s.phase === "vote", "phase", "Já revelou.");
      assertRule(Object.keys(s.opinions).length > 0, "empty", "Ninguém respondeu ainda.");
      const agreed = Object.values(s.opinions).filter(Boolean).length;
      const gained: Record<string, number> = {};
      Object.entries(s.guesses).forEach(([id, g]) => {
        const pts = concordoPoints(Math.abs(g - agreed));
        if (pts) gained[id] = pts;
      });
      const scores = { ...s.scores };
      Object.entries(gained).forEach(([id, v]) => (scores[id] = (scores[id] ?? 0) + v));
      return { ...s, phase: "reveal", agreed, gained, scores };
    }
    case "swap": {
      assertRule(s.phase === "vote" && Object.keys(s.opinions).length === 0, "phase", "Só dá para trocar antes da primeira resposta.");
      const d = drawFresh(rng, pool, s.used, s.item.id);
      return { ...s, item: d.item, used: d.used };
    }
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng);
  }
}

export function viewConcordoFor(s: ConcordoState, viewerId: string) {
  const open = s.phase !== "vote";
  return {
    game: "concordo" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    item: s.item,
    answered: Object.keys(s.opinions),
    myOpinion: s.opinions[viewerId] ?? null,
    myGuess: s.guesses[viewerId] ?? null,
    // Quem concordou fica em segredo: só o total aparece.
    revealed: open ? Object.keys(s.opinions).length : 0,
    guesses: open ? s.guesses : {},
    agreed: open ? s.agreed : null,
    gained: open ? s.gained : {},
    scores: s.scores,
  };
}
export type ConcordoView = ReturnType<typeof viewConcordoFor>;
