import { assertRule, drawFresh, type Player, type Rng, zeroScores } from "./core";
import type { PromptItem } from "./provavel";

/**
 * É sexo ou não é?: aparece um prazer do dia a dia ("Estrogonofe de carne") e cada um vota,
 * em segredo, se é sexo ou não é. Na revelação sai o veredito da turma; quem votou com a
 * maioria ganha um ponto de sintonia. No fim, o Hall do Sexo lista tudo que a turma aprovou.
 */
export interface SexoConfig {
  rounds: number;
}
export const DEFAULT_SEXO_CONFIG: SexoConfig = { rounds: 10 };
export const SEXO_MIN = 2;

export type SexoVerdict = "sexo" | "nao" | "empate";

export interface SexoJudged {
  text: string;
  verdict: SexoVerdict;
  /** Porcentagem que votou "é sexo". */
  pct: number;
}

export interface SexoState {
  game: "sexo";
  config: SexoConfig;
  players: Player[];
  round: number;
  phase: "vote" | "reveal" | "end";
  item: PromptItem;
  /** true = é sexo. */
  votes: Record<string, boolean>;
  verdict: SexoVerdict | null;
  gained: Record<string, number>;
  scores: Record<string, number>;
  /** Tudo que já foi julgado na partida, para o Hall do Sexo no fim. */
  judged: SexoJudged[];
  used: string[];
}

export type SexoAction = { type: "vote"; playerId: string; yes: boolean } | { type: "swap" } | { type: "reveal" } | { type: "next" };

function begin(s: SexoState, pool: readonly PromptItem[], rng: Rng): SexoState {
  const d = drawFresh(rng, pool, s.used, s.item?.id);
  return { ...s, round: s.round + 1, phase: "vote", item: d.item, used: d.used, votes: {}, verdict: null, gained: {} };
}

export function createSexo(config: SexoConfig, players: Player[], pool: readonly PromptItem[], rng: Rng): SexoState {
  assertRule(players.length >= SEXO_MIN, "players", `Precisa de pelo menos ${SEXO_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nada para julgar nos temas escolhidos.");
  const s: SexoState = {
    game: "sexo",
    config,
    players,
    round: 0,
    phase: "vote",
    item: undefined as unknown as PromptItem,
    votes: {},
    verdict: null,
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    judged: [],
    used: [],
  };
  return begin(s, pool, rng);
}

export function reduceSexo(s: SexoState, a: SexoAction, pool: readonly PromptItem[], rng: Rng): SexoState {
  switch (a.type) {
    case "vote":
      assertRule(s.phase === "vote", "phase", "A votação já fechou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      return { ...s, votes: { ...s.votes, [a.playerId]: a.yes } };
    case "swap": {
      assertRule(s.phase === "vote" && Object.keys(s.votes).length === 0, "phase", "Só dá para trocar antes do primeiro voto.");
      const d = drawFresh(rng, pool, s.used, s.item.id);
      return { ...s, item: d.item, used: d.used };
    }
    case "reveal": {
      assertRule(s.phase === "vote", "phase", "Já revelou.");
      const all = Object.values(s.votes);
      assertRule(all.length > 0, "empty", "Ninguém votou ainda.");
      const yes = all.filter(Boolean).length;
      const no = all.length - yes;
      const verdict: SexoVerdict = yes > no ? "sexo" : no > yes ? "nao" : "empate";
      const gained: Record<string, number> = {};
      if (verdict !== "empate") Object.entries(s.votes).forEach(([id, v]) => v === (verdict === "sexo") && (gained[id] = 1));
      const scores = { ...s.scores };
      Object.keys(gained).forEach((id) => (scores[id] = (scores[id] ?? 0) + 1));
      const pct = Math.round((yes / all.length) * 100);
      return { ...s, phase: "reveal", verdict, gained, scores, judged: [...s.judged, { text: s.item.text, verdict, pct }] };
    }
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng);
  }
}

export function viewSexoFor(s: SexoState, viewerId: string) {
  return {
    game: "sexo" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    item: s.item,
    voted: Object.keys(s.votes),
    myVote: s.votes[viewerId] ?? null,
    votes: s.phase === "vote" ? {} : s.votes,
    verdict: s.verdict,
    gained: s.gained,
    scores: s.scores,
    judged: s.judged,
  };
}
export type SexoView = ReturnType<typeof viewSexoFor>;
