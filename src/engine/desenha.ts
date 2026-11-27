import { assertRule, shuffle, type Player, type Rng, zeroScores } from "./core";
import { appendStrokes, undoStroke, type Stroke } from "./draw";
import { sameWord } from "./infiltrado";
import type { PromptItem } from "./provavel";

/**
 * Desenha Aí: na sua vez, você escolhe uma de três palavras e desenha no celular. O desenho
 * aparece ao vivo no celular de todo mundo, e a turma digita os chutes. Quem acerta antes
 * leva mais pontos; quem desenha ganha um ponto por pessoa que acertou.
 */
export interface DesenhaConfig {
  /** Quantas vezes cada um desenha. */
  rounds: number;
  /** Tempo por desenho em segundos; 0 = sem tempo. */
  seconds: number;
}
export const DEFAULT_DESENHA_CONFIG: DesenhaConfig = { rounds: 1, seconds: 80 };
export const DESENHA_SECONDS = [0, 60, 80, 120];
export const DESENHA_MIN = 2;

export interface FeedItem {
  n: number;
  by: string;
  /** Vazio quando acertou: o chute certo não aparece para quem ainda está tentando. */
  text: string;
  ok: boolean;
}

export interface DesenhaState {
  game: "desenha";
  config: DesenhaConfig;
  players: Player[];
  order: string[];
  /** Vez atual, contando todas as voltas (0-based). */
  turn: number;
  phase: "choose" | "draw" | "reveal" | "end";
  drawerId: string;
  options: string[];
  word: string | null;
  strokes: Stroke[];
  feed: FeedItem[];
  solved: string[];
  gained: Record<string, number>;
  scores: Record<string, number>;
  deadline: number | null;
  used: string[];
}

export type DesenhaAction =
  | { type: "choose"; playerId: string; index: number; now: number }
  | { type: "draw"; playerId: string; strokes: Stroke[] }
  | { type: "undo"; playerId: string }
  | { type: "clear"; playerId: string }
  | { type: "guess"; playerId: string; text: string }
  | { type: "end-turn" }
  | { type: "next" };

/** Pontos de quem acerta: 5 para o primeiro, depois 4, 3 e 2 para o resto. */
export const guessPoints = (place: number) => Math.max(2, 6 - place);

function deal(s: DesenhaState, pool: readonly PromptItem[], rng: Rng, turn: number): DesenhaState {
  if (turn >= s.order.length * s.config.rounds) return { ...s, phase: "end", deadline: null };
  // Três palavras diferentes, de preferência ainda não usadas nesta partida.
  const fresh = pool.filter((w) => !s.used.includes(w.id));
  const deck = shuffle(rng, fresh.length >= 3 ? fresh : pool).slice(0, 3);
  return {
    ...s,
    turn,
    phase: "choose",
    drawerId: s.order[turn % s.order.length] as string,
    options: deck.map((w) => w.text),
    used: [...s.used, ...deck.map((w) => w.id)],
    word: null,
    strokes: [],
    feed: [],
    solved: [],
    gained: {},
    deadline: null,
  };
}

export function createDesenha(config: DesenhaConfig, players: Player[], pool: readonly PromptItem[], rng: Rng): DesenhaState {
  assertRule(players.length >= DESENHA_MIN, "players", `Precisa de pelo menos ${DESENHA_MIN} pessoas.`);
  assertRule(pool.length >= 3, "no-content", "Faltam palavras para os temas escolhidos.");
  const s: DesenhaState = {
    game: "desenha",
    config,
    players,
    order: shuffle(rng, players.map((p) => p.id)),
    turn: 0,
    phase: "choose",
    drawerId: "",
    options: [],
    word: null,
    strokes: [],
    feed: [],
    solved: [],
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    deadline: null,
    used: [],
  };
  return deal(s, pool, rng, 0);
}

const drawerOnly = (s: DesenhaState, id: string) => assertRule(id === s.drawerId, "forbidden", "Só quem está desenhando pode fazer isso.");

function reveal(s: DesenhaState): DesenhaState {
  const gained = { ...s.gained };
  if (s.solved.length > 0) gained[s.drawerId] = s.solved.length;
  const scores = { ...s.scores };
  if (s.solved.length > 0) scores[s.drawerId] = (scores[s.drawerId] ?? 0) + s.solved.length;
  return { ...s, phase: "reveal", gained, scores, deadline: null };
}

export function reduceDesenha(s: DesenhaState, a: DesenhaAction, pool: readonly PromptItem[], rng: Rng): DesenhaState {
  switch (a.type) {
    case "choose": {
      assertRule(s.phase === "choose", "phase", "A palavra já foi escolhida.");
      drawerOnly(s, a.playerId);
      const word = s.options[a.index];
      assertRule(word, "target", "Escolha uma das palavras.");
      return { ...s, phase: "draw", word, deadline: s.config.seconds > 0 ? a.now + s.config.seconds * 1000 : null };
    }
    case "draw":
      assertRule(s.phase === "draw", "phase", "Não é hora de desenhar.");
      drawerOnly(s, a.playerId);
      return { ...s, strokes: appendStrokes(s.strokes, a.strokes) };
    case "undo":
      assertRule(s.phase === "draw", "phase", "Não é hora de desenhar.");
      drawerOnly(s, a.playerId);
      return { ...s, strokes: undoStroke(s.strokes) };
    case "clear":
      assertRule(s.phase === "draw", "phase", "Não é hora de desenhar.");
      drawerOnly(s, a.playerId);
      return { ...s, strokes: [] };
    case "guess": {
      assertRule(s.phase === "draw" && s.word, "phase", "Não é hora de chutar.");
      assertRule(a.playerId !== s.drawerId, "forbidden", "Quem desenha não chuta.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      assertRule(!s.solved.includes(a.playerId), "done", "Você já acertou essa.");
      const text = a.text.trim().replace(/\s+/g, " ").slice(0, 40);
      assertRule(text.length > 0, "empty", "Escreva um chute.");
      const n = (s.feed[s.feed.length - 1]?.n ?? 0) + 1;
      if (!sameWord(text, s.word)) return { ...s, feed: [...s.feed, { n, by: a.playerId, text, ok: false }].slice(-40) };
      const pts = guessPoints(s.solved.length + 1);
      return {
        ...s,
        solved: [...s.solved, a.playerId],
        gained: { ...s.gained, [a.playerId]: pts },
        scores: { ...s.scores, [a.playerId]: (s.scores[a.playerId] ?? 0) + pts },
        feed: [...s.feed, { n, by: a.playerId, text: "", ok: true }].slice(-40),
      };
    }
    case "end-turn":
      assertRule(s.phase === "draw" || s.phase === "choose", "phase", "A vez já acabou.");
      return s.phase === "choose" ? deal(s, pool, rng, s.turn + 1) : reveal(s);
    case "next":
      assertRule(s.phase === "reveal", "phase", "Termine a vez antes de seguir.");
      return deal(s, pool, rng, s.turn + 1);
  }
}

/** Todo mundo que está na sala (menos quem desenha) já acertou? */
export const everyoneSolved = (s: DesenhaState, absent: Set<string>) => s.players.every((p) => p.id === s.drawerId || absent.has(p.id) || s.solved.includes(p.id));
export const desenhaReveal = reveal;

/** O que ainda falta adivinhar: letras viram tracinhos, espaços e hífens ficam. */
export const maskWord = (w: string) => w.replace(/[^\s-]/g, "_");

export function viewDesenhaFor(s: DesenhaState, viewerId: string) {
  const knows = s.phase === "reveal" || s.phase === "end" || viewerId === s.drawerId || s.solved.includes(viewerId);
  return {
    game: "desenha" as const,
    phase: s.phase,
    config: s.config,
    players: s.players,
    order: s.order,
    turn: s.turn,
    totalTurns: s.order.length * s.config.rounds,
    drawerId: s.drawerId,
    options: s.phase === "choose" && viewerId === s.drawerId ? s.options : [],
    word: knows ? s.word : null,
    mask: s.word ? maskWord(s.word) : null,
    strokes: s.strokes,
    feed: s.feed,
    solved: s.solved,
    gained: s.phase === "reveal" || s.phase === "end" ? s.gained : {},
    scores: s.scores,
    deadline: s.deadline,
  };
}
export type DesenhaView = ReturnType<typeof viewDesenhaFor>;
