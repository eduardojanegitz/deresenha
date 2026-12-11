import { assertRule, carryUsed, drawFresh, shuffle, zeroScores, type Player, type Rng } from "./core";
import { contentTokens, guessKey, judgeGuess, splitAnswer, type AnswerWord } from "./respostas-match";

/**
 * Respostas Sem Perguntas: a turma vê uma frase-resposta toda tarjada e descobre, palavra por
 * palavra, qual era a PERGUNTA. Quanto menos palavras à mostra na hora do acerto, mais pontos.
 *
 * Três modos sobre o mesmo núcleo de regras:
 * - Clássico: na sua vez você revela uma palavra e tem um chute (ou passa). Errou, a vez segue.
 * - Caos: as palavras continuam sendo reveladas por vez, mas qualquer um chuta a qualquer hora
 *   (com intervalo entre chutes e limite por rodada, para ninguém metralhar palpites).
 * - Relâmpago: o servidor revela sozinho a cada poucos segundos e todo mundo chuta junto.
 *   Acertar logo depois de uma revelação dá bônus de rapidez.
 * No Caos e no Relâmpago, depois do primeiro acerto ainda há alguns segundos para os outros
 * (com menos pontos). Quem chega primeiro é decidido pela ordem em que o servidor recebe.
 *
 * Ciclo de vida (fases): intro (ROUND_STARTING) → pick (WORD_SELECTION) → guess (GUESSING)
 * → [próxima vez] … → final (todas à mostra, último chute de cada um) → reveal (ROUND_REVEAL e
 * ROUND_RESULTS juntos, com contagem para a próxima) → … → end (GAME_RESULTS).
 * No Relâmpago, "flash" substitui pick/guess. "rush" é a janela depois do primeiro acerto.
 * "paused" segura a partida quando só sobra uma pessoa conectada. A validação do palpite e o
 * fim da vez acontecem dentro da mesma ação (GUESS_VALIDATING e TURN_ENDING não ficam parados).
 *
 * Toda fase tem prazo dado pelo servidor: ninguém consegue travar a partida. A carta (pergunta e
 * resposta) nunca sai do servidor antes da revelação; cada celular recebe só as palavras abertas.
 */

export type RspMode = "classico" | "caos" | "relampago";
export type RspLevel = "misto" | "facil" | "medio" | "dificil";
export type RspDifficulty = "facil" | "medio" | "dificil";

export interface RspConfig {
  rounds: number;
  /** Tempo de cada etapa da vez (escolher a palavra, depois chutar). No Relâmpago, define o ritmo. */
  seconds: number;
  mode: RspMode;
  level: RspLevel;
  /** Clássico: quem está esperando também pode mandar UM chute por vez. */
  offTurn: boolean;
}

export const DEFAULT_RSP_CONFIG: RspConfig = { rounds: 6, seconds: 30, mode: "classico", level: "misto", offTurn: false };
export const RSP_MIN = 2;
export const RSP_SECONDS = [15, 20, 30, 45];
export const RSP_MODES: RspMode[] = ["classico", "caos", "relampago"];
export const RSP_LEVELS: RspLevel[] = ["misto", "facil", "medio", "dificil"];

export const RSP_TIMING = {
  introMs: 3_500,
  revealMs: 12_000,
  finalMs: 20_000,
  rushMs: 6_000,
  pauseMs: 60_000,
  caosGuessMs: 10_000,
  /** Vez de quem está sem sinal: anda rápido. */
  offlineTurnMs: 6_000,
  /** Quem deixou o tempo estourar duas vezes seguidas ganha uma vez mais curta. */
  idleTurnMs: 10_000,
};
export const RSP_LIMITS: Record<"caos" | "relampago", { cooldownMs: number; perRound: number }> = {
  caos: { cooldownMs: 4_000, perRound: 5 },
  relampago: { cooldownMs: 2_500, perRound: 6 },
};
/** No Relâmpago, uma palavra nova a cada 3 a 8 segundos, conforme o tempo escolhido. */
export const flashMs = (seconds: number) => Math.min(8, Math.max(3, Math.round(seconds / 5))) * 1000;

export interface RspCard {
  id: string;
  question: string;
  answer: string;
  /** Outros jeitos de perguntar a mesma coisa, que também valem. */
  alts: string[];
  /** Categoria (tema). */
  theme: string;
  /** Quão difícil é DEDUZIR a pergunta a partir da resposta. */
  difficulty: RspDifficulty;
  lang: "pt-BR";
  status: "published" | "draft" | "archived";
}

export type RspPhase = "intro" | "pick" | "guess" | "flash" | "final" | "rush" | "reveal" | "paused" | "end";

export interface RspGuess {
  n: number;
  by: string;
  text: string;
  at: number;
  ok: boolean;
  /** "answer": a pessoa escreveu a resposta em vez da pergunta. */
  why: "answer" | null;
  /** Palavras à mostra quando o chute chegou. */
  revealed: number;
}

export interface RspSolve {
  id: string;
  pts: number;
  base: number;
  streak: number;
  speed: number;
  revealed: number;
  ms: number;
  place: number;
}

export type RspEventKind = "reveal" | "auto-reveal" | "flash" | "miss" | "leak" | "hit" | "pass" | "timeout" | "final" | "nobody";
export interface RspEvent {
  n: number;
  kind: RspEventKind;
  by: string | null;
  word?: number;
}

export interface RspRoundLog {
  round: number;
  question: string;
  theme: string;
  total: number;
  solves: { id: string; pts: number; revealed: number }[];
}

export interface RspStats {
  guesses: number;
  vocab: string[];
  hits: number;
  bestFrac: number | null;
  best: { revealed: number; total: number } | null;
  fastestMs: number | null;
  bestRound: number;
}

export interface RspState {
  game: "respostas";
  config: RspConfig;
  players: Player[];
  phase: RspPhase;
  round: number;
  card: RspCard;
  words: AnswerWord[];
  revealed: number[];
  revealedBy: (string | null)[];
  /** Ordem sorteada no começo; cada rodada começa uma pessoa depois. */
  baseOrder: string[];
  order: string[];
  turnIdx: number;
  turnId: string | null;
  /** Número da vez: ações de uma vez que já passou são recusadas. */
  turn: number;
  deadline: number;
  phaseAt: number;
  playStartedAt: number;
  guesses: RspGuess[];
  /** Quem já chutou nesta vez (Clássico com chute fora da vez) ou na rodada final. */
  turnGuessers: string[];
  lastGuessAt: Record<string, number>;
  solves: RspSolve[];
  scores: Record<string, number>;
  streak: Record<string, number>;
  lastWinner: string | null;
  stats: Record<string, RspStats>;
  history: RspRoundLog[];
  events: RspEvent[];
  eventN: number;
  idle: Record<string, number>;
  paused: { from: RspPhase; msLeft: number } | null;
  ended: "normal" | "abandoned" | null;
  used: string[];
}

export interface RspEnv {
  now: number;
  absent: ReadonlySet<string>;
  /** Quem deu sinal nos últimos segundos. */
  online: ReadonlySet<string>;
}

export type RspAction =
  | { type: "pick"; playerId: string; index: number; turn: number }
  | { type: "guess"; playerId: string; text: string }
  | { type: "pass"; playerId: string; turn: number }
  | { type: "skip-idle"; turn: number }
  | { type: "time-up" }
  | { type: "auto" };

/* ---------- utilidades ---------- */

/** Pontos pela proporção de palavras à mostra na hora do acerto. */
export function basePoints(revealed: number, total: number): number {
  const frac = total > 0 ? revealed / total : 1;
  if (frac <= 0.2) return 1000;
  if (frac <= 0.4) return 800;
  if (frac <= 0.6) return 600;
  if (frac <= 0.8) return 400;
  return 200;
}

export const hiddenOf = (s: Pick<RspState, "words" | "revealed">) => s.words.map((_, i) => i).filter((i) => !s.revealed.includes(i));

const emptyStats = (): RspStats => ({ guesses: 0, vocab: [], hits: 0, bestFrac: null, best: null, fastestMs: null, bestRound: 0 });

function event(s: RspState, kind: RspEventKind, by: string | null, word?: number): RspState {
  const n = s.eventN + 1;
  return { ...s, eventN: n, events: [...s.events, { n, kind, by, ...(word !== undefined ? { word } : {}) }].slice(-14) };
}

/** Quem ainda está na partida (não saiu da sala). */
const present = (s: RspState, env: RspEnv) => s.players.filter((p) => !env.absent.has(p.id)).map((p) => p.id);
const solved = (s: RspState, id: string) => s.solves.some((x) => x.id === id);
/** Quem ainda pode chutar nesta rodada. */
const contenders = (s: RspState, env: RspEnv) => present(s, env).filter((id) => !solved(s, id));

/** Palavra para revelar sozinha: palavras curtas ("o", "de", "é") saem antes, com mais chance. */
function autoWord(s: RspState, rng: Rng): number {
  const hidden = hiddenOf(s);
  const weights = hidden.map((i) => 1 / Math.max(1, s.words[i]!.core.length));
  let r = rng() * weights.reduce((a, b) => a + b, 0);
  for (let k = 0; k < hidden.length; k++) {
    r -= weights[k]!;
    if (r <= 0) return hidden[k]!;
  }
  return hidden[hidden.length - 1]!;
}

function revealWord(s: RspState, index: number, by: string | null, kind: RspEventKind): RspState {
  return event({ ...s, revealed: [...s.revealed, index], revealedBy: [...s.revealedBy, by] }, kind, by, index);
}

function turnMs(s: RspState, id: string, env: RspEnv, base: number): number {
  if (!env.online.has(id)) return Math.min(base, RSP_TIMING.offlineTurnMs);
  if ((s.idle[id] ?? 0) >= 2) return Math.min(base, RSP_TIMING.idleTurnMs);
  return base;
}

/* ---------- rodadas e vezes ---------- */

function beginRound(s: RspState, pool: readonly RspCard[], rng: Rng, env: RspEnv): RspState {
  const d = drawFresh(rng, pool, s.used, s.card?.id);
  const round = s.round + 1;
  // A ordem gira a cada rodada: quem começou uma rodada é o último da próxima.
  const k = (round - 1) % s.baseOrder.length;
  const order = [...s.baseOrder.slice(k), ...s.baseOrder.slice(0, k)].filter((id) => !env.absent.has(id));
  return {
    ...s,
    round,
    phase: "intro",
    card: d.item,
    used: d.used,
    words: splitAnswer(d.item.answer),
    revealed: [],
    revealedBy: [],
    order,
    turnIdx: 0,
    turnId: order[0] ?? null,
    turn: s.turn + 1,
    deadline: env.now + RSP_TIMING.introMs,
    phaseAt: env.now,
    playStartedAt: env.now + RSP_TIMING.introMs,
    guesses: [],
    turnGuessers: [],
    lastGuessAt: {},
    solves: [],
    events: [],
  };
}

function beginTurn(s: RspState, from: number, env: RspEnv): RspState {
  if (hiddenOf(s).length === 0) return enterFinal(s, env);
  const n = s.order.length;
  for (let step = 0; step < n; step++) {
    const idx = (from + step) % n;
    const id = s.order[idx]!;
    if (env.absent.has(id)) continue;
    return { ...s, phase: "pick", turnIdx: idx, turnId: id, turn: s.turn + 1, turnGuessers: [], phaseAt: env.now, deadline: env.now + turnMs(s, id, env, s.config.seconds * 1000) };
  }
  return finishRound(s, env);
}

const nextTurn = (s: RspState, env: RspEnv) => beginTurn(s, s.turnIdx + 1, env);

function startPlay(s: RspState, env: RspEnv): RspState {
  const base = { ...s, playStartedAt: env.now };
  if (s.config.mode === "relampago") return { ...base, phase: "flash", turnId: null, turn: s.turn + 1, phaseAt: env.now, deadline: env.now + flashMs(s.config.seconds) };
  return beginTurn(base, 0, env);
}

function enterFinal(s: RspState, env: RspEnv): RspState {
  const next = event({ ...s, phase: "final", turnId: null, turn: s.turn + 1, turnGuessers: [], phaseAt: env.now, deadline: env.now + RSP_TIMING.finalMs }, "final", null);
  return contenders(next, env).length === 0 ? finishRound(next, env) : next;
}

function finishRound(s: RspState, env: RspEnv): RspState {
  const winner = s.solves[0]?.id ?? null;
  const streak = { ...s.streak };
  for (const id of Object.keys(streak)) if (id !== winner) streak[id] = 0;
  if (winner) streak[winner] = (s.lastWinner === winner ? (s.streak[winner] ?? 0) : 0) + 1;
  const log: RspRoundLog = { round: s.round, question: s.card.question, theme: s.card.theme, total: s.words.length, solves: s.solves.map((x) => ({ id: x.id, pts: x.pts, revealed: x.revealed })) };
  const next = { ...s, phase: "reveal" as const, turnId: null, turn: s.turn + 1, phaseAt: env.now, deadline: env.now + RSP_TIMING.revealMs, streak, lastWinner: winner, history: [...s.history, log] };
  return winner ? next : event(next, "nobody", null);
}

function nextRound(s: RspState, pool: readonly RspCard[], rng: Rng, env: RspEnv): RspState {
  if (s.round >= s.config.rounds) return { ...s, phase: "end", ended: "normal", turnId: null, phaseAt: env.now, deadline: 0 };
  return beginRound(s, pool, rng, env);
}

/* ---------- criação ---------- */

/** Baralho da partida: temas e dificuldade escolhidos; se ficar pequeno demais, completa com o resto. */
export function rspDeck(all: readonly RspCard[], themes: readonly string[], level: RspLevel, rounds: number): RspCard[] {
  const live = all.filter((c) => c.status === "published");
  const inThemes = live.filter((c) => themes.includes(c.theme));
  const base = inThemes.length > 0 ? inThemes : live;
  if (level === "misto") return base;
  const exact = base.filter((c) => c.difficulty === level);
  return exact.length >= rounds ? exact : base;
}

export function createRsp(config: RspConfig, players: Player[], pool: readonly RspCard[], rng: Rng, env: RspEnv, seen: readonly string[] = []): RspState {
  assertRule(players.length >= RSP_MIN, "players", `Precisa de pelo menos ${RSP_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma pergunta disponível para essas categorias.");
  const ids = players.map((p) => p.id);
  const s: RspState = {
    game: "respostas",
    config,
    players,
    phase: "intro",
    round: 0,
    card: undefined as unknown as RspCard,
    words: [],
    revealed: [],
    revealedBy: [],
    baseOrder: shuffle(rng, ids),
    order: [],
    turnIdx: 0,
    turnId: null,
    turn: 0,
    deadline: 0,
    phaseAt: env.now,
    playStartedAt: env.now,
    guesses: [],
    turnGuessers: [],
    lastGuessAt: {},
    solves: [],
    scores: zeroScores(ids),
    streak: zeroScores(ids),
    lastWinner: null,
    stats: Object.fromEntries(ids.map((id) => [id, emptyStats()])),
    history: [],
    events: [],
    eventN: 0,
    idle: {},
    paused: null,
    ended: null,
    // Perguntas que a sala já viu em partidas recentes ficam para o fim do baralho.
    used: carryUsed(pool, seen, config.rounds),
  };
  return beginRound(s, pool, rng, env);
}

/* ---------- chutes ---------- */

function canGuess(s: RspState, id: string, now: number) {
  const mode = s.config.mode;
  if (s.phase === "final") {
    assertRule(!s.turnGuessers.includes(id), "done", "Você já deu seu último chute. Agora é torcer!");
    return;
  }
  if (mode === "classico") {
    assertRule(s.phase === "pick" || s.phase === "guess", "phase", "Agora não dá para chutar.");
    if (id === s.turnId) {
      assertRule(s.phase === "guess", "order", "Primeiro revele uma palavra.");
      return;
    }
    assertRule(s.config.offTurn, "turn", "Guarde o palpite no rascunho: ele sai na sua vez.");
    assertRule(!s.turnGuessers.includes(id), "done", "Você já chutou nesta vez. Espere a próxima palavra.");
    return;
  }
  assertRule(["pick", "guess", "flash", "rush"].includes(s.phase), "phase", "Agora não dá para chutar.");
  const lim = RSP_LIMITS[mode];
  const mine = s.guesses.filter((g) => g.by === id).length;
  assertRule(mine < lim.perRound, "limit", `Você já usou os ${lim.perRound} chutes desta rodada. Agora só na rodada final, quando tudo estiver à mostra.`);
  const last = s.lastGuessAt[id];
  if (last !== undefined) {
    const wait = Math.ceil((last + lim.cooldownMs - now) / 1000);
    assertRule(wait <= 0, "cooldown", `Calma, detetive: espere ${wait} s para chutar de novo.`);
  }
}

function scoreSolve(s: RspState, id: string, now: number): RspSolve {
  const revealed = s.revealed.length;
  const total = s.words.length;
  const place = s.solves.length + 1;
  const full = basePoints(revealed, total);
  const base = place === 1 ? full : Math.round((full * (place === 2 ? 0.5 : 0.3)) / 10) * 10;
  // Sequência: quem já tinha ganhado a rodada anterior (ou mais) ganha um extra, até 300.
  const streak = place === 1 && s.lastWinner === id ? Math.min(3, s.streak[id] ?? 0) * 100 : 0;
  let speed = 0;
  if (place === 1 && s.config.mode === "relampago" && s.phase === "flash") {
    const win = flashMs(s.config.seconds);
    speed = Math.round((150 * Math.max(0, Math.min(1, (s.deadline - now) / win))) / 10) * 10;
  }
  return { id, pts: base + streak + speed, base, streak, speed, revealed, ms: Math.max(0, now - s.playStartedAt), place };
}

function addStats(s: RspState, id: string, text: string, hit: RspSolve | null): Record<string, RspStats> {
  const st = s.stats[id] ?? emptyStats();
  const vocab = [...new Set([...st.vocab, ...contentTokens(text).filter((w) => !w.startsWith("@"))])].slice(0, 300);
  let next: RspStats = { ...st, guesses: st.guesses + 1, vocab };
  if (hit) {
    const frac = hit.revealed / Math.max(1, s.words.length);
    const better = next.bestFrac === null || frac < next.bestFrac;
    next = {
      ...next,
      hits: next.hits + 1,
      bestFrac: better ? frac : next.bestFrac,
      best: better ? { revealed: hit.revealed, total: s.words.length } : next.best,
      fastestMs: next.fastestMs === null ? hit.ms : Math.min(next.fastestMs, hit.ms),
      bestRound: Math.max(next.bestRound, hit.pts),
    };
  }
  return { ...s.stats, [id]: next };
}

function guess(s: RspState, id: string, raw: string, env: RspEnv): RspState {
  assertRule(s.players.some((p) => p.id === id), "forbidden", "Você não está nesta partida.");
  assertRule(!solved(s, id), "done", "Você já acertou esta! Agora é só assistir o sofrimento alheio.");
  const text = raw.trim().replace(/\s+/g, " ").slice(0, 140);
  assertRule(contentTokens(text).length > 0, "empty", "Escreva uma pergunta de verdade.");
  canGuess(s, id, env.now);
  const key = guessKey(text);
  assertRule(!s.guesses.some((g) => g.by === id && guessKey(g.text) === key), "dup", "Você já tentou essa. Bora variar!");
  const verdict = judgeGuess(s.card, text);
  const n = s.guesses.length + 1;
  const rec: RspGuess = { n, by: id, text, at: env.now, ok: verdict.ok, why: verdict.ok ? null : verdict.why === "answer" ? "answer" : null, revealed: s.revealed.length };
  const wasTurn = s.config.mode === "classico" && s.phase === "guess" && id === s.turnId;
  let next: RspState = { ...s, guesses: [...s.guesses, rec], lastGuessAt: { ...s.lastGuessAt, [id]: env.now }, idle: { ...s.idle, [id]: 0 } };
  if (s.phase === "final" || (s.config.mode === "classico" && id !== s.turnId)) next = { ...next, turnGuessers: [...next.turnGuessers, id] };

  if (verdict.ok) {
    const hit = scoreSolve(s, id, env.now);
    next = event({ ...next, solves: [...next.solves, hit], scores: { ...next.scores, [id]: (next.scores[id] ?? 0) + hit.pts }, stats: addStats(s, id, text, hit) }, "hit", id);
    // Clássico (e a rodada final): o primeiro acerto encerra a rodada.
    if (s.config.mode === "classico" || s.phase === "final") return finishRound(next, env);
    if (contenders(next, env).length === 0) return finishRound(next, env);
    if (next.solves.length === 1) return { ...next, phase: "rush", turnId: null, turn: next.turn + 1, phaseAt: env.now, deadline: env.now + RSP_TIMING.rushMs };
    return next;
  }
  next = event({ ...next, stats: addStats(s, id, text, null) }, verdict.why === "answer" ? "leak" : "miss", id);
  if (wasTurn) return nextTurn(next, env);
  return closeIfDone(next, env);
}

/** Rodada final e janela pós-acerto: se ninguém mais tem o que fazer, a rodada acaba já. */
function closeIfDone(s: RspState, env: RspEnv): RspState {
  if (s.phase === "final" && contenders(s, env).every((id) => s.turnGuessers.includes(id))) return finishRound(s, env);
  if (s.phase === "rush" && contenders(s, env).length === 0) return finishRound(s, env);
  return s;
}

/* ---------- prazos ---------- */

function timeUp(s: RspState, pool: readonly RspCard[], rng: Rng, env: RspEnv, byTimer = true): RspState {
  switch (s.phase) {
    case "intro":
      return startPlay(s, env);
    case "pick": {
      // Ninguém escolheu: o servidor revela uma palavra e a vez segue (sem chute).
      const id = s.turnId;
      let next = revealWord(s, autoWord(s, rng), null, "auto-reveal");
      if (id && byTimer) next = { ...next, idle: { ...next.idle, [id]: (next.idle[id] ?? 0) + 1 } };
      return nextTurn(next, env);
    }
    case "guess":
      return nextTurn(s.turnId ? event(s, "timeout", s.turnId) : s, env);
    case "flash": {
      const next = revealWord(s, autoWord(s, rng), null, "flash");
      if (hiddenOf(next).length === 0) return enterFinal(next, env);
      return { ...next, phaseAt: env.now, deadline: env.now + flashMs(s.config.seconds) };
    }
    case "final":
    case "rush":
      return finishRound(s, env);
    case "reveal":
      return nextRound(s, pool, rng, env);
    case "paused": {
      const online = present(s, env).filter((id) => env.online.has(id));
      if (online.length >= 2) return resume(s, env);
      // Ninguém voltou: a partida acaba com o placar que já existe.
      return { ...s, phase: "end", ended: "abandoned", paused: null, turnId: null, phaseAt: env.now, deadline: 0 };
    }
    case "end":
      return s;
  }
}

function resume(s: RspState, env: RspEnv): RspState {
  if (!s.paused) return s;
  return { ...s, phase: s.paused.from, paused: null, phaseAt: env.now, deadline: env.now + s.paused.msLeft };
}

/** Avanços automáticos: alguém saiu na própria vez, a turma sumiu, todo mundo já chutou. */
function auto(s: RspState, pool: readonly RspCard[], rng: Rng, env: RspEnv): RspState {
  if (s.phase === "end") return s;
  let next = s;
  // Quem saiu da sala no meio da vez perde a vez.
  for (let i = 0; i < next.order.length && (next.phase === "pick" || next.phase === "guess") && next.turnId && env.absent.has(next.turnId); i++) next = timeUp(next, pool, rng, env, false);
  const online = present(next, env).filter((id) => env.online.has(id));
  if (next.phase === "paused") return online.length >= 2 ? resume(next, env) : next;
  if (online.length < 2 && next.players.length >= 2) {
    // Só sobrou uma pessoa conectada: segura tudo e espera a turma voltar por um tempo.
    return { ...next, phase: "paused", paused: { from: next.phase, msLeft: Math.max(4_000, next.deadline - env.now) }, turnId: next.turnId, phaseAt: env.now, deadline: env.now + RSP_TIMING.pauseMs };
  }
  return closeIfDone(next, env);
}

/* ---------- redutor ---------- */

export function reduceRsp(s: RspState, a: RspAction, pool: readonly RspCard[], rng: Rng, env: RspEnv): RspState {
  switch (a.type) {
    case "pick": {
      assertRule(s.phase === "pick" || s.phase === "guess", "phase", "Agora não é hora de revelar palavra.");
      assertRule(a.turn === s.turn && s.phase === "pick", "stale", "Essa vez já passou.");
      assertRule(a.playerId === s.turnId, "turn", "Calma! Não é a sua vez de revelar.");
      assertRule(Number.isInteger(a.index) && a.index >= 0 && a.index < s.words.length, "word", "Essa palavra não existe.");
      assertRule(!s.revealed.includes(a.index), "revealed", "Essa palavra já está à mostra. Escolha outra.");
      const next = revealWord({ ...s, idle: { ...s.idle, [a.playerId]: 0 } }, a.index, a.playerId, "reveal");
      const window = s.config.mode === "caos" ? Math.min(RSP_TIMING.caosGuessMs, s.config.seconds * 1000) : s.config.seconds * 1000;
      return { ...next, phase: "guess", phaseAt: env.now, deadline: env.now + turnMs(next, a.playerId, env, window) };
    }
    case "guess":
      return guess(s, a.playerId, a.text, env);
    case "pass": {
      assertRule(a.turn === s.turn && s.phase === "guess", "stale", "Essa vez já passou.");
      assertRule(a.playerId === s.turnId, "turn", "Só quem está na vez pode passar.");
      return nextTurn(event(s, "pass", a.playerId), env);
    }
    case "skip-idle":
      // Qualquer um pode pedir; o servidor confere se quem está na vez sumiu mesmo.
      if (a.turn !== s.turn || (s.phase !== "pick" && s.phase !== "guess") || !s.turnId || env.online.has(s.turnId)) return s;
      return timeUp(s, pool, rng, env);
    case "time-up":
      return timeUp(s, pool, rng, env);
    case "auto":
      return auto(s, pool, rng, env);
  }
}

/* ---------- prêmios do fim ---------- */

export type RspAwardId = "mestre" | "detetive" | "vidente" | "persistente" | "roteirista" | "estrategista";
export interface RspAward {
  id: RspAwardId;
  who: string[];
  value: number;
  detail: string;
}

const fmtSec = (ms: number) => `${(ms / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} s`;

/** Títulos com critério objetivo (empate: todo mundo empatado leva). */
export function rspAwards(s: Pick<RspState, "players" | "scores" | "stats">): RspAward[] {
  const ids = s.players.map((p) => p.id);
  const st = (id: string) => s.stats[id] ?? emptyStats();
  const pick = (score: (id: string) => number | null, lowWins: boolean) => {
    const vals = ids.map((id) => [id, score(id)] as const).filter((x): x is readonly [string, number] => x[1] !== null);
    if (vals.length === 0) return null;
    const best = lowWins ? Math.min(...vals.map((v) => v[1])) : Math.max(...vals.map((v) => v[1]));
    return { who: vals.filter((v) => v[1] === best).map((v) => v[0]), value: best };
  };
  const out: RspAward[] = [];
  const top = pick((id) => ((s.scores[id] ?? 0) > 0 ? (s.scores[id] ?? 0) : null), false);
  if (top) out.push({ id: "mestre", ...top, detail: `${top.value.toLocaleString("pt-BR")} pontos no total` });
  const det = pick((id) => st(id).bestFrac, true);
  if (det) {
    const b = st(det.who[0]!).best!;
    out.push({ id: "detetive", ...det, detail: `acertou com só ${b.revealed} de ${b.total} palavras à mostra` });
  }
  const vid = pick((id) => st(id).fastestMs, true);
  if (vid) out.push({ id: "vidente", ...vid, detail: `matou a pergunta em ${fmtSec(vid.value)}` });
  const est = pick((id) => (st(id).bestRound > 0 ? st(id).bestRound : null), false);
  if (est) out.push({ id: "estrategista", ...est, detail: `${est.value.toLocaleString("pt-BR")} pontos numa rodada só` });
  const per = pick((id) => (st(id).guesses >= 2 ? st(id).guesses : null), false);
  if (per) out.push({ id: "persistente", ...per, detail: `${per.value} palpites enviados` });
  const rot = pick((id) => (st(id).vocab.length >= 4 ? st(id).vocab.length : null), false);
  if (rot) out.push({ id: "roteirista", ...rot, detail: `${rot.value} palavras diferentes nos palpites` });
  return out;
}

/* ---------- o que cada celular vê ---------- */

export function viewRspFor(s: RspState, viewer: string) {
  const open = s.phase === "reveal" || s.phase === "end";
  const words = s.words.map((w, i) => {
    const r = s.revealed.indexOf(i);
    const shown = r >= 0 || open;
    // A palavra escondida só manda o tamanho e a pontuação em volta. O texto nunca sai antes.
    return { len: [...w.core].length, pre: w.pre, post: w.post, text: shown ? w.core : null, order: r >= 0 ? r + 1 : null, by: r >= 0 ? s.revealedBy[r]! : null };
  });
  const counts: Record<string, number> = {};
  s.guesses.forEach((g) => (counts[g.by] = (counts[g.by] ?? 0) + 1));
  const lim = s.config.mode === "classico" ? null : RSP_LIMITS[s.config.mode];
  const mine = s.guesses.filter((g) => g.by === viewer);
  return {
    game: "respostas" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    theme: s.card.theme,
    difficulty: s.card.difficulty,
    words,
    revealedCount: s.revealed.length,
    total: s.words.length,
    order: s.order,
    turnId: s.turnId,
    turn: s.turn,
    phaseAt: s.phaseAt,
    deadline: s.deadline,
    paused: s.paused ? { from: s.paused.from } : null,
    ended: s.ended,
    /** Só os meus chutes (os dos outros ficam secretos até o fim da rodada). */
    myGuesses: mine.map((g) => ({ text: g.text, ok: g.ok, why: g.why })),
    myLeft: lim ? Math.max(0, lim.perRound - mine.length) : null,
    myCooldownUntil: lim && s.lastGuessAt[viewer] !== undefined ? s.lastGuessAt[viewer]! + lim.cooldownMs : null,
    iGuessedThisTurn: s.turnGuessers.includes(viewer),
    guessCounts: counts,
    solves: s.solves.map((x) => ({ id: x.id, place: x.place, pts: x.pts, base: x.base, streak: x.streak, speed: x.speed, revealed: x.revealed, ms: x.ms })),
    events: s.events,
    scores: s.scores,
    streak: s.streak,
    lastWinner: s.lastWinner,
    // Pergunta, resposta e todos os chutes só aparecem na revelação.
    question: open ? s.card.question : null,
    allGuesses: open ? s.guesses.map((g) => ({ by: g.by, text: g.text, ok: g.ok, why: g.why, revealed: g.revealed })) : null,
    history: s.history,
    awards: s.phase === "end" ? rspAwards(s) : null,
  };
}
export type RspView = ReturnType<typeof viewRspFor>;
