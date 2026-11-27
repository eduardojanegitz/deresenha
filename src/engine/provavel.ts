import { assertRule, drawFresh, type Player, type Rng, zeroScores } from "./core";

/**
 * Quem é mais provável?: aparece "Quem é mais provável de…" e cada um vota, no próprio
 * celular, em alguém da roda (vale votar em si mesmo). O mais votado leva o "título".
 * Quem votou junto com a maioria ganha 1 ponto: o jogo premia quem conhece a turma.
 */
export interface PromptItem {
  id: string;
  theme: string;
  text: string;
}

export interface ProvavelConfig {
  rounds: number;
}
export const DEFAULT_PROVAVEL_CONFIG: ProvavelConfig = { rounds: 8 };
export const PROVAVEL_MIN = 3;

export interface ProvavelState {
  game: "provavel";
  config: ProvavelConfig;
  players: Player[];
  round: number;
  phase: "vote" | "reveal" | "end";
  prompt: PromptItem;
  votes: Record<string, string>;
  /** Mais votados da rodada (empate: todos). */
  winners: string[];
  /** Títulos que cada pessoa ganhou ao longo da partida. */
  titles: Record<string, string[]>;
  scores: Record<string, number>;
  gained: Record<string, number>;
  used: string[];
}

export type ProvavelAction = { type: "vote"; playerId: string; targetId: string } | { type: "swap" } | { type: "reveal" } | { type: "next" };

function begin(s: ProvavelState, pool: readonly PromptItem[], rng: Rng): ProvavelState {
  const d = drawFresh(rng, pool, s.used, s.prompt?.id);
  return { ...s, round: s.round + 1, phase: "vote", prompt: d.item, used: d.used, votes: {}, winners: [], gained: {} };
}

export function createProvavel(config: ProvavelConfig, players: Player[], pool: readonly PromptItem[], rng: Rng): ProvavelState {
  assertRule(players.length >= PROVAVEL_MIN, "players", `Precisa de pelo menos ${PROVAVEL_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma pergunta para os temas escolhidos.");
  const ids = players.map((p) => p.id);
  const s: ProvavelState = {
    game: "provavel",
    config,
    players,
    round: 0,
    phase: "vote",
    prompt: undefined as unknown as PromptItem,
    votes: {},
    winners: [],
    titles: Object.fromEntries(ids.map((id) => [id, []])),
    scores: zeroScores(ids),
    gained: {},
    used: [],
  };
  return begin(s, pool, rng);
}

export const provavelTally = (votes: Record<string, string>) => {
  const t: Record<string, number> = {};
  Object.values(votes).forEach((id) => (t[id] = (t[id] ?? 0) + 1));
  return t;
};

/** Transforma "Quem é mais provável de virar coach?" em "Mais provável de virar coach". */
export const titleOf = (text: string) =>
  text
    .replace(/^quem é (mais|a mais|o mais)\s+/i, "")
    .replace(/\?$/, "")
    .replace(/^./, (c) => c.toUpperCase());

export function reduceProvavel(s: ProvavelState, a: ProvavelAction, pool: readonly PromptItem[], rng: Rng): ProvavelState {
  switch (a.type) {
    case "vote":
      assertRule(s.phase === "vote", "phase", "A votação desta pergunta já fechou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      assertRule(s.players.some((p) => p.id === a.targetId), "target", "Escolha alguém da roda.");
      return { ...s, votes: { ...s.votes, [a.playerId]: a.targetId } };
    case "swap": {
      assertRule(s.phase === "vote" && Object.keys(s.votes).length === 0, "phase", "Só dá para trocar antes do primeiro voto.");
      const d = drawFresh(rng, pool, s.used, s.prompt.id);
      return { ...s, prompt: d.item, used: d.used };
    }
    case "reveal": {
      assertRule(s.phase === "vote", "phase", "Já revelou.");
      assertRule(Object.keys(s.votes).length > 0, "empty", "Ninguém votou ainda.");
      const t = provavelTally(s.votes);
      const max = Math.max(...Object.values(t));
      const winners = Object.keys(t).filter((id) => t[id] === max);
      const gained: Record<string, number> = {};
      Object.entries(s.votes).forEach(([voter, target]) => {
        if (winners.includes(target)) gained[voter] = 1;
      });
      const scores = { ...s.scores };
      Object.entries(gained).forEach(([id, v]) => (scores[id] = (scores[id] ?? 0) + v));
      const titles = { ...s.titles };
      winners.forEach((id) => (titles[id] = [...(titles[id] ?? []), titleOf(s.prompt.text)]));
      return { ...s, phase: "reveal", winners, gained, scores, titles };
    }
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng);
  }
}

export function viewProvavelFor(s: ProvavelState, viewerId: string) {
  const open = s.phase !== "vote";
  return {
    game: "provavel" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    prompt: s.prompt,
    voted: Object.keys(s.votes),
    myVote: s.votes[viewerId] ?? null,
    votes: open ? s.votes : {},
    winners: s.winners,
    titles: s.titles,
    scores: s.scores,
    gained: s.gained,
  };
}
export type ProvavelView = ReturnType<typeof viewProvavelFor>;
