import type { GuitarLevel } from "@/engine/guitarra";

/**
 * "Sua música" do Duelo de guitarra: ouve um arquivo de áudio e cria as notas da pista.
 *
 * Roda inteiro no aparelho de quem escolheu a música (o áudio nunca sai de lá):
 * 1. junta os canais e reduz a taxa para ~11 kHz (basta para achar batidas);
 * 2. mede, a cada 11 ms, quanto o espectro "cresceu" (fluxo espectral): pancadas de bateria,
 *    palhetadas e acordes aparecem como picos;
 * 3. escolhe os picos mais fortes, com uma folga mínima entre eles que depende da dificuldade;
 * 4. acha o andamento pela autocorrelação dos picos e encaixa as notas na grade quando estão perto;
 * 5. escolhe a trilha pelo "brilho" do som no pico (grave à esquerda, agudo à direita).
 * O resultado não são os riffs de verdade, mas segue o ritmo da música.
 */

export interface SongAnalysis {
  notes: { t: number; lane: number }[];
  bpm: number;
  beatOffset: number;
  durationMs: number;
}

const TARGET_RATE = 11025;
const N = 512;
const HOP = 128;
const LANES = 4;
const MAX_MS = 8 * 60_000;
const MAX_NOTES = 3000;
/** Atraso entre o começo real de uma batida e o pico que a análise enxerga. */
const ONSET_LAG_MS = (rate: number) => ((N / rate) * 1000 * 3) / 4;
const DENSITY: Record<GuitarLevel, { perSec: number; gapMs: number; snap: number }> = {
  facil: { perSec: 1.3, gapMs: 330, snap: 2 },
  medio: { perSec: 2.3, gapMs: 190, snap: 2 },
  dificil: { perSec: 3.6, gapMs: 120, snap: 4 },
};

/** Junta os canais num só e reduz a taxa (média de blocos), para a análise ficar leve. */
export function mixDown(channels: readonly Float32Array[], sampleRate: number): { data: Float32Array; rate: number } {
  const f = Math.max(1, Math.round(sampleRate / TARGET_RATE));
  const len = Math.floor((channels[0]?.length ?? 0) / f);
  const data = new Float32Array(len);
  const k = 1 / (f * Math.max(1, channels.length));
  for (const ch of channels) {
    for (let i = 0, j = 0; i < len; i++) {
      let sum = 0;
      for (let q = 0; q < f; q++) sum += ch[j++]!;
      data[i]! += sum * k;
    }
  }
  return { data, rate: sampleRate / f };
}

/* FFT radix-2 (N fixo), com tabelas prontas. */
const LOG2N = Math.log2(N);
const REV = new Uint16Array(N);
for (let i = 0; i < N; i++) {
  let r = 0;
  for (let b = 0; b < LOG2N; b++) r |= ((i >> b) & 1) << (LOG2N - 1 - b);
  REV[i] = r;
}
const COS = new Float32Array(N / 2);
const SIN = new Float32Array(N / 2);
for (let i = 0; i < N / 2; i++) {
  COS[i] = Math.cos((2 * Math.PI * i) / N);
  SIN[i] = -Math.sin((2 * Math.PI * i) / N);
}
const HANN = new Float32Array(N);
for (let i = 0; i < N; i++) HANN[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));

function fft(re: Float32Array, im: Float32Array) {
  for (let i = 0; i < N; i++) {
    const j = REV[i]!;
    if (j > i) {
      const t = re[i]!;
      re[i] = re[j]!;
      re[j] = t;
    }
  }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1;
    const step = N / size;
    for (let start = 0; start < N; start += size) {
      for (let k = 0; k < half; k++) {
        const c = COS[k * step]!;
        const s = SIN[k * step]!;
        const a = start + k;
        const b = a + half;
        const tr = re[b]! * c - im[b]! * s;
        const ti = re[b]! * s + im[b]! * c;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a]! += tr;
        im[a]! += ti;
      }
    }
  }
}

const pause = () => new Promise<void>((r) => setTimeout(r, 0));

/** Analisa o áudio (mono, já reduzido) e devolve as notas da pista. */
export async function analyzeAudio(data: Float32Array, rate: number, level: GuitarLevel, onProgress?: (p: number) => void): Promise<SongAnalysis> {
  const fullMs = (data.length / rate) * 1000;
  const durationMs = Math.round(Math.min(fullMs, MAX_MS));
  const usable = Math.min(data.length, Math.floor((durationMs / 1000) * rate));
  const frames = Math.max(0, Math.floor((usable - N) / HOP) + 1);
  const hopMs = (HOP / rate) * 1000;
  const flux = new Float32Array(frames);
  const bright = new Float32Array(frames);
  const re = new Float32Array(N);
  const im = new Float32Array(N);
  let prev = new Float32Array(N / 2);
  let cur = new Float32Array(N / 2);
  for (let f = 0; f < frames; f++) {
    const off = f * HOP;
    for (let i = 0; i < N; i++) {
      re[i] = data[off + i]! * HANN[i]!;
      im[i] = 0;
    }
    fft(re, im);
    let sum = 0;
    let weighted = 0;
    for (let k = 1; k < N / 2; k++) {
      const m = Math.log1p(100 * Math.hypot(re[k]!, im[k]!));
      cur[k] = m;
      const d = m - prev[k]!;
      if (d > 0) {
        sum += d;
        weighted += d * k;
      }
    }
    flux[f] = sum;
    bright[f] = sum > 0 ? weighted / sum : 0;
    const t = prev;
    prev = cur;
    cur = t;
    if (f % 3000 === 2999) {
      onProgress?.((f / frames) * 0.9);
      await pause();
    }
  }

  // Limiar que acompanha a música: média local (±190 ms) mais uma margem.
  const W = Math.max(4, Math.round(190 / hopMs));
  const pre = new Float64Array(frames + 1);
  for (let i = 0; i < frames; i++) pre[i + 1] = pre[i]! + flux[i]!;
  const localMean = (i: number) => {
    const a = Math.max(0, i - W);
    const b = Math.min(frames, i + W + 1);
    return (pre[b]! - pre[a]!) / Math.max(1, b - a);
  };
  let peakMax = 0;
  for (let i = 0; i < frames; i++) peakMax = Math.max(peakMax, flux[i]!);
  const env = new Float32Array(frames);
  const cands: { f: number; strength: number }[] = [];
  const R = 3;
  for (let i = 0; i < frames; i++) {
    const thr = localMean(i) * 1.25 + peakMax * 0.02;
    env[i] = Math.max(0, flux[i]! - localMean(i));
    if (flux[i]! <= thr) continue;
    let isPeak = true;
    for (let j = Math.max(0, i - R); j <= Math.min(frames - 1, i + R); j++) {
      if (flux[j]! > flux[i]! || (flux[j] === flux[i] && j < i)) {
        isPeak = false;
        break;
      }
    }
    if (isPeak) cands.push({ f: i, strength: flux[i]! - thr });
  }

  // Andamento: autocorrelação do envelope (até 90 s), de 70 a 180 batidas por minuto.
  const n = Math.min(frames, Math.round(90_000 / hopMs));
  const lMin = Math.max(2, Math.floor(60000 / 180 / hopMs));
  const lMax = Math.ceil(60000 / 70 / hopMs);
  const acf = new Float64Array(lMax + 2);
  let bestL = 0;
  let bestV = 0;
  for (let L = lMin; L <= lMax + 1 && L < n; L++) {
    let v = 0;
    for (let i = 0; i + L < n; i++) v += env[i]! * env[i + L]!;
    acf[L] = v;
  }
  for (let L = lMin; L <= lMax && L + 1 < n; L++) {
    const bpm = 60000 / (L * hopMs);
    // Leve preferência pelo andamento mais comum (perto de 120).
    const w = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    const v = acf[L]! * w;
    if (v > bestV) {
      bestV = v;
      bestL = L;
    }
  }
  let bpm = 0;
  let beatOffset = 0;
  if (bestL > 0 && bestV > 0) {
    const a = acf[bestL - 1] ?? 0;
    const b = acf[bestL]!;
    const c = acf[bestL + 1] ?? 0;
    const den = a - 2 * b + c;
    const L = bestL + (den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0);
    bpm = Math.round((60000 / (L * hopMs)) * 10) / 10;
    let bestPhase = 0;
    let bestScore = -1;
    for (let ph = 0; ph < L; ph++) {
      let sc = 0;
      for (let k = ph; k < n; k += L) sc += env[Math.round(k)] ?? 0;
      if (sc > bestScore) {
        bestScore = sc;
        bestPhase = ph;
      }
    }
    beatOffset = Math.round(bestPhase * hopMs + ONSET_LAG_MS(rate));
  }
  onProgress?.(0.95);

  // Escolhe os picos mais fortes respeitando a folga mínima entre notas.
  const D = DENSITY[level];
  const target = Math.min(MAX_NOTES, Math.round((D.perSec * durationMs) / 1000));
  const gapF = Math.max(1, Math.round(D.gapMs / hopMs));
  const taken = new Uint8Array(frames);
  const chosen: { f: number; strength: number }[] = [];
  const ranked = [...cands].sort((x, y) => y.strength - x.strength);
  // Picos fraquinhos (rabo de um som, chiado) não viram nota, mesmo que falte nota.
  const floor = (ranked[Math.floor(ranked.length * 0.1)]?.strength ?? 0) * 0.08;
  for (const c of ranked) {
    if (chosen.length >= target || c.strength < floor) break;
    if (taken[c.f]) continue;
    chosen.push(c);
    for (let j = Math.max(0, c.f - gapF + 1); j < Math.min(frames, c.f + gapF); j++) taken[j] = 1;
  }
  chosen.sort((x, y) => x.f - y.f);

  // Encaixa na grade do andamento quando a nota já está perto (fica mais "musical").
  const beatMs = bpm > 0 ? 60000 / bpm : 0;
  const grid = beatMs / D.snap;
  const timed = chosen
    .map((c) => {
      // O pico do fluxo aparece quando o ataque já entrou na janela (medido com batidas sintéticas).
      let t = c.f * hopMs + ONSET_LAG_MS(rate);
      if (grid > 0) {
        const g = beatOffset + Math.round((t - beatOffset) / grid) * grid;
        if (Math.abs(g - t) < 20) t = g;
      }
      return { t: Math.round(t), f: c.f, strength: c.strength };
    })
    .filter((c) => c.t >= 800 && c.t <= durationMs - 200);

  // Trilha pelo brilho: divide os picos escolhidos em quatro faixas iguais.
  const order = timed.map((c) => bright[c.f]!).sort((a, b) => a - b);
  const laneOf = (v: number) => {
    let lo = 0;
    let hi = order.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (order[mid]! < v) lo = mid + 1;
      else hi = mid;
    }
    return Math.min(LANES - 1, Math.floor((lo / Math.max(1, order.length)) * LANES));
  };
  const strongCut = level === "dificil" ? [...timed].map((c) => c.strength).sort((a, b) => b - a)[Math.floor(timed.length * 0.08)] ?? Infinity : Infinity;
  const notes: { t: number; lane: number }[] = [];
  let lastT = -1;
  for (const c of timed) {
    if (c.t === lastT) continue;
    lastT = c.t;
    const lane = laneOf(bright[c.f]!);
    notes.push({ t: c.t, lane });
    if (c.strength > strongCut) notes.push({ t: c.t, lane: lane + 2 < LANES ? lane + 2 : lane - 2 });
  }
  onProgress?.(1);
  return { notes: notes.slice(0, MAX_NOTES), bpm: bpm >= 40 && bpm <= 240 ? bpm : 0, beatOffset: bpm >= 40 ? Math.min(5000, beatOffset) : 0, durationMs };
}

/** Nome da música a partir do arquivo: sem extensão, sem sublinhados. */
export function songNameFromFile(file: string): string {
  const base = file.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return (base || "Música da turma").slice(0, 80);
}
