import { assertRule, drawFresh, type Player, type Rng, zeroScores } from "./core";

/**
 * Emoji Charada: aparece um filme, música, ditado ou desenho contado só com emojis, e todo
 * mundo digita o palpite no celular. Primeiro a acertar ganha 3 pontos, o segundo 2, e os
 * outros que acertarem antes do tempo acabar ganham 1. Erros de digitação pequenos valem.
 */
export interface EmojiConfig {
  rounds: number;
  seconds: number;
}
export const DEFAULT_EMOJI_CONFIG: EmojiConfig = { rounds: 8, seconds: 45 };
export const EMOJI_MIN = 2;
export const EMOJI_SECONDS = [30, 45, 60, 90];

export interface EmojiPuzzle {
  id: string;
  /** Categoria mostrada na tela ("Filme", "Ditado"...). */
  theme: string;
  emojis: string;
  answer: string;
  /** Outros jeitos de escrever que também valem. Num ditado, um pedaço já basta. */
  alts?: string[];
}

export interface EmojiState {
  game: "emoji";
  config: EmojiConfig;
  players: Player[];
  round: number;
  phase: "guess" | "reveal" | "end";
  puzzle: EmojiPuzzle;
  deadline: number;
  /** Quem acertou, na ordem. */
  solved: string[];
  attempts: Record<string, number>;
  gained: Record<string, number>;
  scores: Record<string, number>;
  used: string[];
}

export type EmojiAction =
  | { type: "guess"; playerId: string; text: string; now: number }
  | { type: "reveal" }
  | { type: "swap"; now: number }
  | { type: "next"; now: number };

export const emojiPoints = (place: number) => (place === 1 ? 3 : place === 2 ? 2 : 1);

const norm = (x: string) => {
  const plain = x
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ");
  const short = plain.replace(/\b(o|a|os|as|um|uma|de|do|da|dos|das|e|para|pra|pro)\b/g, " ").replace(/\s+/g, "");
  // Sem os "de", "o", "e"... (mas "E.T." não pode virar só "t").
  return short.length >= 2 ? short : plain.replace(/\s+/g, "");
};

/** Distância de edição (quantas letras trocar, tirar ou pôr). */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length]!;
}

/** O palpite bate com a resposta? Aceita errinhos de digitação e, nos pedaços longos, contém. */
export function emojiMatches(guess: string, p: Pick<EmojiPuzzle, "answer" | "alts">): boolean {
  const g = norm(guess);
  if (g.length < 2) return false;
  return [p.answer, ...(p.alts ?? [])].some((ans) => {
    const a = norm(ans);
    if (!a) return false;
    if (g === a) return true;
    const tolerance = a.length >= 12 ? 2 : a.length >= 5 ? 1 : 0;
    if (distance(g, a) <= tolerance) return true;
    // Ditados: quem acertar um pedaço grande e característico já leva.
    return a.length >= 10 && g.includes(a);
  });
}

function begin(s: EmojiState, pool: readonly EmojiPuzzle[], rng: Rng, now: number): EmojiState {
  const d = drawFresh(rng, pool, s.used, s.puzzle?.id);
  return { ...s, round: s.round + 1, phase: "guess", puzzle: d.item, used: d.used, deadline: now + s.config.seconds * 1000, solved: [], attempts: {}, gained: {} };
}

export function createEmoji(config: EmojiConfig, players: Player[], pool: readonly EmojiPuzzle[], rng: Rng, now: number): EmojiState {
  assertRule(players.length >= EMOJI_MIN, "players", `Precisa de pelo menos ${EMOJI_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma charada disponível.");
  const s: EmojiState = {
    game: "emoji",
    config,
    players,
    round: 0,
    phase: "guess",
    puzzle: undefined as unknown as EmojiPuzzle,
    deadline: 0,
    solved: [],
    attempts: {},
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return begin(s, pool, rng, now);
}

export function reduceEmoji(s: EmojiState, a: EmojiAction, pool: readonly EmojiPuzzle[], rng: Rng): EmojiState {
  switch (a.type) {
    case "guess": {
      assertRule(s.phase === "guess" && a.now <= s.deadline + 1000, "phase", "O tempo acabou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      assertRule(!s.solved.includes(a.playerId), "done", "Você já acertou esta.");
      const text = a.text.trim().slice(0, 80);
      assertRule(text.length > 0, "empty", "Escreva um palpite.");
      const attempts = { ...s.attempts, [a.playerId]: (s.attempts[a.playerId] ?? 0) + 1 };
      if (!emojiMatches(text, s.puzzle)) return { ...s, attempts };
      const solved = [...s.solved, a.playerId];
      const pts = emojiPoints(solved.length);
      const next = { ...s, attempts, solved, gained: { ...s.gained, [a.playerId]: pts }, scores: { ...s.scores, [a.playerId]: (s.scores[a.playerId] ?? 0) + pts } };
      return solved.length === s.players.length ? { ...next, phase: "reveal" } : next;
    }
    case "reveal":
      assertRule(s.phase === "guess", "phase", "Já revelou.");
      return { ...s, phase: "reveal" };
    case "swap":
      assertRule(s.phase === "guess" && s.solved.length === 0, "phase", "Só dá para trocar antes de alguém acertar.");
      return { ...begin({ ...s, round: s.round - 1 }, pool, rng, a.now) };
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng, a.now);
  }
}

export function viewEmojiFor(s: EmojiState, viewerId: string) {
  const open = s.phase !== "guess";
  return {
    game: "emoji" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    puzzle: { id: s.puzzle.id, theme: s.puzzle.theme, emojis: s.puzzle.emojis, answer: open ? s.puzzle.answer : null },
    solved: s.solved,
    myAttempts: s.attempts[viewerId] ?? 0,
    gained: s.gained,
    scores: s.scores,
  };
}
export type EmojiView = ReturnType<typeof viewEmojiFor>;
