import { assertRule, drawFresh, shuffle, type Player, type Rng, zeroScores } from "./core";
import type { PromptItem } from "./provavel";

/**
 * Quem disse isso?: aparece uma pergunta sobre a vida de cada um ("seu maior mico"), todo mundo
 * responde em segredo, e as respostas aparecem sem nome. Cada um chuta quem escreveu cada uma.
 * Chute certo vale 1 ponto; quem escreveu ganha 1 ponto por pessoa que errou a sua.
 */
export interface QuemDisseConfig {
  rounds: number;
}
export const DEFAULT_QUEM_DISSE_CONFIG: QuemDisseConfig = { rounds: 5 };
export const QUEM_DISSE_MIN = 3;
export const QUEM_DISSE_MAX_LEN = 100;

export interface QuemDisseBallot {
  id: string;
  text: string;
  author: string;
}

export interface QuemDisseState {
  game: "quem-disse";
  config: QuemDisseConfig;
  players: Player[];
  round: number;
  phase: "write" | "guess" | "reveal" | "end";
  prompt: PromptItem;
  answers: Record<string, string>;
  ballot: QuemDisseBallot[];
  /** quem chutou -> (resposta -> em quem chutou). */
  guesses: Record<string, Record<string, string>>;
  gained: Record<string, number>;
  scores: Record<string, number>;
  used: string[];
}

export type QuemDisseAction =
  | { type: "write"; playerId: string; text: string }
  | { type: "open-guess" }
  | { type: "guess"; playerId: string; ballotId: string; targetId: string }
  | { type: "reveal" }
  | { type: "swap" }
  | { type: "next" };

function begin(s: QuemDisseState, pool: readonly PromptItem[], rng: Rng): QuemDisseState {
  const d = drawFresh(rng, pool, s.used, s.prompt?.id);
  return { ...s, round: s.round + 1, phase: "write", prompt: d.item, used: d.used, answers: {}, ballot: [], guesses: {}, gained: {} };
}

export function createQuemDisse(config: QuemDisseConfig, players: Player[], pool: readonly PromptItem[], rng: Rng): QuemDisseState {
  assertRule(players.length >= QUEM_DISSE_MIN, "players", `Precisa de pelo menos ${QUEM_DISSE_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma pergunta para os temas escolhidos.");
  const s: QuemDisseState = {
    game: "quem-disse",
    config,
    players,
    round: 0,
    phase: "write",
    prompt: undefined as unknown as PromptItem,
    answers: {},
    ballot: [],
    guesses: {},
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return begin(s, pool, rng);
}

/** Respostas que esta pessoa precisa chutar (todas menos a própria). */
export const toGuess = (s: Pick<QuemDisseState, "ballot">, playerId: string) => s.ballot.filter((b) => b.author !== playerId);
/** Já chutou todas? */
export const guessedAll = (s: Pick<QuemDisseState, "ballot" | "guesses">, playerId: string) => toGuess(s, playerId).every((b) => s.guesses[playerId]?.[b.id]);

export function reduceQuemDisse(s: QuemDisseState, a: QuemDisseAction, pool: readonly PromptItem[], rng: Rng): QuemDisseState {
  switch (a.type) {
    case "write": {
      assertRule(s.phase === "write", "phase", "A hora de escrever já passou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      const text = a.text.trim().replace(/\s+/g, " ");
      assertRule(text.length >= 1, "empty", "Escreva alguma coisa.");
      assertRule(text.length <= QUEM_DISSE_MAX_LEN, "long", `Use até ${QUEM_DISSE_MAX_LEN} letras.`);
      return { ...s, answers: { ...s.answers, [a.playerId]: text } };
    }
    case "open-guess": {
      assertRule(s.phase === "write", "phase", "Os chutes já começaram.");
      const entries = Object.entries(s.answers);
      assertRule(entries.length >= 2, "few", "Precisa de pelo menos duas respostas.");
      const ballot = shuffle(rng, entries).map(([author, text], i) => ({ id: `q${s.round}-${i}`, text, author }));
      return { ...s, phase: "guess", ballot };
    }
    case "guess": {
      assertRule(s.phase === "guess", "phase", "Não é hora de chutar.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      const b = s.ballot.find((x) => x.id === a.ballotId);
      assertRule(b, "target", "Resposta desconhecida.");
      assertRule(b.author !== a.playerId, "self", "Essa é a sua resposta.");
      assertRule(a.targetId !== a.playerId, "self", "Você sabe que não foi você.");
      assertRule(s.ballot.some((x) => x.author === a.targetId), "target", "Essa pessoa não respondeu nesta rodada.");
      return { ...s, guesses: { ...s.guesses, [a.playerId]: { ...s.guesses[a.playerId], [a.ballotId]: a.targetId } } };
    }
    case "reveal": {
      assertRule(s.phase === "guess", "phase", "Não é hora de revelar.");
      const gained: Record<string, number> = {};
      const add = (id: string, n = 1) => (gained[id] = (gained[id] ?? 0) + n);
      Object.entries(s.guesses).forEach(([guesser, map]) =>
        Object.entries(map).forEach(([bid, target]) => {
          const b = s.ballot.find((x) => x.id === bid);
          if (!b) return;
          if (b.author === target) add(guesser);
          else add(b.author);
        }),
      );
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

export function viewQuemDisseFor(s: QuemDisseState, viewerId: string) {
  const open = s.phase === "reveal" || s.phase === "end";
  return {
    game: "quem-disse" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    prompt: s.prompt,
    answered: Object.keys(s.answers),
    myAnswer: s.answers[viewerId] ?? null,
    ballot: s.ballot.map((b) => ({ id: b.id, text: b.text, mine: b.author === viewerId, author: open ? b.author : null })),
    /** Quem respondeu nesta rodada (as opções de chute), na ordem da sala para não entregar ninguém. */
    authors: s.players.filter((p) => s.ballot.some((b) => b.author === p.id)).map((p) => p.id),
    myGuesses: s.guesses[viewerId] ?? {},
    done: s.players.filter((p) => s.ballot.length > 0 && guessedAll(s, p.id)).map((p) => p.id),
    guesses: open ? s.guesses : {},
    gained: open ? s.gained : {},
    scores: s.scores,
  };
}
export type QuemDisseView = ReturnType<typeof viewQuemDisseFor>;
