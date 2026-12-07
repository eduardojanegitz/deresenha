import { assertRule, drawFresh, type Player, type Rng, zeroScores } from "./core";

/**
 * Fake ou fato: aparece uma curiosidade ("Polvos têm três corações") e cada um vota em segredo
 * se é verdade ou mentira. Na revelação sai a resposta com a explicação. Acertou: 1 ponto.
 * Quem acertar sozinho, contra a turma toda, ganha 2.
 */
export interface FakeFatoConfig {
  rounds: number;
}
export const DEFAULT_FAKEFATO_CONFIG: FakeFatoConfig = { rounds: 10 };
export const FAKEFATO_MIN = 2;

export interface FactItem {
  id: string;
  theme: string;
  text: string;
  truth: boolean;
  why: string;
}

export interface FakeFatoState {
  game: "fakefato";
  config: FakeFatoConfig;
  players: Player[];
  round: number;
  phase: "vote" | "reveal" | "end";
  item: FactItem;
  /** true = acha que é fato. */
  votes: Record<string, boolean>;
  gained: Record<string, number>;
  scores: Record<string, number>;
  used: string[];
}

export type FakeFatoAction = { type: "vote"; playerId: string; fact: boolean } | { type: "reveal" } | { type: "swap" } | { type: "next" };

function begin(s: FakeFatoState, pool: readonly FactItem[], rng: Rng): FakeFatoState {
  const d = drawFresh(rng, pool, s.used, s.item?.id);
  return { ...s, round: s.round + 1, phase: "vote", item: d.item, used: d.used, votes: {}, gained: {} };
}

export function createFakeFato(config: FakeFatoConfig, players: Player[], pool: readonly FactItem[], rng: Rng): FakeFatoState {
  assertRule(players.length >= FAKEFATO_MIN, "players", `Precisa de pelo menos ${FAKEFATO_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma curiosidade disponível.");
  const s: FakeFatoState = {
    game: "fakefato",
    config,
    players,
    round: 0,
    phase: "vote",
    item: undefined as unknown as FactItem,
    votes: {},
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return begin(s, pool, rng);
}

export function reduceFakeFato(s: FakeFatoState, a: FakeFatoAction, pool: readonly FactItem[], rng: Rng): FakeFatoState {
  switch (a.type) {
    case "vote":
      assertRule(s.phase === "vote", "phase", "A votação já fechou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      return { ...s, votes: { ...s.votes, [a.playerId]: a.fact } };
    case "reveal": {
      assertRule(s.phase === "vote", "phase", "Já revelou.");
      assertRule(Object.keys(s.votes).length > 0, "empty", "Ninguém votou ainda.");
      const right = Object.entries(s.votes)
        .filter(([, v]) => v === s.item.truth)
        .map(([id]) => id);
      const lone = right.length === 1 && Object.keys(s.votes).length >= 3;
      const gained: Record<string, number> = {};
      right.forEach((id) => (gained[id] = lone ? 2 : 1));
      const scores = { ...s.scores };
      Object.entries(gained).forEach(([id, v]) => (scores[id] = (scores[id] ?? 0) + v));
      return { ...s, phase: "reveal", gained, scores };
    }
    case "swap": {
      assertRule(s.phase === "vote" && Object.keys(s.votes).length === 0, "phase", "Só dá para trocar antes do primeiro voto.");
      const d = drawFresh(rng, pool, s.used, s.item.id);
      return { ...s, item: d.item, used: d.used };
    }
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng);
  }
}

export function viewFakeFatoFor(s: FakeFatoState, viewerId: string) {
  const open = s.phase !== "vote";
  return {
    game: "fakefato" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    item: { id: s.item.id, theme: s.item.theme, text: s.item.text, truth: open ? s.item.truth : null, why: open ? s.item.why : null },
    voted: Object.keys(s.votes),
    myVote: s.votes[viewerId] ?? null,
    votes: open ? s.votes : {},
    gained: open ? s.gained : {},
    scores: s.scores,
  };
}
export type FakeFatoView = ReturnType<typeof viewFakeFatoFor>;
