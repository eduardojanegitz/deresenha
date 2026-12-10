import type { GuitarLevel } from "@/engine/guitarra";
import { analyzeAudio, mixDown, songNameFromFile, type SongAnalysis } from "./analyze";

/**
 * Som da "Sua música" no aparelho de quem comanda a sala. Fica fora do React de propósito:
 * a música escolhida precisa sobreviver às trocas de tela entre "escolher" e "tocar".
 * Nada daqui vai para a rede; para a sala só vão as notas (analyze.ts).
 */

let ctx: AudioContext | null = null;
let ready: { key: string; buffer: AudioBuffer } | null = null;
/** ctxStart: hora do áudio em que o começo da música é processado; minus: o que ainda falta até sair da caixa. */
let playing: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode; shelf: BiquadFilterNode; ctxStart: number; minus: number; wobbleUntil: number } | null = null;

/** Músicas escolhidas que ainda vão tocar (dá para escolher várias de uma vez). */
const queue: File[] = [];
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
export const songQueue = {
  list: () => queue.map((f) => songNameFromFile(f.name)),
  add(files: Iterable<File>) {
    for (const f of files) queue.push(f);
    notify();
  },
  next(): File | null {
    const f = queue.shift() ?? null;
    notify();
    return f;
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
};

/** Cria (ou acorda) o áudio. Chame dentro de um toque da pessoa, senão o navegador bloqueia. */
export function hostAudio(): AudioContext {
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

const DELAY_KEY = "deresenha:guitarra:atraso";
/** Atraso extra da caixa de som (Bluetooth costuma atrasar 150 a 250 ms). */
export function speakerDelay(): number {
  try {
    const v = Number(localStorage.getItem(DELAY_KEY));
    return Number.isFinite(v) ? Math.max(0, Math.min(600, v)) : 0;
  } catch {
    return 0;
  }
}
export function setSpeakerDelay(ms: number) {
  try {
    localStorage.setItem(DELAY_KEY, String(Math.max(0, Math.min(600, Math.round(ms)))));
  } catch {
    /* sem armazenamento: vale só agora */
  }
}

/** Abre o arquivo, cria as notas e deixa o som pronto para tocar. */
export async function prepareSong(file: File, level: GuitarLevel, onProgress?: (p: number) => void): Promise<SongAnalysis & { key: string; name: string }> {
  const ac = hostAudio();
  const bytes = await file.arrayBuffer();
  const buffer = await ac.decodeAudioData(bytes);
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const { data, rate } = mixDown(channels, buffer.sampleRate);
  const analysis = await analyzeAudio(data, rate, level, onProgress);
  const key = `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  ready = { key, buffer };
  return { ...analysis, key, name: songNameFromFile(file.name) };
}

export const hasSong = (key: string) => ready?.key === key;

const outLatency = (ac: AudioContext) => ((ac as AudioContext & { outputLatency?: number }).outputLatency || ac.baseLatency || 0) * 1000;

/**
 * Toca a música para que o começo dela saia da caixa exatamente em `startAt` (relógio da sala).
 * Se a hora já passou (a tela recarregou no meio), entra no ponto certo da música.
 * Na sala, o atraso da caixa é compensado tocando antes (todos olham para a mesma caixa).
 * Sozinho (`compensateSpeaker` falso), quem se ajusta é a pista: ela anda junto com o que se ouve.
 */
export function playSong(key: string, startAt: number, serverNow: () => number, maxMs: number, compensateSpeaker = true): boolean {
  stopSong(0);
  if (!ctx || !ready || ready.key !== key) return false;
  const ac = ctx;
  const src = ac.createBufferSource();
  src.buffer = ready.buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 20000;
  filter.Q.value = 0.8;
  const shelf = ac.createBiquadFilter();
  shelf.type = "lowshelf";
  shelf.frequency.value = 140;
  shelf.gain.value = 0;
  const gain = ac.createGain();
  src.connect(filter).connect(shelf).connect(gain).connect(ac.destination);
  const minus = outLatency(ac) + (compensateSpeaker ? speakerDelay() : 0);
  const delay = (startAt - serverNow() - minus) / 1000;
  const limit = maxMs / 1000;
  let ctxStart: number;
  if (delay >= 0) {
    ctxStart = ac.currentTime + delay;
    src.start(ctxStart, 0, limit);
  } else if (-delay < Math.min(limit, ready.buffer.duration)) {
    ctxStart = ac.currentTime + delay;
    src.start(0, -delay, limit + delay);
  } else return false;
  playing = { src, gain, filter, shelf, ctxStart, minus, wobbleUntil: 0 };
  anchor = null;
  return true;
}

/* O relógio do áudio anda aos saltos (blocos de alguns ms): entre um salto e outro, completa com o
   relógio da tela, para as notas descerem lisas. */
let anchor: { ctx: number; perf: number } | null = null;
/**
 * Onde a música está agora, em ms, do jeito que sai da caixa (negativo antes de começar).
 * É o relógio mais fiel para a pista: anda junto com o som, mesmo se o aparelho engasgar.
 * Devolve null quando não há música tocando ou o áudio está parado.
 */
export function songPosition(): number | null {
  const p = playing;
  if (!p || !ctx || ctx.state !== "running") return null;
  const now = performance.now();
  const ct = ctx.currentTime;
  if (!anchor || anchor.ctx !== ct) anchor = { ctx: ct, perf: now };
  const smooth = anchor.ctx + Math.min(0.06, (now - anchor.perf) / 1000);
  return (smooth - p.ctxStart) * 1000 - p.minus;
}

/**
 * O som reage ao jogo:
 * - miss: a música fica abafada por um instante (como guitarra que falhou);
 * - scratch: o disco "volta e vai" (a velocidade cai e sobe na mesma medida, então a música não
 *   sai do tempo);
 * - drop / dropOff: grave reforçado enquanto dura o DROP.
 */
export function songReact(kind: "miss" | "scratch" | "drop" | "dropOff") {
  const p = playing;
  if (!p || !ctx) return;
  const t = ctx.currentTime;
  if (kind === "scratch") {
    if (t < p.wobbleUntil) return;
    const r = p.src.playbackRate;
    const step = 0.07;
    try {
      r.cancelScheduledValues(t);
      r.setValueAtTime(0.35, t);
      r.setValueAtTime(1.65, t + step);
      r.setValueAtTime(1, t + 2 * step);
      p.wobbleUntil = t + 2 * step + 0.01;
    } catch {
      /* nó já parado */
    }
    return;
  }
  if (kind === "drop" || kind === "dropOff") {
    p.shelf.gain.cancelScheduledValues(t);
    p.shelf.gain.setTargetAtTime(kind === "drop" ? 9 : 0, t, 0.08);
    return;
  }
  const f = p.filter.frequency;
  try {
    f.cancelScheduledValues(t);
    f.setValueAtTime(Math.min(f.value, 20000), t);
    f.exponentialRampToValueAtTime(650, t + 0.03);
    f.setValueAtTime(650, t + 0.25);
    f.exponentialRampToValueAtTime(20000, t + 0.9);
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(0.7, t + 0.03);
    p.gain.gain.linearRampToValueAtTime(1, t + 0.9);
  } catch {
    /* nó já parado */
  }
}

/** Para a música com um fade curto. */
export function stopSong(fadeMs = 400) {
  const p = playing;
  playing = null;
  if (!p || !ctx) return;
  const t = ctx.currentTime;
  try {
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1000);
    p.src.stop(t + fadeMs / 1000 + 0.02);
  } catch {
    /* já tinha parado */
  }
}

/** Abre um arquivo para a Mesa de DJ: o som e o andamento (para loops e efeitos caírem na batida). */
export async function loadForDj(file: File, onProgress?: (p: number) => void): Promise<{ buffer: AudioBuffer; bpm: number; offsetMs: number; name: string }> {
  const ac = hostAudio();
  const buffer = await ac.decodeAudioData(await file.arrayBuffer());
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const { data, rate } = mixDown(channels, buffer.sampleRate);
  const a = await analyzeAudio(data, rate, "medio", onProgress);
  return { buffer, bpm: a.bpm || 120, offsetMs: a.beatOffset, name: songNameFromFile(file.name) };
}
