import { assertRule, drawFresh, shuffle, type Player, type Rng, zeroScores } from "./core";
import { normalizeAnswer } from "./stop";

/**
 * Dicionário maluco: sai uma palavra difícil que existe de verdade ("Nefelibata"). Cada um
 * inventa um significado que pareça real, e as definições aparecem misturadas com a verdadeira.
 * Achou a verdadeira: 2 pontos. Cada pessoa que caiu na sua invenção: 1 ponto para você.
 */
export interface DicionarioConfig {
  rounds: number;
}
export const DEFAULT_DICIONARIO_CONFIG: DicionarioConfig = { rounds: 6 };
export const DICIONARIO_MIN = 3;
export const DICIONARIO_MAX_LEN = 120;

export interface DictWord {
  id: string;
  word: string;
  meaning: string;
}

export interface DictOption {
  id: string;
  text: string;
  /** null = a definição verdadeira. */
  author: string | null;
}

export interface DicionarioState {
  game: "dicionario";
  config: DicionarioConfig;
  players: Player[];
  round: number;
  phase: "write" | "vote" | "reveal" | "end";
  word: DictWord;
  answers: Record<string, string>;
  options: DictOption[];
  votes: Record<string, string>;
  gained: Record<string, number>;
  /** Quem acertou a verdadeira em cada rodada (para o fim). */
  scores: Record<string, number>;
  used: string[];
}

export type DicionarioAction =
  | { type: "write"; playerId: string; text: string }
  | { type: "open-vote" }
  | { type: "vote"; playerId: string; optionId: string }
  | { type: "reveal" }
  | { type: "swap" }
  | { type: "next" };

function begin(s: DicionarioState, pool: readonly DictWord[], rng: Rng): DicionarioState {
  const d = drawFresh(rng, pool, s.used, s.word?.id);
  return { ...s, round: s.round + 1, phase: "write", word: d.item, used: d.used, answers: {}, options: [], votes: {}, gained: {} };
}

export function createDicionario(config: DicionarioConfig, players: Player[], pool: readonly DictWord[], rng: Rng): DicionarioState {
  assertRule(players.length >= DICIONARIO_MIN, "players", `Precisa de pelo menos ${DICIONARIO_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma palavra disponível.");
  const s: DicionarioState = {
    game: "dicionario",
    config,
    players,
    round: 0,
    phase: "write",
    word: undefined as unknown as DictWord,
    answers: {},
    options: [],
    votes: {},
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return begin(s, pool, rng);
}

/** Quem pode votar: quem tem pelo menos uma opção que não é a própria. Todo mundo, na prática. */
export const dicionarioVoters = (s: Pick<DicionarioState, "players">) => s.players.map((p) => p.id);

export function reduceDicionario(s: DicionarioState, a: DicionarioAction, pool: readonly DictWord[], rng: Rng): DicionarioState {
  switch (a.type) {
    case "write": {
      assertRule(s.phase === "write", "phase", "A hora de inventar já passou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      const text = a.text.trim().replace(/\s+/g, " ");
      assertRule(text.length >= 2, "empty", "Escreva um significado.");
      assertRule(text.length <= DICIONARIO_MAX_LEN, "long", `Use até ${DICIONARIO_MAX_LEN} letras.`);
      return { ...s, answers: { ...s.answers, [a.playerId]: text } };
    }
    case "open-vote": {
      assertRule(s.phase === "write", "phase", "A votação já abriu.");
      const real = normalizeAnswer(s.word.meaning);
      // Quem escreveu exatamente a verdadeira (sabia a palavra) não entra repetido na lista.
      const fakes = Object.entries(s.answers).filter(([, t]) => normalizeAnswer(t) !== real);
      assertRule(fakes.length >= 1, "few", "Precisa de pelo menos uma definição inventada.");
      const options = shuffle(rng, [...fakes.map(([author, text]) => ({ author, text })), { author: null, text: s.word.meaning }]).map((o, i) => ({ id: `d${s.round}-${i}`, ...o }));
      return { ...s, phase: "vote", options };
    }
    case "vote": {
      assertRule(s.phase === "vote", "phase", "A votação está fechada.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      const o = s.options.find((x) => x.id === a.optionId);
      assertRule(o, "target", "Opção desconhecida.");
      assertRule(o.author !== a.playerId, "self", "Não vale votar na sua própria invenção.");
      return { ...s, votes: { ...s.votes, [a.playerId]: a.optionId } };
    }
    case "reveal": {
      assertRule(s.phase === "vote", "phase", "Não é hora de revelar.");
      const gained: Record<string, number> = {};
      const add = (id: string, n: number) => (gained[id] = (gained[id] ?? 0) + n);
      Object.entries(s.votes).forEach(([voter, oid]) => {
        const o = s.options.find((x) => x.id === oid);
        if (!o) return;
        if (o.author === null) add(voter, 2);
        else add(o.author, 1);
      });
      const scores = { ...s.scores };
      Object.entries(gained).forEach(([id, v]) => (scores[id] = (scores[id] ?? 0) + v));
      return { ...s, phase: "reveal", gained, scores };
    }
    case "swap": {
      assertRule(s.phase === "write" && Object.keys(s.answers).length === 0, "phase", "Só dá para trocar antes da primeira invenção.");
      const d = drawFresh(rng, pool, s.used, s.word.id);
      return { ...s, word: d.item, used: d.used };
    }
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng);
  }
}

export function viewDicionarioFor(s: DicionarioState, viewerId: string) {
  const open = s.phase === "reveal" || s.phase === "end";
  return {
    game: "dicionario" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    word: { id: s.word.id, word: s.word.word, meaning: open ? s.word.meaning : null },
    answered: Object.keys(s.answers),
    myAnswer: s.answers[viewerId] ?? null,
    options: s.options.map((o) => ({ id: o.id, text: o.text, mine: o.author === viewerId, real: open ? o.author === null : null, author: open ? o.author : null })),
    voted: Object.keys(s.votes),
    myVote: s.votes[viewerId] ?? null,
    votes: open ? s.votes : {},
    gained: open ? s.gained : {},
    scores: s.scores,
  };
}
export type DicionarioView = ReturnType<typeof viewDicionarioFor>;
