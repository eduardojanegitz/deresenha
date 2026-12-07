import { assertRule, drawFresh, type Player, type Rng, zeroScores } from "./core";

/**
 * Corrida de digitação: a mesma frase aparece para todo mundo e, depois da contagem, é uma
 * corrida para digitar tudo certinho. Cada palavra só passa quando está certa (acento,
 * maiúscula e pontuação não contam, para ser justo no celular). Os bonecos andam na pista
 * conforme cada um avança. Quando o primeiro termina, os outros têm 20 segundos.
 * 1º lugar 3 pontos, 2º 2, e quem terminar depois 1.
 */
export interface DigitaConfig {
  rounds: number;
}
export const DEFAULT_DIGITA_CONFIG: DigitaConfig = { rounds: 3 };
export const DIGITA_MIN = 2;
export const DIGITA_COUNTDOWN_MS = 4000;
/** Depois que o primeiro termina, quanto tempo os outros ainda têm. */
export const DIGITA_AFTER_FIRST_MS = 20000;
export const DIGITA_RESULT_MS = 10000;
/** Mais rápido que isto por letra é colar texto, não digitar (≈ 270 palavras por minuto; recorde humano anda perto de 220). */
export const DIGITA_MIN_MS_PER_CHAR = 45;
export const digitaLimitMs = (text: string) => 30000 + text.length * 450;

export interface RaceText {
  id: string;
  text: string;
}

/** Como as palavras são comparadas: sem acento, sem maiúscula e sem pontuação. */
export const digitaNorm = (w: string) =>
  w
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
export const digitaWords = (text: string) => text.split(/\s+/).filter(Boolean);

export interface DigitaRunner {
  words: number;
  errors: number;
  finishedAt: number | null;
}

export interface DigitaState {
  game: "digita";
  config: DigitaConfig;
  players: Player[];
  round: number;
  phase: "play" | "result" | "end";
  text: RaceText;
  startAt: number;
  firstAt: number | null;
  race: Record<string, DigitaRunner>;
  gained: Record<string, number>;
  resultAt: number | null;
  /** Melhor velocidade de cada um na partida (palavras por minuto). */
  best: Record<string, number>;
  scores: Record<string, number>;
  used: string[];
}

export type DigitaAction =
  | { type: "progress"; playerId: string; now: number; words: number; errors: number }
  | { type: "next"; now: number }
  | { type: "time-up"; now: number }
  | { type: "auto"; now: number; absent: string[] };

/** Palavras por minuto (o padrão das corridas: 5 letras contam como uma palavra). */
export const digitaPpm = (text: string, ms: number) => Math.round(text.length / 5 / (Math.max(ms, 1000) / 60000));

function startRound(s: DigitaState, pool: readonly RaceText[], rng: Rng, now: number): DigitaState {
  const d = drawFresh(rng, pool, s.used, s.text?.id);
  return {
    ...s,
    round: s.round + 1,
    phase: "play",
    text: d.item,
    used: d.used,
    startAt: now + DIGITA_COUNTDOWN_MS,
    firstAt: null,
    race: Object.fromEntries(s.players.map((p) => [p.id, { words: 0, errors: 0, finishedAt: null }])),
    gained: {},
    resultAt: null,
  };
}

export function createDigita(config: DigitaConfig, players: Player[], pool: readonly RaceText[], rng: Rng, now: number): DigitaState {
  assertRule(players.length >= DIGITA_MIN, "players", `Precisa de pelo menos ${DIGITA_MIN} pessoas.`);
  assertRule(pool.length > 0, "no-content", "Nenhuma frase disponível.");
  const ids = players.map((p) => p.id);
  const s = {
    game: "digita",
    config,
    players,
    round: 0,
    phase: "play",
    text: undefined as unknown as RaceText,
    startAt: now,
    firstAt: null,
    race: {},
    gained: {},
    resultAt: null,
    best: zeroScores(ids),
    scores: zeroScores(ids),
    used: [],
  } satisfies DigitaState;
  return startRound(s, pool, rng, now);
}

/** Ordem de chegada: quem terminou (pela hora), depois quem chegou mais longe. */
export function digitaRanking(s: Pick<DigitaState, "players" | "race">): string[] {
  const r = (id: string) => s.race[id] ?? { words: 0, errors: 0, finishedAt: null };
  return s.players
    .map((p) => p.id)
    .sort((a, b) => {
      const fa = r(a).finishedAt;
      const fb = r(b).finishedAt;
      if (fa !== null && fb !== null) return fa - fb;
      if (fa !== null) return -1;
      if (fb !== null) return 1;
      return r(b).words - r(a).words || r(a).errors - r(b).errors;
    });
}

function finishRound(s: DigitaState, now: number): DigitaState {
  if (s.phase !== "play") return s;
  const gained: Record<string, number> = {};
  const scores = { ...s.scores };
  const best = { ...s.best };
  const finishers = digitaRanking(s).filter((id) => s.race[id]?.finishedAt != null);
  finishers.forEach((id, i) => {
    gained[id] = i === 0 ? 3 : i === 1 ? 2 : 1;
    scores[id] = (scores[id] ?? 0) + gained[id]!;
    best[id] = Math.max(best[id] ?? 0, digitaPpm(s.text.text, s.race[id]!.finishedAt! - s.startAt));
  });
  return { ...s, phase: "result", gained, scores, best, resultAt: now };
}

export function reduceDigita(s: DigitaState, a: DigitaAction, pool: readonly RaceText[], rng: Rng): DigitaState {
  switch (a.type) {
    case "progress": {
      assertRule(s.phase === "play", "phase", "A corrida já acabou.");
      assertRule(a.now >= s.startAt - 300, "too-early", "Espere a largada.");
      const cur = s.race[a.playerId];
      assertRule(!!cur, "forbidden", "Você não está nesta corrida.");
      if (cur.finishedAt !== null) return s;
      const total = digitaWords(s.text.text).length;
      const words = Math.max(cur.words, Math.min(total, Math.floor(a.words) || 0));
      const errors = Math.max(cur.errors, Math.min(9999, Math.floor(a.errors) || 0));
      let finishedAt: number | null = null;
      if (words >= total) {
        assertRule(a.now - s.startAt >= s.text.text.length * DIGITA_MIN_MS_PER_CHAR, "too-fast", "Rápido demais para ser digitado. Nada de colar!");
        finishedAt = a.now;
      }
      return { ...s, race: { ...s.race, [a.playerId]: { words, errors, finishedAt } }, firstAt: s.firstAt ?? finishedAt };
    }
    case "next":
      assertRule(s.phase === "result", "phase", "Espere a corrida acabar.");
      return s.round >= s.config.rounds ? { ...s, phase: "end", resultAt: null } : startRound(s, pool, rng, a.now);
    case "time-up":
      if (s.phase === "play") return finishRound(s, a.now);
      if (s.phase === "result") return s.round >= s.config.rounds ? { ...s, phase: "end", resultAt: null } : startRound(s, pool, rng, a.now);
      return s;
    case "auto": {
      if (s.phase !== "play") return s;
      const racing = s.players.map((p) => p.id).filter((id) => !a.absent.includes(id));
      if (racing.length > 0 && racing.every((id) => s.race[id]?.finishedAt != null)) return finishRound(s, a.now);
      return s;
    }
  }
}

export function digitaDeadline(s: DigitaState): number | null {
  if (s.phase === "play") {
    const hard = s.startAt + digitaLimitMs(s.text.text);
    return s.firstAt !== null ? Math.min(hard, s.firstAt + DIGITA_AFTER_FIRST_MS) : hard;
  }
  return s.phase === "result" && s.resultAt !== null ? s.resultAt + DIGITA_RESULT_MS : null;
}

export type DigitaView = Omit<DigitaState, "used"> & { me: string; deadline: number | null };
export function viewDigitaFor(s: DigitaState, viewer: string): DigitaView {
  const { used: _used, ...rest } = s;
  return { ...rest, me: viewer, deadline: digitaDeadline(s) };
}
