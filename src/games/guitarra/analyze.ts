import type { GuitarLevel } from "@/engine/guitarra";

/**
 * "Sua música" do Duelo de guitarra: ouve um arquivo de áudio e cria as notas da pista.
 *
 * Roda inteiro no aparelho de quem escolheu a música (o áudio nunca sai de lá):
 * 1. junta os canais e reduz a taxa para ~11 kHz (basta para achar batidas);
 * 2. mede, a cada 11 ms, quanto o espectro "cresceu" (fluxo espectral): pancadas de bateria,
 *    palhetadas e acordes aparecem como picos;
 * 3. acha o andamento (autocorrelação) e depois segue as batidas uma a uma (programação dinâmica),
 *    para acompanhar músicas tocadas ao vivo, que aceleram e freiam;
 * 4. escolhe os picos mais fortes, com preferência pelos que caem na batida, mais notas nas partes
 *    agitadas (refrão) e menos nas calmas, e encaixa cada nota na grade das batidas;
 * 5. estima a altura do som em cada nota e põe a trilha seguindo a melodia: subiu, vai para a
 *    direita; desceu, para a esquerda; repetiu, fica na mesma.
 * O resultado não são os riffs de verdade, mas segue o ritmo e o desenho da música.
 */

export interface SongAnalysis {
  notes: { t: number; lane: number; len?: number; scratch?: boolean }[];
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

/* FFT radix-2 com tabelas prontas, para dois tamanhos: 512 (batidas) e 2048 (altura do som). */
function makeFft(n: number) {
  const bits = Math.log2(n);
  const rev = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float32Array(n / 2);
  const sin = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = -Math.sin((2 * Math.PI * i) / n);
  }
  const hann = new Float32Array(n);
  for (let i = 0; i < n; i++) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  const run = (re: Float32Array, im: Float32Array) => {
    for (let i = 0; i < n; i++) {
      const j = rev[i]!;
      if (j > i) {
        const t = re[i]!;
        re[i] = re[j]!;
        re[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let k = 0; k < half; k++) {
          const c = cos[k * step]!;
          const s = sin[k * step]!;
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
  };
  return { run, hann };
}
const FFT = makeFft(N);
const HANN = FFT.hann;
const fft = FFT.run;

/** Altura do som (em semitons MIDI) logo depois do ataque, por soma de harmônicos. */
const PN = 2048;
const PFFT = makeFft(PN);
const pRe = new Float32Array(PN);
const pIm = new Float32Array(PN);
const pmag = new Float32Array(PN / 2);
function pitchAt(data: Float32Array, rate: number, start: number): number {
  for (let i = 0; i < PN; i++) {
    pRe[i] = (data[start + i] ?? 0) * PFFT.hann[i]!;
    pIm[i] = 0;
  }
  PFFT.run(pRe, pIm);
  for (let k = 0; k < PN / 2; k++) pmag[k] = Math.hypot(pRe[k]!, pIm[k]!);
  const binHz = rate / PN;
  const kMin = Math.max(2, Math.ceil(70 / binHz));
  const kMax = Math.min(Math.floor(PN / 6) - 1, Math.floor(1100 / binHz));
  let best = 0;
  let bk = 0;
  for (let k = kMin; k <= kMax; k++) {
    const v = pmag[k]! + 0.7 * pmag[2 * k]! + 0.5 * pmag[3 * k]!;
    if (v > best) {
      best = v;
      bk = k;
    }
  }
  if (bk === 0) return 60;
  const a = pmag[bk - 1]!;
  const b = pmag[bk]!;
  const c = pmag[bk + 1]!;
  const den = a - 2 * b + c;
  const k = bk + (den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0);
  return 69 + 12 * Math.log2((k * binHz) / 440);
}

/**
 * Segue as batidas (Ellis, 2007): cada batida ganha pela força do pico e perde se a distância
 * para a anterior foge do andamento. Devolve os quadros das batidas, em ordem.
 */
function trackBeats(env: Float32Array, period: number): number[] {
  const n = env.length;
  let sum = 0;
  let sq = 0;
  for (let i = 0; i < n; i++) {
    sum += env[i]!;
    sq += env[i]! * env[i]!;
  }
  const sd = Math.sqrt(Math.max(1e-12, sq / Math.max(1, n) - (sum / Math.max(1, n)) ** 2));
  const lo = Math.max(1, Math.round(period / 2));
  const hi = Math.round(period * 2);
  const cost = new Float32Array(hi + 1);
  for (let d = lo; d <= hi; d++) cost[d] = 100 * Math.log(d / period) ** 2;
  const score = new Float32Array(n);
  const back = new Int32Array(n).fill(-1);
  for (let t = 0; t < n; t++) {
    let best = 0;
    let bi = -1;
    for (let d = lo; d <= hi && d <= t; d++) {
      const v = score[t - d]! - cost[d]!;
      if (v > best) {
        best = v;
        bi = t - d;
      }
    }
    score[t] = env[t]! / sd + best;
    back[t] = bi;
  }
  let end = -1;
  let top = -Infinity;
  for (let t = Math.max(0, n - hi); t < n; t++) {
    if (score[t]! > top) {
      top = score[t]!;
      end = t;
    }
  }
  const beats: number[] = [];
  for (let t = end; t >= 0; t = back[t]!) beats.push(t);
  return beats.reverse();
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
  /** Quanto do "crescimento" do som veio do grave (bumbo) e do agudo (chimbal). */
  const lowShare = new Float32Array(frames);
  const highShare = new Float32Array(frames);
  const kLow = Math.round((200 / rate) * N);
  const kHigh = Math.round((3500 / rate) * N);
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
    let low = 0;
    let high = 0;
    for (let k = 1; k < N / 2; k++) {
      const m = Math.log1p(100 * Math.hypot(re[k]!, im[k]!));
      cur[k] = m;
      const d = m - prev[k]!;
      if (d > 0) {
        sum += d;
        if (k <= kLow) low += d;
        else if (k >= kHigh) high += d;
      }
    }
    flux[f] = sum;
    lowShare[f] = sum > 0 ? low / sum : 0;
    highShare[f] = sum > 0 ? high / sum : 0;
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
  const lag = ONSET_LAG_MS(rate);
  // Batidas uma a uma, seguindo o andamento achado (acompanha música que acelera ou freia).
  let beats: number[] = [];
  if (bestL > 0 && bestV > 0) {
    const a = acf[bestL - 1] ?? 0;
    const b = acf[bestL]!;
    const c = acf[bestL + 1] ?? 0;
    const den = a - 2 * b + c;
    const L = bestL + (den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0);
    beats = trackBeats(env, L).map((f) => f * hopMs + lag);
  }
  onProgress?.(0.93);
  // Andamento e começo para as linhas da pista: a reta que melhor passa pelas batidas.
  let bpm = 0;
  let beatOffset = 0;
  if (beats.length >= 8) {
    const m = beats.length;
    const mx = (m - 1) / 2;
    const my = beats.reduce((x, y) => x + y, 0) / m;
    let sxy = 0;
    let sxx = 0;
    beats.forEach((t, k) => {
      sxy += (k - mx) * (t - my);
      sxx += (k - mx) ** 2;
    });
    const beatMs = sxy / sxx;
    const first = my - beatMs * mx;
    bpm = Math.round((60000 / beatMs) * 10) / 10;
    beatOffset = Math.round(((first % beatMs) + beatMs) % beatMs);
  }

  // Grade: onde a nota cai em relação às batidas vizinhas (fora delas, vale o andamento médio).
  const avgBeat = bpm > 0 ? 60000 / bpm : 0;
  const gridOf = (t: number) => {
    if (!beats.length || !avgBeat) return null;
    let lo = 0;
    let hi = beats.length - 1;
    if (t < beats[0]! || t >= beats[hi]!) {
      const base = t < beats[0]! ? beats[0]! : beats[hi]!;
      const k = Math.floor((t - base) / avgBeat);
      return { start: base + k * avgBeat, len: avgBeat };
    }
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (beats[mid]! <= t) lo = mid;
      else hi = mid;
    }
    return { start: beats[lo]!, len: beats[lo + 1]! - beats[lo]! };
  };
  /** Distância (ms) até a divisão mais próxima da batida em `q` partes, e o ponto da grade. */
  const near = (t: number, q: number) => {
    const g = gridOf(t);
    if (!g) return { d: Infinity, at: t };
    const step = g.len / q;
    const at = g.start + Math.round((t - g.start) / step) * step;
    return { d: Math.abs(at - t), at };
  };

  // Peso de cada pico: na batida vale mais; no Fácil, quase só batida e meia batida.
  const D = DENSITY[level];
  const weighted = cands.map((c) => {
    const t = c.f * hopMs + lag;
    let w = 0.7;
    if (near(t, 1).d <= 35) w = level === "facil" ? 1.9 : 1.6;
    else if (near(t, 2).d <= 30) w = 1.25;
    else if (near(t, 4).d <= 25) w = level === "facil" ? 0.35 : 1;
    else if (level === "facil") w = 0.2;
    // Bumbo e caixa mandam no ritmo; chimbal sozinho vale menos (senão vira metralhadora).
    const band = highShare[c.f]! > 0.55 ? 0.55 : lowShare[c.f]! > 0.12 ? 1.25 : 1;
    return { ...c, t, w: c.strength * (beats.length ? w : 1) * band };
  });

  // Mais notas onde a música está agitada, menos nas partes calmas (janelas de 8 s).
  const target = Math.min(MAX_NOTES, Math.round((D.perSec * durationMs) / 1000));
  const winF = Math.max(1, Math.round(8000 / hopMs));
  const nWin = Math.max(1, Math.ceil(frames / winF));
  const energy = new Float64Array(nWin);
  for (let i = 0; i < frames; i++) energy[Math.floor(i / winF)]! += env[i]!;
  const meanE = energy.reduce((x, y) => x + y, 0) / nWin || 1;
  const share = Array.from(energy, (e) => Math.max(0.25, Math.min(2.2, e / meanE)) ** 0.8);
  const shareSum = share.reduce((x, y) => x + y, 0) || 1;
  const gapF = Math.max(1, Math.round(D.gapMs / hopMs));
  const taken = new Uint8Array(frames);
  const ranked = [...weighted].sort((x, y) => y.strength - x.strength);
  // Picos fraquinhos (rabo de um som, chiado) não viram nota, mesmo que falte nota.
  const floor = (ranked[Math.floor(ranked.length * 0.1)]?.strength ?? 0) * 0.08;
  const byWin: (typeof weighted)[] = Array.from({ length: nWin }, () => []);
  for (const c of weighted) if (c.strength >= floor) byWin[Math.min(nWin - 1, Math.floor(c.f / winF))]!.push(c);
  const chosen: typeof weighted = [];
  byWin.forEach((list, w) => {
    const budget = Math.round((target * share[w]!) / shareSum);
    list.sort((x, y) => y.w - x.w);
    let got = 0;
    for (const c of list) {
      if (got >= budget) break;
      if (taken[c.f]) continue;
      chosen.push(c);
      got++;
      for (let j = Math.max(0, c.f - gapF + 1); j < Math.min(frames, c.f + gapF); j++) taken[j] = 1;
    }
  });
  chosen.sort((x, y) => x.f - y.f);
  onProgress?.(0.96);

  // Volume em blocos de 10 ms: serve para achar o ataque exato, as notas longas e o refrão.
  const blk = Math.max(1, Math.round(rate / 100));
  const nBlk = Math.floor(usable / blk);
  const rms = new Float32Array(nBlk);
  for (let k = 0; k < nBlk; k++) {
    let e = 0;
    for (let i = k * blk; i < (k + 1) * blk; i++) e += data[i]! * data[i]!;
    rms[k] = Math.sqrt(e / blk);
  }
  const rmsAt = (ms: number) => rms[Math.max(0, Math.min(nBlk - 1, Math.floor(ms / 10)))] ?? 0;
  const rmsMean = (from: number, to: number) => {
    const a = Math.max(0, Math.floor(from / 10));
    const b = Math.min(nBlk, Math.ceil(to / 10));
    let sum = 0;
    for (let k = a; k < b; k++) sum += rms[k]!;
    return b > a ? sum / (b - a) : 0;
  };

  /**
   * Ataque exato (resolução de ~0,7 ms): contorno do volume (maior amplitude nos últimos ~4,4 ms)
   * e o instante em que ele passa da metade do caminho entre o "antes" e o pico da nota.
   */
  const BL = 8;
  const attackNear = (est: number) => {
    const a = Math.max(0, Math.floor(((est - 50) / 1000) * rate));
    const b = Math.min(usable, Math.floor(((est + 45) / 1000) * rate));
    const n = Math.floor((b - a) / BL);
    if (n < 12) return est;
    const peakBlk = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      let m = 0;
      for (let i = a + k * BL; i < a + (k + 1) * BL; i++) m = Math.max(m, Math.abs(data[i]!));
      peakBlk[k] = m;
    }
    const envl = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      let m = 0;
      for (let j = Math.max(0, k - 5); j <= k; j++) m = Math.max(m, peakBlk[j]!);
      envl[k] = m;
    }
    const msToK = (ms: number) => Math.max(0, Math.min(n - 1, Math.round((((ms / 1000) * rate - a) / BL))));
    let peakK = msToK(est - 10);
    for (let k = peakK; k <= msToK(est + 40); k++) if (envl[k]! > envl[peakK]!) peakK = k;
    let baseK = msToK(est - 45);
    for (let k = baseK; k < peakK; k++) if (envl[k]! < envl[baseK]!) baseK = k;
    const base = envl[baseK]!;
    const peak = envl[peakK]!;
    if (peak <= base * 1.15) return est;
    const half = base + 0.5 * (peak - base);
    for (let k = baseK; k <= peakK; k++) if (envl[k]! >= half) return ((a + k * BL + BL / 2) / rate) * 1000;
    return est;
  };

  // Hora certa de cada nota: o ataque de verdade (a grade só serviu para escolher as notas).
  const timed: { t: number; f: number; strength: number }[] = [];
  for (const c of chosen) {
    const t = Math.round(attackNear(c.t));
    if (t < 800 || t > durationMs - 200 || (timed.length && t - timed[timed.length - 1]!.t < D.gapMs * 0.6)) continue;
    timed.push({ t, f: c.f, strength: c.strength });
  }
  // Trilha pela melodia: altura do som de cada nota comparada com as vizinhas.
  const pitch = timed.map((c) => pitchAt(data, rate, c.f * HOP + N / 2));
  const lanes: number[] = [];
  pitch.forEach((p, i) => {
    const prev = i > 0 ? pitch[i - 1]! : null;
    const prevLane = lanes[i - 1] ?? 1;
    if (prev !== null && Math.abs(p - prev) < 0.6) {
      lanes.push(prevLane);
      return;
    }
    const a = Math.max(0, i - 6);
    const b = Math.min(pitch.length, i + 7);
    let below = 0;
    // Nota "igual" (menos de meio tom) conta meio: senão a mesma nota cai em trilhas diferentes.
    for (let j = a; j < b; j++) if (j !== i) below += pitch[j]! < p - 0.5 ? 1 : Math.abs(pitch[j]! - p) <= 0.5 ? 0.5 : 0;
    let lane = Math.min(LANES - 1, Math.floor((below / Math.max(1, b - a - 1)) * LANES));
    // Subiu ou desceu de verdade, mas caiu na mesma trilha: anda uma para o lado certo.
    if (prev !== null && i > 0 && lane === prevLane && Math.abs(p - prev) >= 1) {
      const dir = p > prev ? 1 : -1;
      lane = lane + dir >= 0 && lane + dir < LANES ? lane + dir : lane - dir;
    }
    lanes.push(lane);
  });

  // Scratch: na virada para uma parte mais forte (entrada do refrão, o "drop" da música) e,
  // se a música passar muito tempo sem nenhuma, na batida mais forte do trecho.
  const scratchAt = new Set<number>();
  const minScratchGap = level === "facil" ? 14_000 : 8000;
  const lastScratchBefore = (t: number) => {
    let last = -Infinity;
    for (const i of scratchAt) if (timed[i]!.t <= t && timed[i]!.t > last) last = timed[i]!.t;
    return last;
  };
  const envMean = (from: number, to: number) => {
    const a = Math.max(0, Math.floor((from - lag) / hopMs));
    const b = Math.min(frames, Math.ceil((to - lag) / hopMs));
    let sum = 0;
    for (let k = a; k < b; k++) sum += env[k]!;
    return b > a ? sum / (b - a) : 0;
  };
  const strengths = timed.map((c) => c.strength).sort((a, b) => b - a);
  const strong = strengths[Math.floor(strengths.length * 0.35)] ?? 0;
  timed.forEach((c, i) => {
    if (c.t < 3000 || c.strength < strong) return;
    // Mais alto ou muito mais batidas depois do que antes: começou uma parte forte.
    const louder = rmsMean(c.t, c.t + 2500) > rmsMean(c.t - 2500, c.t - 100) * 1.6;
    const busier = envMean(c.t, c.t + 2500) > envMean(c.t - 2500, c.t - 100) * 2;
    if ((louder || busier) && c.t - lastScratchBefore(c.t) >= minScratchGap) scratchAt.add(i);
  });
  const every = level === "facil" ? 30_000 : 20_000;
  for (let from = 4000; from < durationMs - 4000; from += every) {
    const to = from + every;
    if ([...scratchAt].some((i) => timed[i]!.t >= from && timed[i]!.t < to)) continue;
    let pick = -1;
    timed.forEach((c, i) => {
      if (c.t < from || c.t >= to || near(c.t, 1).d > 35) return;
      if (pick < 0 || c.strength > timed[pick]!.strength) pick = i;
    });
    if (pick >= 0) scratchAt.add(pick);
  }

  // Notas longas: o som continua forte depois do ataque e há espaço até a próxima nota.
  const holdMin = level === "facil" ? 550 : level === "medio" ? 450 : 400;
  const holdLen: number[] = timed.map((c, i) => {
    if (scratchAt.has(i)) return 0;
    const next = timed[i + 1]?.t ?? durationMs;
    if (next - c.t < holdMin + 200) return 0;
    let ref = 0;
    for (let ms = c.t; ms < c.t + 60; ms += 10) ref = Math.max(ref, rmsAt(ms));
    let end = c.t + 60;
    while (end < next - 160 && rmsAt(end) >= ref * 0.45) end += 10;
    const len = Math.min(4000, end - c.t);
    return len >= holdMin ? len : 0;
  });
  // No máximo uma nota longa a cada cinco: ficam as mais compridas.
  const maxHolds = Math.ceil(timed.length / 5);
  const keepHold = new Set(
    holdLen
      .map((len, i) => ({ len, i }))
      .filter((h) => h.len > 0)
      .sort((x, y) => y.len - x.len)
      .slice(0, maxHolds)
      .map((h) => h.i),
  );

  const strongCut = level === "dificil" ? [...timed].map((c) => c.strength).sort((a, b) => b - a)[Math.floor(timed.length * 0.08)] ?? Infinity : Infinity;
  const notes: SongAnalysis["notes"] = [];
  timed.forEach((c, i) => {
    const lane = lanes[i]!;
    if (scratchAt.has(i)) {
      notes.push({ t: c.t, lane: 0, scratch: true });
      return;
    }
    // Perto de um scratch não tem nota: a mão está ocupada arrastando.
    if ([...scratchAt].some((k) => Math.abs(timed[k]!.t - c.t) < 260)) return;
    notes.push(keepHold.has(i) ? { t: c.t, lane, len: Math.round(holdLen[i]! / 10) * 10 } : { t: c.t, lane });
    if (c.strength > strongCut && !keepHold.has(i)) notes.push({ t: c.t, lane: lane + 2 < LANES ? lane + 2 : lane - 2 });
  });
  onProgress?.(1);
  return { notes: notes.slice(0, MAX_NOTES), bpm: bpm >= 40 && bpm <= 240 ? bpm : 0, beatOffset: bpm >= 40 && bpm <= 240 ? Math.min(5000, beatOffset) : 0, durationMs };
}

/** Nome da música a partir do arquivo: sem extensão, sem sublinhados. */
export function songNameFromFile(file: string): string {
  const base = file.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return (base || "Música da turma").slice(0, 80);
}
