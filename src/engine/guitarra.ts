import { CLASSICS, type ClassicSong } from "@/content/guitarra-classicos";
import { assertRule, randInt, seeded, shuffle, type Player, type Rng, zeroScores } from "./core";

const CLASSIC_BY_ID = new Map(CLASSICS.map((c) => [c.id, c]));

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
/**
 * De onde vêm as músicas:
 * - "riffs": riffs inventados na hora pelo motor (com nomes engraçados);
 * - "classicos": melodias de domínio público (src/content/guitarra-classicos.ts) com banda de rock;
 * - "minha": quem comanda a sala escolhe um arquivo de áudio do aparelho dele; o aparelho dele
 *   cria as notas ouvindo a música e toca o som. Para a sala só vão as notas, nunca o áudio.
 */
export type GuitarPlaylist = "riffs" | "classicos" | "minha";
export interface GuitarraConfig {
  rounds: number;
  level: GuitarLevel;
  mode: GuitarMode;
  playlist?: GuitarPlaylist;
}
export const DEFAULT_GUITARRA_CONFIG: GuitarraConfig = { rounds: 5, level: "medio", mode: "x1", playlist: "riffs" };
/** Na "Sua música", contagem um pouco maior: dá tempo de quem toca olhar para a pista. */
export const GUITAR_COUNTDOWN_MINHA_MS = 5000;
/** Limites de uma música trazida pela turma. */
export const GUITAR_CUSTOM = { minMs: 15_000, maxMs: 8 * 60_000, maxNotes: 3000 } as const;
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
export const GUITAR_POINTS = { perfect: 100, good: 50, scratch: 150, scratchGood: 75, /** a cada 100 ms segurando */ hold: 10 } as const;
/** Modo DROP: enche a energia acertando e solta quando quiser; por um tempo, tudo vale o dobro. */
export const GUITAR_DROP = { ms: 8000, mult: 2 } as const;
/** Nota longa precisa de pelo menos isso para valer segurar. */
export const GUITAR_HOLD_MIN_MS = 350;

export interface GuitarNote {
  /** Momento da nota, em ms desde o início da música. */
  t: number;
  lane: number;
  /** Semitons acima da tônica (para o som). */
  pitch: number;
  /** Nota longa: segure a trilha por esse tempo (ms) depois de acertar. */
  len?: number;
  /** Scratch: arrastar na pista (ou barra de espaço), vale para as quatro trilhas. */
  scratch?: boolean;
}
export interface GuitarChart {
  /** 0 quando não se sabe o andamento (aí não há linhas de tempo na pista). */
  bpm: number;
  beatMs: number;
  /** Onde cai a primeira batida (ms), para as linhas de tempo. */
  beatOffset: number;
  /** Duração de uma semicolcheia (ms). */
  stepMs: number;
  /** Semicolcheias por compasso (16 no 4/4, 12 no 3/4 e no 6/8). */
  measureSteps: number;
  /** Semicolcheias por tempo (4, ou 6 no 6/8). */
  beatSteps: number;
  /** Compassos no total, contando o primeiro (só bateria, para entrar no tempo). */
  measures: number;
  /** Tônica de cada meio compasso (índice compasso*2 + metade), em semitons acima de Lá (para o baixo). */
  roots: number[];
  notes: GuitarNote[];
  durationMs: number;
  /** Se o jogo toca bateria, baixo e as notas da guitarra (falso na "Sua música": o som é o arquivo). */
  backing: boolean;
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
  const roots = [0, 0];
  form.forEach(([phrase, root], i) => {
    roots.push(root, root, root, root);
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
  const chart: GuitarChart = { bpm, beatMs, beatOffset: 0, stepMs: six, measureSteps: 16, beatSteps: 4, measures, roots, notes, durationMs: Math.round(measures * 16 * six + beatMs), backing: true };
  remember(key, chart);
  return chart;
}

function remember(key: string, chart: GuitarChart) {
  cache.set(key, chart);
  if (cache.size > 64) cache.delete(cache.keys().next().value!);
}

/* ---------- Clássicos ---------- */

const NOTE_BASE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "C#5" → número MIDI (Dó central = C4 = 60). */
export function midiOf(name: string): number {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name);
  if (!m) throw new Error(`Nota inválida: ${name}`);
  return 12 * (Number(m[3]) + 1) + NOTE_BASE[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
}
/** Tônica do acorde ("F#m" → semitons acima de Lá, de -6 a 5, para o baixo ficar grave). */
function rootOf(chord: string): number {
  const m = /^([A-G])(#|b)?/.exec(chord.trim());
  if (!m) throw new Error(`Acorde inválido: ${chord}`);
  const pc = (NOTE_BASE[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) - 9 + 24) % 12;
  return pc > 5 ? pc - 12 : pc;
}
const TEMPO_BY_LEVEL: Record<GuitarLevel, number> = { facil: 0.9, medio: 1, dificil: 1.1 };

/** Lê a partitura de um clássico (lança erro se algum compasso não fechar a conta). */
export function parseClassic(song: ClassicSong) {
  const measureSteps = song.meter === "4/4" ? 16 : 12;
  const events: { step: number; midi: number; dur: number }[] = [];
  const roots: number[] = [];
  song.bars.forEach((bar, i) => {
    const colon = bar.indexOf(":");
    if (colon < 0) throw new Error(`${song.id}: compasso ${i + 1} sem acorde`);
    const chords = bar.slice(0, colon).split("-");
    const r1 = rootOf(chords[0]!);
    roots.push(r1, chords[1] ? rootOf(chords[1]) : r1);
    let step = 0;
    for (const tok of bar.slice(colon + 1).trim().split(/\s+/)) {
      const [p, d] = tok.split("/");
      const dur = Number(d);
      if (!p || !Number.isInteger(dur) || dur <= 0) throw new Error(`${song.id}: "${tok}" no compasso ${i + 1}`);
      if (p !== "r") events.push({ step: i * measureSteps + step, midi: midiOf(p), dur });
      step += dur;
    }
    if (step !== measureSteps) throw new Error(`${song.id}: compasso ${i + 1} soma ${step}, devia somar ${measureSteps}`);
  });
  return { measureSteps, events, roots };
}

export function classicChart(id: string, level: GuitarLevel): GuitarChart {
  const key = `c:${id}:${level}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const song = CLASSIC_BY_ID.get(id) ?? CLASSICS[0]!;
  const { measureSteps, events, roots } = parseClassic(song);
  const beatSteps = song.meter === "6/8" ? 6 : 4;
  const bpm = Math.round(song.bpm * TEMPO_BY_LEVEL[level]);
  const stepMs = 60000 / bpm / 4;
  // Guitarra numa altura confortável: a mediana da melodia perto do Fá# 4.
  const sorted = events.map((e) => e.midi).sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 66;
  const shift = 12 * Math.round((66 - median) / 12);
  // Trilha pela altura: notas mais agudas ficam mais à direita (igual nos jogos de guitarra).
  const uniq = [...new Set(sorted)];
  const laneOf = (midi: number) => {
    const rank = uniq.indexOf(midi);
    return uniq.length <= GUITAR_LANES ? Math.round((rank * (GUITAR_LANES - 1)) / Math.max(1, uniq.length - 1)) : Math.min(GUITAR_LANES - 1, Math.floor((rank * GUITAR_LANES) / uniq.length));
  };
  // Fácil e Médio pulam notas rápidas: só colcheias, com uma folga mínima entre elas.
  const minGap = level === "facil" ? 4 : level === "medio" ? 2 : 0;
  const notes: GuitarNote[] = [];
  let last = -1e9;
  for (const e of events) {
    const step = e.step + measureSteps; // o primeiro compasso é a contagem
    if (minGap && (e.step % 2 !== 0 || step - last < minGap)) continue;
    last = step;
    const t = Math.round(step * stepMs);
    const lane = laneOf(e.midi);
    const pitch = e.midi - 57 + shift;
    const measure = Math.floor(e.step / measureSteps);
    // Começo de frase (a cada 8 compassos), fora do Fácil: scratch em vez de nota.
    if (level !== "facil" && measure > 0 && measure % 8 === 0 && e.step % measureSteps === 0) {
      notes.push({ t, lane, pitch, scratch: true });
      continue;
    }
    // Nota comprida (uma batida e meia ou mais): segure.
    const len = e.dur >= 6 ? Math.round((e.dur - 1.5) * stepMs) : 0;
    notes.push(len >= GUITAR_HOLD_MIN_MS ? { t, lane, pitch, len } : { t, lane, pitch });
    // No Pesado, nota longa no começo do compasso vira acorde de duas.
    if (level === "dificil" && e.step % measureSteps === 0 && e.dur >= 4) {
      const other = lane + 2 < GUITAR_LANES ? lane + 2 : lane - 2;
      notes.push({ t, lane: other, pitch: pitch + 7 });
    }
  }
  notes.sort((a, b) => a.t - b.t || a.lane - b.lane);
  const measures = 1 + song.bars.length;
  const beatMs = stepMs * beatSteps;
  const chart: GuitarChart = {
    bpm,
    beatMs,
    beatOffset: 0,
    stepMs,
    measureSteps,
    beatSteps,
    measures,
    roots: [roots[0] ?? 0, roots[0] ?? 0, ...roots],
    notes,
    durationMs: Math.round(measures * measureSteps * stepMs + beatMs),
    backing: true,
  };
  remember(key, chart);
  return chart;
}

/* ---------- Sua música ---------- */

/** Notas em texto curto para viajar pela sala: "intervalo em base 36" + trilha (ou "s" de scratch),
 *  e "-duração" (em centésimos de segundo, base 36) nas notas longas; separadas por ponto. */
export type PlainNote = { t: number; lane: number; len?: number; scratch?: boolean };
export function encodeNotes(notes: readonly PlainNote[]): string {
  let prev = 0;
  return notes
    .map((n) => {
      const d = Math.max(0, Math.round(n.t) - prev);
      prev += d;
      const len = n.len && !n.scratch ? `-${Math.round(n.len / 10).toString(36)}` : "";
      return `${d.toString(36)}${n.scratch ? "s" : n.lane}${len}`;
    })
    .join(".");
}
/** O contrário de encodeNotes; devolve null se o texto não fizer sentido. */
export function decodeNotes(text: string): PlainNote[] | null {
  if (!text) return [];
  const out: PlainNote[] = [];
  let t = 0;
  for (const part of text.split(".")) {
    const m = part.length <= 14 ? /^([0-9a-z]*)([0-3s])(?:-([0-9a-z]{1,4}))?$/.exec(part) : null;
    if (!m) return null;
    t += parseInt(m[1] || "0", 36);
    const note: PlainNote = { t, lane: m[2] === "s" ? 0 : Number(m[2]) };
    if (m[2] === "s") note.scratch = true;
    else if (m[3]) {
      const len = parseInt(m[3], 36) * 10;
      if (len < GUITAR_HOLD_MIN_MS || len > 20_000) return null;
      note.len = len;
    }
    out.push(note);
  }
  return out;
}

export interface GuitarCustom {
  /** Identifica o arquivo no aparelho de quem comanda (para tocar o som certo). */
  key: string;
  notes: string;
  durationMs: number;
  bpm: number;
  beatOffset: number;
}

function customChart(c: GuitarCustom): GuitarChart {
  const key = `m:${c.key}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const notes = (decodeNotes(c.notes) ?? []).map((n) => ({ ...n, pitch: LANE_PITCH[n.lane]! }));
  const beatMs = c.bpm > 0 ? 60000 / c.bpm : 500;
  const chart: GuitarChart = {
    bpm: c.bpm,
    beatMs,
    beatOffset: c.beatOffset,
    stepMs: beatMs / 4,
    measureSteps: 16,
    beatSteps: 4,
    measures: Math.ceil(c.durationMs / (beatMs * 4)),
    roots: [],
    notes,
    durationMs: c.durationMs,
    backing: false,
  };
  remember(key, chart);
  return chart;
}

export interface GuitarSong {
  seed: number;
  name: string;
  kind?: "riff" | "classico" | "minha";
  /** Id do clássico. */
  classic?: string;
  /** Compositor do clássico. */
  credit?: string;
  custom?: GuitarCustom;
}

/** A pista da rodada, seja qual for a origem da música. */
export function songChart(song: GuitarSong, level: GuitarLevel): GuitarChart {
  if (song.kind === "classico" && song.classic) return classicChart(song.classic, level);
  if (song.kind === "minha") {
    return song.custom ? customChart(song.custom) : { bpm: 0, beatMs: 500, beatOffset: 0, stepMs: 125, measureSteps: 16, beatSteps: 4, measures: 0, roots: [], notes: [], durationMs: 0, backing: false };
  }
  return guitarChart(song.seed, level);
}

/** Multiplicador para a próxima nota, dada a sequência atual. */
export const guitarMult = (combo: number) => Math.min(4, 1 + Math.floor(combo / 10));

/** O máximo possível: tudo perfeito, sem quebrar a sequência, sempre em DROP e segurando até o fim. */
export function guitarMaxScore(chart: GuitarChart) {
  let total = 0;
  chart.notes.forEach((n, i) => {
    const m = guitarMult(i) * GUITAR_DROP.mult;
    total += (n.scratch ? GUITAR_POINTS.scratch : GUITAR_POINTS.perfect) * m;
    if (n.len) total += Math.ceil(n.len / 100) * GUITAR_POINTS.hold * GUITAR_DROP.mult * 4;
  });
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
  /** "pick": só na "Sua música", esperando quem comanda escolher o arquivo. */
  phase: "pick" | "play" | "result" | "end";
  song: GuitarSong;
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
  | { type: "song"; now: number; name: string; custom: GuitarCustom }
  | { type: "next"; now: number; absent: string[] }
  | { type: "time-up"; now: number; absent: string[] }
  | { type: "auto"; now: number; absent: string[] };

function pickSong(s: Pick<GuitarraState, "usedNames" | "config">, riffNames: readonly string[], rng: Rng): { song: GuitarSong; usedNames: string[] } {
  const playlist = s.config.playlist ?? "riffs";
  const seed = randInt(rng, 1, 2_000_000_000);
  if (playlist === "minha") return { song: { seed, name: "", kind: "minha" }, usedNames: s.usedNames };
  const names = playlist === "classicos" ? CLASSICS.map((c) => c.id) : riffNames;
  let fresh = names.filter((n) => !s.usedNames.includes(n));
  let used = s.usedNames;
  if (fresh.length === 0) {
    fresh = [...names];
    used = [];
  }
  const name = fresh[Math.floor(rng() * fresh.length)]!;
  if (playlist === "classicos") {
    const c = CLASSIC_BY_ID.get(name)!;
    return { song: { seed, name: c.name, kind: "classico", classic: c.id, credit: c.credit }, usedNames: [...used, name] };
  }
  return { song: { seed, name, kind: "riff" }, usedNames: [...used, name] };
}

function startRound(s: GuitarraState, duelists: string[], queue: string[], names: readonly string[], rng: Rng, now: number): GuitarraState {
  const { song, usedNames } = pickSong(s, names, rng);
  // Na "Sua música" a rodada começa esperando o arquivo; o relógio só anda quando ele chega.
  const pick = song.kind === "minha";
  const chart = songChart(song, s.config.level);
  const startAt = pick ? now : now + GUITAR_COUNTDOWN_MS;
  return {
    ...s,
    round: s.round + 1,
    phase: pick ? "pick" : "play",
    song,
    usedNames,
    startAt,
    endAt: pick ? now : startAt + chart.durationMs,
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
  assertRule(names.length > 0 || (config.playlist ?? "riffs") !== "riffs", "no-content", "Nenhuma música disponível.");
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
      const chart = songChart(s.song, s.config.level);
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
    case "song": {
      assertRule(s.phase === "pick", "phase", "Agora não é hora de escolher música.");
      const c = a.custom;
      const name = a.name.trim().slice(0, 80);
      assertRule(name.length > 0, "song", "A música precisa de um nome.");
      assertRule(typeof c.key === "string" && /^[a-z0-9-]{4,40}$/.test(c.key), "song", "Música inválida.");
      assertRule(Number.isInteger(c.durationMs) && c.durationMs >= GUITAR_CUSTOM.minMs && c.durationMs <= GUITAR_CUSTOM.maxMs, "song", "A música precisa ter entre 15 segundos e 8 minutos.");
      assertRule(c.bpm === 0 || (c.bpm >= 40 && c.bpm <= 240), "song", "Andamento inválido.");
      assertRule(Number.isFinite(c.beatOffset) && c.beatOffset >= 0 && c.beatOffset <= 5000, "song", "Andamento inválido.");
      const notes = typeof c.notes === "string" ? decodeNotes(c.notes) : null;
      assertRule(!!notes && notes.length >= 8 && notes.length <= GUITAR_CUSTOM.maxNotes, "song", "Não deu para tirar notas dessa música. Tente outra.");
      assertRule(notes!.at(-1)!.t <= c.durationMs, "song", "Música inválida.");
      const custom: GuitarCustom = { key: c.key, notes: c.notes, durationMs: c.durationMs, bpm: Math.round(c.bpm * 10) / 10, beatOffset: Math.round(c.beatOffset) };
      const startAt = a.now + GUITAR_COUNTDOWN_MINHA_MS;
      return { ...s, phase: "play", song: { ...s.song, name, custom }, startAt, endAt: startAt + c.durationMs };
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
