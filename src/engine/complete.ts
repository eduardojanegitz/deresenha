import { assertRule, drawFresh, shuffle, type Player, type Rng, zeroScores } from "./core";
import type { PromptItem } from "./provavel";

/**
 * Complete a frase: aparece uma frase com lacuna, cada um completa em segredo, as respostas
 * aparecem embaralhadas e sem nome, e a turma vota na mais engraçada (não vale votar na sua).
 * Cada voto recebido vale um ponto.
 */
export interface CompleteConfig {
  rounds: number;
}
export const DEFAULT_COMPLETE_CONFIG: CompleteConfig = { rounds: 6 };
export const COMPLETE_MIN = 3;
export const COMPLETE_MAX_LEN = 80;

export interface Ballot {
  id: string;
  text: string;
  author: string;
}

export interface CompleteState {
  game: "complete";
  config: CompleteConfig;
  players: Player[];
  round: number;
  phase: "write" | "vote" | "reveal" | "end";
  prompt: PromptItem;
  answers: Record<string, string>;
  ballot: Ballot[];
  votes: Record<string, string>;
  gained: Record<string, number>;
  scores: Record<string, number>;
  used: string[];
}

export type CompleteAction =
  | { type: "write"; playerId: string; text: string }
  | { type: "open-vote" }
  | { type: "vote"; playerId: string; ballotId: string }
  | { type: "reveal" }
  | { type: "swap" }
  | { type: "next" };

function begin(s: CompleteState, pool: readonly PromptItem[], rng: Rng): CompleteState {
  const d = drawFresh(rng, pool, s.used, s.prompt?.id);
  return { ...s, round: s.round + 1, phase: "write", prompt: d.item, used: d.used, answers: {}, ballot: [], votes: {}, gained: {} };
}

export function createComplete(config: CompleteConfig, players: Player[], pool: readonly PromptItem[], rng: Rng): CompleteState {
  assertRule(players.length >= COMPLETE_MIN, "players", `Precisa de pelo menos ${COMPLETE_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma frase para os temas escolhidos.");
  const s: CompleteState = {
    game: "complete",
    config,
    players,
    round: 0,
    phase: "write",
    prompt: undefined as unknown as PromptItem,
    answers: {},
    ballot: [],
    votes: {},
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return begin(s, pool, rng);
}

export function reduceComplete(s: CompleteState, a: CompleteAction, pool: readonly PromptItem[], rng: Rng): CompleteState {
  switch (a.type) {
    case "write": {
      assertRule(s.phase === "write", "phase", "A hora de escrever já passou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      const text = a.text.trim().replace(/\s+/g, " ");
      assertRule(text.length >= 1, "empty", "Escreva alguma coisa.");
      assertRule(text.length <= COMPLETE_MAX_LEN, "long", `Use até ${COMPLETE_MAX_LEN} letras.`);
      return { ...s, answers: { ...s.answers, [a.playerId]: text } };
    }
    case "open-vote": {
      assertRule(s.phase === "write", "phase", "A votação já abriu.");
      const entries = Object.entries(s.answers);
      assertRule(entries.length >= 2, "few", "Precisa de pelo menos duas respostas para votar.");
      const ballot = shuffle(rng, entries).map(([author, text], i) => ({ id: `r${s.round}-${i}`, text, author }));
      return { ...s, phase: "vote", ballot };
    }
    case "vote": {
      assertRule(s.phase === "vote", "phase", "A votação está fechada.");
      const b = s.ballot.find((x) => x.id === a.ballotId);
      assertRule(b, "target", "Resposta desconhecida.");
      assertRule(b.author !== a.playerId, "self", "Não vale votar na sua própria resposta.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      return { ...s, votes: { ...s.votes, [a.playerId]: a.ballotId } };
    }
    case "reveal": {
      assertRule(s.phase === "vote", "phase", "Não é hora de revelar.");
      const gained: Record<string, number> = {};
      Object.values(s.votes).forEach((bid) => {
        const author = s.ballot.find((b) => b.id === bid)?.author;
        if (author) gained[author] = (gained[author] ?? 0) + 1;
      });
      const scores = { ...s.scores };
      Object.entries(gained).forEach(([id, v]) => (scores[id] = (scores[id] ?? 0) + v));
      return { ...s, phase: "reveal", gained, scores };
    }
    case "swap": {
      assertRule(s.phase === "write" && Object.keys(s.answers).length === 0, "phase", "Só dá para trocar antes da primeira resposta.");
      const d = drawFresh(rng, pool, s.used, s.prompt.id);
      return { ...s, prompt: d.item, used: d.used };
    }
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng);
  }
}

/** Quem pode votar: quem tem alguma resposta que não é a própria. */
export const completeVoters = (s: Pick<CompleteState, "players" | "ballot">) => s.players.filter((p) => s.ballot.some((b) => b.author !== p.id)).map((p) => p.id);

export function viewCompleteFor(s: CompleteState, viewerId: string) {
  const open = s.phase === "reveal" || s.phase === "end";
  return {
    game: "complete" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    prompt: s.prompt,
    answered: Object.keys(s.answers),
    myAnswer: s.answers[viewerId] ?? null,
    // Na votação, sem autor (só a própria resposta fica marcada para não votar nela).
    ballot: s.ballot.map((b) => ({ id: b.id, text: b.text, mine: b.author === viewerId, author: open ? b.author : null })),
    voted: Object.keys(s.votes),
    myVote: s.votes[viewerId] ?? null,
    votes: open ? s.votes : {},
    gained: open ? s.gained : {},
    scores: s.scores,
  };
}
export type CompleteView = ReturnType<typeof viewCompleteFor>;
