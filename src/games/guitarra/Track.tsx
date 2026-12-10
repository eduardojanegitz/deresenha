"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { GUITAR_DROP, GUITAR_GOOD_MS, GUITAR_LANES, GUITAR_PERFECT_MS, GUITAR_POINTS, guitarMult, type GuitarChart, type GuitarLevel } from "@/engine/guitarra";
import { useSound } from "@/ui/sound";

/* Pista do Duelo de guitarra: notas caindo, julgamento das batidas, banda sintetizada e botões.
   Usada na sala (RitmoRooms.tsx) e no modo sozinho (GuitarraGame.tsx). Quem usa decide de onde
   vem o relógio (songNow: ms desde o começo da música) e o que fazer com o placar. */

export const LANE = [
  { c: "#43c59e", d: "#24a07b", name: "verde" },
  { c: "#ff6f91", d: "#d94a70", name: "rosa" },
  { c: "#ffc23d", d: "#d99a12", name: "amarela" },
  { c: "#6ec1ff", d: "#3e97da", name: "azul" },
];
export const KEY_LANE: Record<string, number> = { d: 0, f: 1, j: 2, k: 3, "1": 0, "2": 1, "3": 2, "4": 3, arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3 };
export const KEY_LABEL = ["D", "F", "J", "K"];
/** Energia ganha por jogada (1 = DROP pronto). */
const ENERGY = { perfect: 0.035, good: 0.02, scratch: 0.12, hold: 0.06 } as const;
/** Quanto tempo antes a nota aparece no topo da pista (ms). */
export const LOOKAHEAD = { facil: 1800, medio: 1500, dificil: 1250 } as const;
export const LEVEL_NAME = { facil: "Fácil", medio: "Médio", dificil: "Pesado" } as const;

/** Banda de bolso: bateria, baixo e guitarra distorcida, tudo sintetizado na hora (sem arquivos). */
export class Band {
  ac: AudioContext;
  out: GainNode;
  /** Reforço de grave ligado no DROP. */
  shelf: BiquadFilterNode;
  noise: AudioBuffer;
  curve: Float32Array<ArrayBuffer>;
  constructor() {
    this.ac = new AudioContext();
    const comp = this.ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.out = this.ac.createGain();
    this.out.gain.value = 0.85;
    this.shelf = this.ac.createBiquadFilter();
    this.shelf.type = "lowshelf";
    this.shelf.frequency.value = 140;
    this.shelf.gain.value = 0;
    this.out.connect(this.shelf).connect(comp).connect(this.ac.destination);
    const len = this.ac.sampleRate;
    this.noise = this.ac.createBuffer(1, len, len);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      this.curve[i] = ((1 + 30) * x) / (1 + 30 * Math.abs(x));
    }
  }
  resume() {
    if (this.ac.state === "suspended") void this.ac.resume();
  }
  setMuted(m: boolean) {
    this.out.gain.value = m ? 0 : 0.85;
  }
  private env(t: number, peak: number, dur: number) {
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    return g;
  }
  private noiseHit(t: number, type: BiquadFilterType, freq: number, peak: number, dur: number) {
    const src = this.ac.createBufferSource();
    src.buffer = this.noise;
    const f = this.ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    src.connect(f).connect(this.env(t, peak, dur));
    src.start(t);
    src.stop(t + dur + 0.02);
  }
  kick(t: number) {
    const o = this.ac.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    o.connect(this.env(t, 0.9, 0.22));
    o.start(t);
    o.stop(t + 0.25);
  }
  snare(t: number) {
    this.noiseHit(t, "bandpass", 1800, 0.45, 0.16);
    const o = this.ac.createOscillator();
    o.type = "triangle";
    o.frequency.value = 190;
    o.connect(this.env(t, 0.25, 0.08));
    o.start(t);
    o.stop(t + 0.1);
  }
  hat(t: number, accent = false) {
    this.noiseHit(t, "highpass", 7500, accent ? 0.22 : 0.11, accent ? 0.06 : 0.035);
  }
  bass(t: number, semis: number, dur: number) {
    const o = this.ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = 55 * 2 ** (semis / 12);
    const f = this.ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 420;
    o.connect(f).connect(this.env(t, 0.32, dur));
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  lead(t: number, semis: number, perfect: boolean) {
    const freq = 220 * 2 ** (semis / 12);
    const shaper = this.ac.createWaveShaper();
    shaper.curve = this.curve;
    const f = this.ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = perfect ? 3400 : 2200;
    const pre = this.ac.createGain();
    pre.gain.value = 0.5;
    pre.connect(shaper).connect(f).connect(this.env(t, 0.2, 0.5));
    for (const cents of [-8, 8]) {
      const o = this.ac.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = freq;
      o.detune.value = cents;
      o.connect(pre);
      o.start(t);
      o.stop(t + 0.55);
    }
    // Quinta por baixo: o "power chord" que todo mundo reconhece.
    const p = this.ac.createOscillator();
    p.type = "square";
    p.frequency.value = freq * 1.5;
    const pg = this.ac.createGain();
    pg.gain.value = 0.25;
    p.connect(pg).connect(pre);
    p.start(t);
    p.stop(t + 0.55);
  }
  clunk(t: number) {
    const o = this.ac.createOscillator();
    o.type = "square";
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    const f = this.ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 600;
    o.connect(f).connect(this.env(t, 0.18, 0.14));
    o.start(t);
    o.stop(t + 0.16);
  }
  /** Scratch de toca-discos: chiado que sobe e desce de altura (o "wiki-wiki"). */
  scratch(t: number, good = true) {
    const src = this.ac.createBufferSource();
    src.buffer = this.noise;
    const f = this.ac.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 6;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(good ? 2600 : 1400, t + 0.07);
    f.frequency.exponentialRampToValueAtTime(380, t + 0.15);
    f.frequency.exponentialRampToValueAtTime(good ? 2200 : 1000, t + 0.22);
    src.connect(f).connect(this.env(t, 0.75, 0.26));
    src.start(t);
    src.stop(t + 0.3);
  }
  /** Explosão do DROP: grave que despenca mais um prato. */
  impact(t: number) {
    const o = this.ac.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 0.7);
    o.connect(this.env(t, 1, 0.8));
    o.start(t);
    o.stop(t + 0.85);
    this.noiseHit(t, "highpass", 3000, 0.35, 0.9);
  }
  /** Subida antes do DROP (chiado que vai ficando agudo). */
  riser(t: number, dur: number) {
    const src = this.ac.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = this.ac.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 3;
    f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(6000, t + dur);
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.02);
    src.connect(f).connect(g).connect(this.out);
    src.start(t);
    src.stop(t + dur + 0.05);
  }
  setDrop(on: boolean) {
    const t = this.ac.currentTime;
    this.shelf.gain.cancelScheduledValues(t);
    this.shelf.gain.setTargetAtTime(on ? 8 : 0, t, 0.08);
  }
  close() {
    void this.ac.close();
  }
}

export type Stats = { score: number; combo: number; best: number; hits: number; perfect: number; misses: number };
export const zeroStats = (): Stats => ({ score: 0, combo: 0, best: 0, hits: 0, perfect: 0, misses: 0 });
export type Judge = { text: string; tone: "ok" | "bom" | "erro"; at: number };

export interface TrackOptions {
  /** Atraso da caixa (ms): a pista anda atrasada isso, para casar com o som que se ouve. */
  delayMs?: number;
  /** Uma nota foi perdida (passou ou apertou sem nota). */
  onMiss?: () => void;
  /** A pessoa fez um scratch (acertando ou não). */
  onScratch?: () => void;
  /** O DROP ligou ou desligou. */
  onDrop?: (on: boolean) => void;
  /** Teclas próprias (códigos de tecla, `e.code`): para dois jogadores no mesmo teclado. */
  keys?: { lanes: string[]; scratch: string; drop: string };
  /** Não toca bateria e baixo (no duo, só uma das pistas toca a banda). */
  noBand?: boolean;
}
export type TrackHud = { st: Stats; j: Judge | null; t: number; energy: number; dropLeft: number };

const outLatencyMs = (ac: AudioContext) => ((ac as AudioContext & { outputLatency?: number }).outputLatency || ac.baseLatency || 0) * 1000;

/**
 * Pista que anda sozinha: desenha, ouve toques e teclas, julga e toca a banda.
 * `rawNow` é a posição da música (ms); a pista desenha e julga com ela menos o atraso da caixa.
 */
export function useGuitarTrack(chart: GuitarChart, level: GuitarLevel, rawNow: () => number, options?: TrackOptions) {
  const { muted } = useSound();
  const opts = useRef(options);
  opts.current = options;
  const songNow = useCallback(() => rawNow() - (opts.current?.delayMs ?? 0), [rawNow]);
  /** Quanto cada acerto saiu da nota (ms, positivo = depois): serve para calibrar o atraso. */
  const offsets = useRef<number[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stats = useRef<Stats>(zeroStats());
  const judged = useRef<Uint8Array>(new Uint8Array(chart.notes.length));
  const missPtr = useRef(0);
  const flashes = useRef<number[]>([-1e9, -1e9, -1e9, -1e9]);
  const held = useRef<boolean[]>([false, false, false, false]);
  const rings = useRef<{ lane: number; at: number; perfect: boolean }[]>([]);
  const band = useRef<Band | null>(null);
  const judge = useRef<Judge | null>(null);
  const [hud, setHud] = useState<TrackHud>(() => ({ st: zeroStats(), j: null, t: songNow(), energy: 0, dropLeft: 0 }));
  /** Nota longa sendo segurada em cada trilha (-1 = nenhuma) e até onde já pagou pontos. */
  const holding = useRef<number[]>([-1, -1, -1, -1]);
  const holdPaid = useRef<number[]>([0, 0, 0, 0]);
  const holdFrac = useRef(0);
  const energy = useRef(0);
  const dropUntil = useRef(-1e9);
  const dropOn = useRef(false);
  const lastScratch = useRef(-1e9);
  const scratchFlash = useRef(-1e9);
  /** Multiplicador agora: sequência, e em dobro durante o DROP. */
  const multAt = (t: number) => guitarMult(stats.current.combo) * (t < dropUntil.current ? GUITAR_DROP.mult : 1);
  const gain = (amount: number, t: number) => {
    const before = energy.current;
    energy.current = Math.min(1, energy.current + amount);
    if (before < 1 && energy.current >= 1 && t >= dropUntil.current) {
      judge.current = { text: "DROP pronto!", tone: "bom", at: t };
      const b = band.current;
      b?.riser(b.ac.currentTime, 0.9);
    }
  };
  const version = useRef(0);

  // Áudio: nasce aqui (a pessoa já tocou na tela antes, no lobby), e some ao sair.
  useEffect(() => {
    try {
      band.current = new Band();
    } catch {
      band.current = null;
    }
    return () => band.current?.close();
  }, []);
  useEffect(() => band.current?.setMuted(muted), [muted]);

  // Bateria e baixo, agendados um pouquinho à frente no relógio do áudio. Na "Sua música" quem
  // toca é o arquivo, no aparelho de quem comanda; aqui fica só a pista.
  useEffect(() => {
    if (!chart.backing || opts.current?.noBand) return;
    const six = chart.stepMs;
    const ms = chart.measureSteps;
    const total = chart.measures * ms;
    let next = 0;
    const id = window.setInterval(() => {
      const b = band.current;
      if (!b || b.ac.state !== "running") return;
      // O som sai da caixa um pouco depois de agendado: agenda adiantado esse tanto.
      const t = rawNow() + outLatencyMs(b.ac);
      while (next < total && next * six < t + 220) {
        const at = next * six;
        if (at >= t - 30) {
          const when = b.ac.currentTime + Math.max(0, (at - t) / 1000);
          const m = Math.floor(next / ms);
          const slot = next % ms;
          const root = chart.roots[m * 2 + (slot >= ms / 2 ? 1 : 0)] ?? 0;
          if (m === 0) {
            if (slot % chart.beatSteps === 0) b.hat(when, true);
          } else if (ms === 16) {
            if (slot === 0 || slot === 8 || slot === 10) b.kick(when);
            if (slot === 4 || slot === 12) b.snare(when);
            if (slot % 2 === 0) b.hat(when, slot % 4 === 0);
            if (slot === 0 || slot === 6 || slot === 8 || slot === 14) b.bass(when, root, (six * 2) / 1000);
          } else if (chart.beatSteps === 6) {
            // 6/8: bumbo no 1, caixa no 4, baixo galopando.
            if (slot === 0 || slot === 10) b.kick(when);
            if (slot === 6) b.snare(when);
            if (slot % 2 === 0) b.hat(when, slot % 6 === 0);
            if (slot === 0 || slot === 4 || slot === 6 || slot === 10) b.bass(when, root, (six * 2) / 1000);
          } else {
            // 3/4: bumbo no 1, caixa no 2 e no 3.
            if (slot === 0 || slot === 6) b.kick(when);
            if (slot === 4 || slot === 8) b.snare(when);
            if (slot % 2 === 0) b.hat(when, slot % 4 === 0);
            if (slot === 0 || slot === 4 || slot === 8) b.bass(when, root, (six * 2) / 1000);
          }
        }
        next++;
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [chart, rawNow]);

  const press = useCallback(
    (lane: number) => {
      band.current?.resume();
      held.current[lane] = true;
      const t = songNow();
      flashes.current[lane] = t;
      if (t < -200 || t > chart.durationMs) return;
      const notes = chart.notes;
      let found = -1;
      let gap = Infinity;
      for (let i = missPtr.current; i < notes.length && notes[i]!.t <= t + GUITAR_GOOD_MS; i++) {
        const n = notes[i]!;
        if (n.scratch || n.lane !== lane || judged.current[i]) continue;
        const dt = Math.abs(n.t - t);
        if (dt <= GUITAR_GOOD_MS && dt < gap) {
          found = i;
          gap = dt;
        }
      }
      const st = stats.current;
      const b = band.current;
      if (found >= 0) {
        const perfect = gap <= GUITAR_PERFECT_MS;
        judged.current[found] = perfect ? 1 : 2;
        st.score += (perfect ? GUITAR_POINTS.perfect : GUITAR_POINTS.good) * multAt(t);
        st.combo++;
        st.best = Math.max(st.best, st.combo);
        st.hits++;
        if (perfect) st.perfect++;
        judge.current = { text: perfect ? "Perfeito!" : "Boa!", tone: perfect ? "ok" : "bom", at: t };
        rings.current.push({ lane, at: t, perfect });
        offsets.current.push(t - notes[found]!.t);
        gain(perfect ? ENERGY.perfect : ENERGY.good, t);
        if (notes[found]!.len) {
          holding.current[lane] = found;
          holdPaid.current[lane] = notes[found]!.t;
        }
        if (chart.backing) b?.lead(b.ac.currentTime, notes[found]!.pitch, perfect);
      } else {
        // Apertar sem nota quebra a sequência: nada de sair batendo em tudo.
        if (st.combo > 0) judge.current = { text: "Ops!", tone: "erro", at: t };
        st.combo = 0;
        if (b) b.clunk(b.ac.currentTime);
        if (t >= 0) opts.current?.onMiss?.();
      }
      version.current++;
    },
    [chart, songNow],
  );
  const release = useCallback(
    (lane: number) => {
      held.current[lane] = false;
      const i = holding.current[lane]!;
      if (i < 0) return;
      // Soltou antes do fim da nota longa: para de ganhar, mas não é erro.
      holding.current[lane] = -1;
      const n = chart.notes[i]!;
      const t = songNow();
      if (t < n.t + (n.len ?? 0) - 150) judge.current = { text: "Soltou cedo", tone: "bom", at: t };
    },
    [chart, songNow],
  );

  /** Scratch: arrastar na pista ou barra de espaço. Fora de nota de scratch, só faz o som (sem castigo). */
  const scratch = useCallback(() => {
    const t = songNow();
    if (t - lastScratch.current < 110) return;
    lastScratch.current = t;
    const b = band.current;
    b?.resume();
    const notes = chart.notes;
    let found = -1;
    let gap = Infinity;
    for (let i = missPtr.current; i < notes.length && notes[i]!.t <= t + GUITAR_GOOD_MS; i++) {
      const n = notes[i]!;
      if (!n.scratch || judged.current[i]) continue;
      const dt = Math.abs(n.t - t);
      if (dt <= GUITAR_GOOD_MS && dt < gap) {
        found = i;
        gap = dt;
      }
    }
    if (found >= 0) {
      const st = stats.current;
      const perfect = gap <= GUITAR_PERFECT_MS;
      judged.current[found] = perfect ? 1 : 2;
      st.score += (perfect ? GUITAR_POINTS.scratch : GUITAR_POINTS.scratchGood) * multAt(t);
      st.combo++;
      st.best = Math.max(st.best, st.combo);
      st.hits++;
      if (perfect) st.perfect++;
      judge.current = { text: perfect ? "SCRATCH!" : "Scratch!", tone: perfect ? "ok" : "bom", at: t };
      scratchFlash.current = t;
      gain(ENERGY.scratch, t);
      version.current++;
    }
    if (b) b.scratch(b.ac.currentTime, found >= 0);
    opts.current?.onScratch?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chart, songNow]);

  /** Solta o DROP: tudo vale o dobro por alguns segundos, com grave reforçado. */
  const drop = useCallback(() => {
    const t = songNow();
    if (energy.current < 1 || t < dropUntil.current || t < 0 || t > chart.durationMs) return;
    energy.current = 0;
    dropUntil.current = t + GUITAR_DROP.ms;
    dropOn.current = true;
    judge.current = { text: "DROP! 🔥", tone: "ok", at: t };
    const b = band.current;
    if (b) {
      b.resume();
      b.impact(b.ac.currentTime);
      b.setDrop(true);
    }
    opts.current?.onDrop?.(true);
    version.current++;
  }, [chart, songNow]);

  // Teclado no computador: D F J K (ou setas, ou 1 a 4).
  useEffect(() => {
    const own = opts.current?.keys;
    if (own) {
      const downOwn = (e: KeyboardEvent) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.code === own.scratch || e.code === own.drop) {
          e.preventDefault();
          if (!e.repeat) (e.code === own.scratch ? scratch : drop)();
          return;
        }
        const lane = own.lanes.indexOf(e.code);
        if (lane < 0) return;
        e.preventDefault();
        if (!e.repeat) press(lane);
      };
      const upOwn = (e: KeyboardEvent) => {
        const lane = own.lanes.indexOf(e.code);
        if (lane >= 0) release(lane);
      };
      window.addEventListener("keydown", downOwn);
      window.addEventListener("keyup", upOwn);
      return () => {
        window.removeEventListener("keydown", downOwn);
        window.removeEventListener("keyup", upOwn);
      };
    }
    const down = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter" || e.key === "Shift") {
        e.preventDefault();
        if (e.repeat) return;
        if (e.key === " ") scratch();
        else drop();
        return;
      }
      const lane = KEY_LANE[e.key.toLowerCase()];
      if (lane === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) press(lane);
    };
    const up = (e: KeyboardEvent) => {
      const lane = KEY_LANE[e.key.toLowerCase()];
      if (lane !== undefined) release(lane);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [press, release, scratch, drop]);

  // Pista: desenhada a cada quadro no canvas.
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const look = LOOKAHEAD[level];
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(cv.clientWidth * dpr);
      cv.height = Math.round(cv.clientHeight * dpr);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = songNow();
      const notes = chart.notes;
      // Notas que passaram da linha sem ninguém tocar viram erro.
      while (missPtr.current < notes.length && notes[missPtr.current]!.t < t - GUITAR_GOOD_MS) {
        const i = missPtr.current;
        if (!judged.current[i]) {
          judged.current[i] = 3;
          stats.current.misses++;
          if (stats.current.combo >= 5) judge.current = { text: "Errou!", tone: "erro", at: t };
          stats.current.combo = 0;
          version.current++;
          opts.current?.onMiss?.();
        }
        missPtr.current++;
      }
      // Notas longas: pontos enquanto segura; chegou ao fim, "Segurou!".
      for (let l = 0; l < GUITAR_LANES; l++) {
        const i = holding.current[l]!;
        if (i < 0) continue;
        const n = notes[i]!;
        const end = n.t + (n.len ?? 0);
        const upto = Math.min(t, end);
        if (upto > holdPaid.current[l]!) {
          holdFrac.current += ((upto - holdPaid.current[l]!) / 100) * GUITAR_POINTS.hold * multAt(t);
          holdPaid.current[l] = upto;
          const whole = Math.floor(holdFrac.current);
          if (whole > 0) {
            stats.current.score += whole;
            holdFrac.current -= whole;
            version.current++;
          }
        }
        if (t >= end) {
          holding.current[l] = -1;
          judge.current = { text: "Segurou!", tone: "ok", at: t };
          rings.current.push({ lane: l, at: t, perfect: true });
          gain(ENERGY.hold, t);
        }
      }
      if (dropOn.current && t >= dropUntil.current) {
        dropOn.current = false;
        band.current?.setDrop(false);
        opts.current?.onDrop?.(false);
      }
      const inDrop = t < dropUntil.current;
      const W = cv.width;
      const H = cv.height;
      const dpr = W / Math.max(1, cv.clientWidth);
      const laneW = W / GUITAR_LANES;
      const hitY = H - 58 * dpr;
      const ppm = (hitY + 30 * dpr) / look;
      const y = (nt: number) => hitY - (nt - t) * ppm;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      // No DROP a pista vira pista de dança: roxo e rosa, pulsando na batida.
      const beatPulse = chart.bpm > 0 ? 1 - (((t - chart.beatOffset) % chart.beatMs) + chart.beatMs) % chart.beatMs / chart.beatMs : 0;
      g.addColorStop(0, inDrop ? "#1a0630" : "#04100c");
      g.addColorStop(1, inDrop ? `rgba(${150 + Math.round(60 * beatPulse)},30,120,1)` : "#0b3b2e");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Trilhas: clarão quando aperta.
      for (let l = 0; l < GUITAR_LANES; l++) {
        const age = t - flashes.current[l]!;
        const sAge = t - scratchFlash.current;
        const a = Math.max(held.current[l] ? 0.22 : age < 220 ? 0.22 * (1 - age / 220) : 0, sAge < 260 ? 0.3 * (1 - sAge / 260) : 0);
        if (a > 0) {
          const lg = ctx.createLinearGradient(0, 0, 0, hitY);
          lg.addColorStop(0, "rgba(0,0,0,0)");
          lg.addColorStop(1, LANE[l]!.c);
          ctx.globalAlpha = a;
          ctx.fillStyle = lg;
          ctx.fillRect(l * laneW, 0, laneW, hitY);
          ctx.globalAlpha = 1;
        }
        if (l > 0) {
          ctx.fillStyle = "rgba(255,255,255,0.07)";
          ctx.fillRect(l * laneW - dpr, 0, 2 * dpr, H);
        }
      }
      // Linhas do compasso descendo junto com as notas.
      if (chart.bpm > 0) {
        const perBar = Math.max(1, Math.round(chart.measureSteps / chart.beatSteps));
        const o = chart.beatOffset;
        const firstBeat = Math.max(0, Math.floor((t - 300 - o) / chart.beatMs));
        for (let b = firstBeat; o + b * chart.beatMs < t + look; b++) {
          const by = y(o + b * chart.beatMs);
          if (by < 0 || by > H) continue;
          const bar = b % perBar === 0;
          ctx.fillStyle = bar ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.06)";
          ctx.fillRect(0, by - (bar ? 1.5 : 0.5) * dpr, W, (bar ? 3 : 1) * dpr);
        }
      }
      // Linha de acerto e os "botões" de cada trilha.
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(0, hitY - dpr, W, 2 * dpr);
      const r = Math.min(laneW * 0.3, 24 * dpr);
      for (let l = 0; l < GUITAR_LANES; l++) {
        const cx = l * laneW + laneW / 2;
        ctx.beginPath();
        ctx.arc(cx, hitY, r * 1.08, 0, Math.PI * 2);
        ctx.lineWidth = 4 * dpr;
        ctx.strokeStyle = LANE[l]!.c;
        ctx.fillStyle = held.current[l] ? LANE[l]!.c : "rgba(0,0,0,0.35)";
        ctx.fill();
        ctx.stroke();
      }
      // Rabos das notas longas (por baixo das bolinhas).
      for (let i = Math.max(0, missPtr.current - 40); i < notes.length; i++) {
        const n = notes[i]!;
        if (n.t > t + look) break;
        if (!n.len) continue;
        const st = judged.current[i];
        const live = holding.current[n.lane] === i;
        if ((st === 1 || st === 2) && !live) continue;
        const top = Math.max(-10, y(n.t + n.len));
        const bottom = live ? hitY : y(n.t);
        if (bottom < 0 || top > H) continue;
        const cx = n.lane * laneW + laneW / 2;
        const w = r * (live ? 0.95 : 0.7);
        ctx.globalAlpha = st === 3 ? 0.25 : live ? 0.95 : 0.6;
        ctx.fillStyle = st === 3 ? "#5b6b64" : LANE[n.lane]!.c;
        ctx.beginPath();
        ctx.roundRect(cx - w / 2, top, w, Math.max(0, bottom - top), w / 2);
        ctx.fill();
        if (live) {
          ctx.fillStyle = "rgba(255,255,255,0.5)";
          ctx.fillRect(cx - w * 0.12, top, w * 0.24, Math.max(0, bottom - top));
        }
        ctx.globalAlpha = 1;
      }
      // Notas.
      for (let i = Math.max(0, missPtr.current - 8); i < notes.length; i++) {
        const n = notes[i]!;
        if (n.t > t + look) break;
        const st = judged.current[i];
        if (st === 1 || st === 2) continue;
        const ny = y(n.t);
        if (ny > H + r) continue;
        if (n.scratch) {
          // Scratch: faixa que atravessa a pista inteira.
          const h = r * 1.1;
          ctx.globalAlpha = st === 3 ? 0.3 : 1;
          const sg = ctx.createLinearGradient(0, 0, W, 0);
          sg.addColorStop(0, "#b36bff");
          sg.addColorStop(0.5, "#ffffff");
          sg.addColorStop(1, "#ff5fd2");
          ctx.fillStyle = st === 3 ? "#5b6b64" : sg;
          ctx.beginPath();
          ctx.roundRect(6 * dpr, ny - h / 2, W - 12 * dpr, h, h / 2);
          ctx.fill();
          ctx.fillStyle = st === 3 ? "#38443f" : "#2a0b45";
          ctx.font = `900 ${Math.round(h * 0.55)}px system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("⟵  SCRATCH  ⟶", W / 2, ny + dpr);
          ctx.globalAlpha = 1;
          continue;
        }
        const cx = n.lane * laneW + laneW / 2;
        ctx.globalAlpha = st === 3 ? 0.3 : 1;
        ctx.beginPath();
        ctx.arc(cx, ny, r, 0, Math.PI * 2);
        ctx.fillStyle = st === 3 ? "#5b6b64" : LANE[n.lane]!.c;
        ctx.fill();
        ctx.lineWidth = 4 * dpr;
        ctx.strokeStyle = st === 3 ? "#38443f" : LANE[n.lane]!.d;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx - r * 0.3, ny - r * 0.35, r * 0.32, r * 0.18, -0.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // Anéis de acerto.
      rings.current = rings.current.filter((k) => t - k.at < 300);
      for (const k of rings.current) {
        const p = (t - k.at) / 300;
        ctx.beginPath();
        ctx.arc(k.lane * laneW + laneW / 2, hitY, r * (1.1 + p * (k.perfect ? 1.2 : 0.7)), 0, Math.PI * 2);
        ctx.lineWidth = 5 * dpr * (1 - p);
        ctx.strokeStyle = k.perfect ? "#ffffff" : LANE[k.lane]!.c;
        ctx.stroke();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [chart, songNow, level]);

  // Placar na tela (10 vezes por segundo basta).
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = songNow();
      setHud({ st: { ...stats.current }, j: judge.current, t, energy: energy.current, dropLeft: Math.max(0, dropUntil.current - t) });
    }, 100);
    return () => window.clearInterval(id);
  }, [songNow]);

  // Saiu da tela no meio do DROP: desliga o grave.
  useEffect(
    () => () => {
      if (dropOn.current) opts.current?.onDrop?.(false);
    },
    [],
  );

  return { canvas, press, release, scratch, drop, hud, stats, version, missPtr, offsets };
}
export type GuitarTrack = ReturnType<typeof useGuitarTrack>;

/** A pista na tela: contagem, "Perfeito!", sequência e os quatro botões. */
export function TrackView({
  track,
  overlay,
  tall = "h-[max(280px,calc(100dvh-410px))] lg:h-[max(460px,calc(100dvh-200px))]",
  showKeys = true,
  keyLabels = KEY_LABEL,
  dropKey = "Enter",
}: {
  track: GuitarTrack;
  overlay?: React.ReactNode;
  tall?: string;
  showKeys?: boolean;
  keyLabels?: string[];
  dropKey?: string;
}) {
  const { canvas, press, release, scratch, drop, hud } = track;
  const st = hud.st;
  const t = hud.t;
  const count = t < 0 ? Math.ceil(-t / 1000) : 0;
  const showJudge = hud.j && t - hud.j.at < 600;
  const inDrop = hud.dropLeft > 0;
  const ready = hud.energy >= 1 && !inDrop && t > 0;
  // Arrastar na pista (para os lados) faz scratch, quantas vezes quiser.
  const swipe = useRef<{ id: number; x: number } | null>(null);
  return (
    <>
      <div
        className={`relative overflow-hidden rounded-[26px] border-[3px] transition-colors ${inDrop ? "border-[#ff5fd2] shadow-[0_0_24px_rgba(255,95,210,.55)]" : "border-white/10"} ${tall}`}
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          swipe.current = { id: e.pointerId, x: e.clientX };
        }}
        onPointerMove={(e) => {
          const sw = swipe.current;
          if (!sw || sw.id !== e.pointerId) return;
          if (Math.abs(e.clientX - sw.x) > 26) {
            scratch();
            sw.x = e.clientX;
          }
        }}
        onPointerUp={() => (swipe.current = null)}
        onPointerCancel={() => (swipe.current = null)}
        onPointerLeave={() => (swipe.current = null)}
      >
          <canvas ref={canvas} className="absolute inset-0 size-full" aria-label="Pista da guitarra: as notas descem e você aperta a trilha da mesma cor quando passam pela linha" />
        {overlay}
          {count > 0 && (
            <div className="absolute inset-0 grid place-items-center bg-black/40">
              <div className="text-center text-white">
                <p className="num text-[96px] leading-none">{count}</p>
                <p className="mt-2 font-display text-[18px] font-extrabold">{count > 3 ? "Afina a guitarra…" : "Prepara os dedos!"}</p>
              </div>
            </div>
          )}
          <AnimatePresence>
            {showJudge && (
              <motion.p
                key={hud.j!.at}
                initial={{ opacity: 0, y: 8, scale: 0.8 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                className={`pointer-events-none absolute inset-x-0 top-[38%] text-center font-display text-[34px] font-black drop-shadow-[0_2px_0_rgba(0,0,0,.5)] ${hud.j!.tone === "ok" ? "text-white" : hud.j!.tone === "bom" ? "text-[var(--color-gema)]" : "text-[var(--color-chiclete)]"}`}
              >
                {hud.j!.text}
              </motion.p>
            )}
          </AnimatePresence>
          {/* Energia do DROP: enche acertando; no DROP, mostra o tempo que falta. */}
          <div className="pointer-events-none absolute top-14 right-2 bottom-20 w-2.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div
              className={`absolute inset-x-0 bottom-0 rounded-full ${inDrop ? "bg-[#ff5fd2]" : ready ? "animate-pulse bg-[var(--color-gema)]" : "bg-[#b36bff]"}`}
              style={{ height: `${(inDrop ? hud.dropLeft / GUITAR_DROP.ms : hud.energy) * 100}%` }}
            />
          </div>
          {ready ? (
            <button
              className="absolute top-3 left-1/2 z-10 -translate-x-1/2 animate-pulse rounded-full border-b-4 border-[#b0237f] bg-[#ff5fd2] px-6 py-2 font-display text-[20px] font-black text-white shadow-[0_0_20px_rgba(255,95,210,.7)] select-none"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                drop();
              }}
            >
              DROP 🔥{showKeys && <span className="ml-2 hidden text-[13px] font-bold text-white/80 lg:inline">{dropKey}</span>}
            </button>
          ) : inDrop ? (
            <p className="pointer-events-none absolute inset-x-0 top-3 text-center font-display text-[20px] font-black text-[#ffb8ec]">🔥 DROP x2 · {Math.ceil(hud.dropLeft / 1000)}s</p>
          ) : (
            st.combo >= 10 &&
            t > 0 && <p className="pointer-events-none absolute inset-x-0 top-3 text-center font-display text-[20px] font-black text-white/80">{st.combo} seguidas</p>
          )}
        </div>
        <div className="mt-2 grid grid-cols-4 gap-2" style={{ touchAction: "none" }}>
          {LANE.map((l, i) => (
            <button
              key={i}
              aria-label={`Trilha ${l.name}`}
              className="grid h-[76px] place-items-center rounded-[20px] border-b-[6px] text-[20px] font-black text-black/50 select-none active:translate-y-[3px] active:border-b-[3px] lg:h-[64px]"
              style={{ background: l.c, borderColor: l.d, WebkitTapHighlightColor: "transparent" }}
              onPointerDown={(e) => {
                e.preventDefault();
                press(i);
              }}
              onPointerUp={() => release(i)}
              onPointerLeave={() => release(i)}
              onPointerCancel={() => release(i)}
              onContextMenu={(e) => e.preventDefault()}
            >
              {showKeys && <span className="hidden lg:inline">{keyLabels[i]}</span>}
            </button>
          ))}
        </div>
    </>
  );
}

/** Ajuste do atraso da caixa de som (Bluetooth costuma atrasar 150 a 250 ms). */
export function DelayControl({ value, onChange, compact = false }: { value: number; onChange: (v: number) => void; compact?: boolean }) {
  return (
    <div className={`flex items-center justify-center gap-x-2 gap-y-1 ${compact ? "" : "flex-wrap"} ${compact ? "text-[13px]" : "text-[15px]"}`}>
      <span className={compact ? "" : "muted w-full text-center"} title={compact ? "Atraso da caixa de som" : undefined}>{compact ? "🔊" : "Notas chegando antes do som (caixa Bluetooth)? Aumente o atraso:"}</span>
      <button className={`grid place-items-center rounded-full font-bold ${compact ? "size-8 bg-white/15" : "size-11 border-2 border-[var(--line)] bg-[var(--card)] text-[20px]"}`} aria-label="Diminuir atraso" onClick={() => onChange(Math.max(0, value - 25))}>
        −
      </button>
      <span className="num w-[64px] text-center whitespace-nowrap">{value} ms</span>
      <button className={`grid place-items-center rounded-full font-bold ${compact ? "size-8 bg-white/15" : "size-11 border-2 border-[var(--line)] bg-[var(--card)] text-[20px]"}`} aria-label="Aumentar atraso" onClick={() => onChange(Math.min(600, value + 25))}>
        +
      </button>
    </div>
  );
}
