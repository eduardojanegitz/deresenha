import { assertRule, randInt, seeded, shuffle, type Player, type Rng, zeroScores } from "./core";

/**
 * Duelo de guitarra: um X1 de ritmo. Cada rodada sorteia um riff (gerado na hora a partir de
 * uma semente, igual em todos os celulares) e as notas caem em 4 trilhas. Quem toca aperta a
 * trilha certa na hora em que a nota passa pela linha. Acertos em sequência aumentam o
 * multiplicador (até 4x); apertar sem nota quebra a sequência.
 *
 * Modos:
 * - "x1": dois tocam e o resto assiste e torce (ou joga tomate). Quem ganha fica, quem perde
 *   vai para o fim da fila e entra o próximo desafiante. Cada duelo vencido vale 1 ponto.
 * - "todos": todo mundo toca o mesmo riff ao mesmo tempo; 1º 3 pontos, 2º 2, 3º 1.
 *
 * Quem julga as notas é o celular de quem toca (a rede não tem precisão para isso); ele manda
 * o placar parcial a cada segundo e o servidor só confere se os números são possíveis.
 */
export type GuitarLevel = "facil" | "medio" | "dificil";
export type GuitarMode = "x1" | "todos";
export interface GuitarraConfig {
  rounds: number;
  level: GuitarLevel;
  mode: GuitarMode;
}
export const DEFAULT_GUITARRA_CONFIG: GuitarraConfig = { rounds: 5, level: "medio", mode: "x1" };
export const GUITARRA_MIN = 2;
export const GUITAR_LANES = 4;
/** Contagem antes da primeira batida. */
export const GUITAR_COUNTDOWN_MS = 4000;
/** Folga depois do fim da música para os últimos placares chegarem. */
export const GUITAR_GRACE_MS = 2500;
/** Tempo na tela de resultado antes do próximo duelo começar sozinho. */
export const GUITAR_RESULT_MS = 9000;
/** Janelas de acerto (ms para mais ou para menos). */
export const GUITAR_PERFECT_MS = 70;
export const GUITAR_GOOD_MS = 140;
export const GUITAR_POINTS = { perfect: 100, good: 50 } as const;

export interface GuitarNote {
  /** Momento da nota, em ms desde o início da música. */
  t: number;
  lane: number;
  /** Semitons acima da tônica (para o som). */
  pitch: number;
}
export interface GuitarChart {
  bpm: number;
  beatMs: number;
  /** Compassos no total, contando o primeiro (só bateria, para entrar no tempo). */
  measures: number;
  /** Tônica de cada compasso, em semitons (para o baixo). */
  roots: number[];
  notes: GuitarNote[];
  durationMs: number;
}

const LEVELS: Record<GuitarLevel, { bpm: [number, number]; on: number; off: number; fast: number; chord: number }> = {
  facil: { bpm: [92, 104], on: 0.85, off: 0, fast: 0, chord: 0 },
  medio: { bpm: [108, 122], on: 0.9, off: 0.45, fast: 0, chord: 0.06 },
  dificil: { bpm: [124, 140], on: 0.92, off: 0.7, fast: 0.22, chord: 0.14 },
};
/** Pentatônica menor: cada trilha é um grau. */
const LANE_PITCH = [0, 3, 5, 7];
const PHRASES = 7;
const NOTE_MEASURES = PHRASES * 2;
const cache = new Map<string, GuitarChart>();

/** O riff da rodada. Determinístico: a mesma semente gera a mesma música em todo celular. */
export function guitarChart(seed: number, level: GuitarLevel): GuitarChart {
  const key = `${seed}:${level}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const L = LEVELS[level];
  const rng = seeded(seed);
  const bpm = randInt(rng, L.bpm[0], L.bpm[1]);
  const beatMs = 60000 / bpm;
  const six = beatMs / 4;
  // Quatro frases de 2 compassos (32 semicolcheias), repetidas como numa música de verdade.
  const makePhrase = () => {
    const steps: { slot: number; lane: number; chord: boolean }[] = [];
    let lane = randInt(rng, 0, GUITAR_LANES - 1);
    let prev = -10;
    for (let slot = 0; slot < 32; slot++) {
      const onBeat = slot % 4 === 0;
      const eighth = slot % 2 === 0;
      let p = onBeat ? L.on : eighth ? L.off : prev === slot - 1 ? L.fast : 0;
      if (slot === 0) p = 1;
      if (level === "facil" && !onBeat) p = 0;
      if (rng() >= p) continue;
      const moves = [-1, 1, 1, -1, 0, 2, -2];
      lane = Math.min(GUITAR_LANES - 1, Math.max(0, lane + moves[Math.floor(rng() * moves.length)]!));
      steps.push({ slot, lane, chord: eighth && rng() < L.chord });
      prev = slot;
    }
    return steps;
  };
  const A = makePhrase();
  const B = makePhrase();
  const C = makePhrase();
  const D = makePhrase();
  const form: [typeof A, number][] = [
    [A, 0],
    [A, 0],
    [B, 5],
    [B, 5],
    [C, 7],
    [A, 0],
    [D, 0],
  ];
  const notes: GuitarNote[] = [];
  const roots = [0];
  form.forEach(([phrase, root], i) => {
    roots.push(root, root);
    const base = (1 + i * 2) * 16;
    for (const st of phrase) {
      const t = Math.round((base + st.slot) * six);
      notes.push({ t, lane: st.lane, pitch: root + LANE_PITCH[st.lane]! });
      if (st.chord) {
        const other = st.lane + 2 < GUITAR_LANES ? st.lane + 2 : st.lane - 2;
        notes.push({ t, lane: other, pitch: root + LANE_PITCH[other]! });
      }
    }
  });
  notes.sort((a, b) => a.t - b.t || a.lane - b.lane);
  const measures = 1 + NOTE_MEASURES;
  const chart: GuitarChart = { bpm, beatMs, measures, roots, notes, durationMs: Math.round(measures * 16 * six + beatMs) };
  cache.set(key, chart);
  if (cache.size > 64) cache.delete(cache.keys().next().value!);
  return chart;
}

/** Multiplicador para a próxima nota, dada a sequência atual. */
export const guitarMult = (combo: number) => Math.min(4, 1 + Math.floor(combo / 10));

/** O máximo possível: todas as notas perfeitas, sem quebrar a sequência. */
export function guitarMaxScore(chart: GuitarChart) {
  let total = 0;
  for (let i = 0; i < chart.notes.length; i++) total += GUITAR_POINTS.perfect * guitarMult(i);
  return total;
}

export interface GuitarLive {
  score: number;
  combo: number;
  best: number;
  hits: number;
  perfect: number;
  misses: number;
  done: boolean;
}
const emptyLive = (): GuitarLive => ({ score: 0, combo: 0, best: 0, hits: 0, perfect: 0, misses: 0, done: false });

export interface GuitarraState {
  game: "guitarra";
  config: GuitarraConfig;
  players: Player[];
  round: number;
  phase: "play" | "result" | "end";
  song: { seed: number; name: string };
  startAt: number;
  endAt: number;
  /** Quem toca nesta rodada (no X1, o primeiro é quem está defendendo o posto). */
  duelists: string[];
  /** Fila de desafiantes do X1. */
  queue: string[];
  live: Record<string, GuitarLive>;
  cheers: Record<string, { fire: number; tomato: number }>;
  /** Quem venceu a rodada (vazio em empate no X1). */
  winners: string[];
  gained: Record<string, number>;
  resultAt: number | null;
  streak: Record<string, number>;
  bestStreak: Record<string, number>;
  wins: Record<string, number>;
  scores: Record<string, number>;
  usedNames: string[];
}

export type GuitarraAction =
  | { type: "progress"; playerId: string; now: number; live: Omit<GuitarLive, "done"> & { done?: boolean } }
  | { type: "cheer"; playerId: string; target: string; kind: "fire" | "tomato"; n: number }
  | { type: "next"; now: number; absent: string[] }
  | { type: "time-up"; now: number; absent: string[] }
  | { type: "auto"; now: number; absent: string[] };

function pickSong(s: Pick<GuitarraState, "usedNames">, names: readonly string[], rng: Rng) {
  let fresh = names.filter((n) => !s.usedNames.includes(n));
  let used = s.usedNames;
  if (fresh.length === 0) {
    fresh = [...names];
    used = [];
  }
  const name = fresh[Math.floor(rng() * fresh.length)]!;
  return { song: { seed: randInt(rng, 1, 2_000_000_000), name }, usedNames: [...used, name] };
}

function startRound(s: GuitarraState, duelists: string[], queue: string[], names: readonly string[], rng: Rng, now: number): GuitarraState {
  const { song, usedNames } = pickSong(s, names, rng);
  const chart = guitarChart(song.seed, s.config.level);
  const startAt = now + GUITAR_COUNTDOWN_MS;
  return {
    ...s,
    round: s.round + 1,
    phase: "play",
    song,
    usedNames,
    startAt,
    endAt: startAt + chart.durationMs,
    duelists,
    queue,
    live: Object.fromEntries(duelists.map((id) => [id, emptyLive()])),
    cheers: Object.fromEntries(duelists.map((id) => [id, { fire: 0, tomato: 0 }])),
    winners: [],
    gained: {},
    resultAt: null,
  };
}

export function createGuitarra(config: GuitarraConfig, players: Player[], names: readonly string[], rng: Rng, now: number): GuitarraState {
  assertRule(players.length >= GUITARRA_MIN, "players", `Precisa de pelo menos ${GUITARRA_MIN} pessoas.`);
  assertRule(names.length > 0, "no-content", "Nenhuma música disponível.");
  const ids = players.map((p) => p.id);
  const order = shuffle(rng, ids);
  const s: GuitarraState = {
    game: "guitarra",
    config,
    players,
    round: 0,
    phase: "play",
    song: { seed: 1, name: "" },
    startAt: now,
    endAt: now,
    duelists: [],
    queue: [],
    live: {},
    cheers: {},
    winners: [],
    gained: {},
    resultAt: null,
    streak: zeroScores(ids),
    bestStreak: zeroScores(ids),
    wins: zeroScores(ids),
    scores: zeroScores(ids),
    usedNames: [],
  };
  return config.mode === "todos" ? startRound(s, order, [], names, rng, now) : startRound(s, order.slice(0, 2), order.slice(2), names, rng, now);
}

/** Ordem da rodada: maior placar, depois maior sequência, depois mais acertos. */
export function guitarRanking(s: Pick<GuitarraState, "duelists" | "live">): string[] {
  const l = (id: string) => s.live[id] ?? emptyLive();
  return [...s.duelists].sort((a, b) => l(b).score - l(a).score || l(b).best - l(a).best || l(b).hits - l(a).hits);
}
const sameRun = (a: GuitarLive, b: GuitarLive) => a.score === b.score && a.best === b.best && a.hits === b.hits;

function finishRound(s: GuitarraState, now: number): GuitarraState {
  if (s.phase !== "play") return s;
  const rank = guitarRanking(s);
  const l = (id: string) => s.live[id] ?? emptyLive();
  const gained: Record<string, number> = {};
  let winners: string[] = [];
  const scores = { ...s.scores };
  const wins = { ...s.wins };
  const streak = { ...s.streak };
  const bestStreak = { ...s.bestStreak };
  if (s.config.mode === "x1" && rank.length >= 2) {
    const [a, b] = rank as [string, string];
    if (!sameRun(l(a), l(b))) winners = [a];
  } else if (rank.length > 0) {
    // Todos juntos: 3, 2 e 1 pontos; empate exato divide a posição.
    const pts = [3, 2, 1];
    let place = 0;
    rank.forEach((id, i) => {
      if (i > 0 && !sameRun(l(id), l(rank[i - 1]!))) place = i;
      if (place < pts.length && l(id).score > 0) gained[id] = pts[place]!;
    });
    winners = rank.filter((id) => sameRun(l(id), l(rank[0]!)) && l(id).score > 0);
  }
  if (s.config.mode === "x1") for (const id of winners) gained[id] = 1;
  for (const id of s.duelists) streak[id] = winners.includes(id) ? (streak[id] ?? 0) + 1 : 0;
  for (const id of winners) {
    wins[id] = (wins[id] ?? 0) + 1;
    bestStreak[id] = Math.max(bestStreak[id] ?? 0, streak[id] ?? 0);
  }
  for (const [id, g] of Object.entries(gained)) scores[id] = (scores[id] ?? 0) + g;
  return { ...s, phase: "result", winners, gained, scores, wins, streak, bestStreak, resultAt: now };
}

function nextRound(s: GuitarraState, names: readonly string[], rng: Rng, now: number, absent: readonly string[]): GuitarraState {
  if (s.round >= s.config.rounds) return { ...s, phase: "end", resultAt: null };
  const here = (id: string) => !absent.includes(id);
  if (s.config.mode === "todos") {
    const all = s.players.map((p) => p.id).filter(here);
    return startRound(s, all.length ? all : s.duelists, [], names, rng, now);
  }
  // X1: quem ganha fica; quem perde vai para o fim da fila. Empate: quem defendia fica.
  const champ0 = s.winners[0] ?? s.duelists[0]!;
  const loser = s.duelists.find((id) => id !== champ0);
  const line = [...s.queue, ...(loser ? [loser] : [])];
  const pool = [champ0, ...line].filter(here);
  if (pool.length < 2) return startRound(s, pool.length ? pool : [champ0], line.filter((id) => !pool.includes(id)), names, rng, now);
  const [champ, challenger] = pool as [string, string];
  return startRound(s, [champ, challenger], line.filter((id) => id !== champ && id !== challenger), names, rng, now);
}

const clampInt = (v: number, max: number) => Math.max(0, Math.min(max, Math.floor(Number.isFinite(v) ? v : 0)));

export function reduceGuitarra(s: GuitarraState, a: GuitarraAction, names: readonly string[], rng: Rng): GuitarraState {
  switch (a.type) {
    case "progress": {
      assertRule(s.phase === "play", "phase", "A música já acabou.");
      assertRule(s.duelists.includes(a.playerId), "forbidden", "Você está na plateia desta vez.");
      assertRule(a.now <= s.endAt + GUITAR_GRACE_MS + 3000, "phase", "A música já acabou.");
      const chart = guitarChart(s.song.seed, s.config.level);
      const n = chart.notes.length;
      const prev = s.live[a.playerId] ?? emptyLive();
      const hits = clampInt(a.live.hits, n);
      const misses = clampInt(a.live.misses, n - hits);
      // Respostas podem chegar fora de ordem: nunca volta para um placar mais antigo.
      if (hits + misses < prev.hits + prev.misses) return s;
      const best = clampInt(a.live.best, hits);
      const live: GuitarLive = {
        score: clampInt(a.live.score, guitarMaxScore(chart)),
        combo: clampInt(a.live.combo, best),
        best,
        hits,
        perfect: clampInt(a.live.perfect, hits),
        misses,
        done: prev.done || !!a.live.done || hits + misses >= n,
      };
      return { ...s, live: { ...s.live, [a.playerId]: live } };
    }
    case "cheer": {
      assertRule(s.phase !== "end", "phase", "A partida acabou.");
      assertRule(!!s.cheers[a.target], "target", "Essa pessoa não está tocando.");
      const c = s.cheers[a.target]!;
      const n = clampInt(a.n, 20);
      return { ...s, cheers: { ...s.cheers, [a.target]: { ...c, [a.kind]: Math.min(9999, c[a.kind] + n) } } };
    }
    case "next":
      assertRule(s.phase === "result", "phase", "Espere o duelo acabar.");
      return nextRound(s, names, rng, a.now, a.absent);
    case "time-up":
      if (s.phase === "play") return finishRound(s, a.now);
      if (s.phase === "result") return nextRound(s, names, rng, a.now, a.absent);
      return s;
    case "auto": {
      if (s.phase !== "play") return s;
      // Todo mundo que está tocando terminou (ou saiu): resultado na hora.
      const playing = s.duelists.filter((id) => !a.absent.includes(id));
      if (playing.every((id) => s.live[id]?.done)) return finishRound(s, a.now);
      return s;
    }
  }
}

export const guitarraDeadline = (s: GuitarraState) =>
  s.phase === "play" ? s.endAt + GUITAR_GRACE_MS : s.phase === "result" && s.resultAt !== null ? s.resultAt + GUITAR_RESULT_MS : null;

export type GuitarraView = Omit<GuitarraState, "usedNames"> & { me: string };
export function viewGuitarraFor(s: GuitarraState, viewer: string): GuitarraView {
  const { usedNames: _used, ...rest } = s;
  return { ...rest, me: viewer };
}
