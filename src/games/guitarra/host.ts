import type { GuitarLevel } from "@/engine/guitarra";
import { analyzeAudio, mixDown, songNameFromFile, type SongAnalysis } from "./analyze";

/**
 * Som da "Sua música" no aparelho de quem comanda a sala. Fica fora do React de propósito:
 * a música escolhida precisa sobreviver às trocas de tela entre "escolher" e "tocar".
 * Nada daqui vai para a rede; para a sala só vão as notas (analyze.ts).
 */

let ctx: AudioContext | null = null;
let ready: { key: string; buffer: AudioBuffer } | null = null;
let playing: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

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

/**
 * Toca a música para que o começo dela saia da caixa exatamente em `startAt` (relógio da sala).
 * Se a hora já passou (a tela recarregou no meio), entra no ponto certo da música.
 */
export function playSong(key: string, startAt: number, serverNow: () => number, maxMs: number): boolean {
  stopSong(0);
  if (!ctx || !ready || ready.key !== key) return false;
  const ac = ctx;
  const src = ac.createBufferSource();
  src.buffer = ready.buffer;
  const gain = ac.createGain();
  src.connect(gain).connect(ac.destination);
  const latency = ((ac as AudioContext & { outputLatency?: number }).outputLatency || ac.baseLatency || 0) * 1000 + speakerDelay();
  const delay = (startAt - serverNow() - latency) / 1000;
  const limit = maxMs / 1000;
  if (delay >= 0) src.start(ac.currentTime + delay, 0, limit);
  else if (-delay < Math.min(limit, ready.buffer.duration)) src.start(0, -delay, limit + delay);
  else return false;
  playing = { src, gain };
  return true;
}

/** Para a música com um fade curto. */
export function stopSong(fadeMs = 400) {
  const p = playing;
  playing = null;
  if (!p || !ctx) return;
  const t = ctx.currentTime;
  try {
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(0, t + fadeMs / 1000);
    p.src.stop(t + fadeMs / 1000 + 0.02);
  } catch {
    /* já tinha parado */
  }
}
