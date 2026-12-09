import { Easing, interpolate, spring } from "remotion";

export const FPS = 60;
/** 1 tempo da trilha (120 BPM) = 30 quadros; 1 compasso = 120. */
export const TEMPO = 30;
export const COMPASSO = 120;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** interpolate com as pontas presas (o caso comum aqui). */
export const lerp = (f: number, de: number[], para: number[], easing?: (t: number) => number) => interpolate(f, de, para, { ...clamp, easing });

/** Mola de entrada (0 → 1) a partir de `inicio`. */
export const mola = (f: number, inicio = 0, cfg: { stiffness?: number; damping?: number; mass?: number } = {}) =>
  spring({ frame: f - inicio, fps: FPS, config: { stiffness: cfg.stiffness ?? 220, damping: cfg.damping ?? 16, mass: cfg.mass ?? 1 } });

/** Saída suave (1 → 0) entre dois quadros. */
export const sai = (f: number, inicio: number, dur = 14) => lerp(f, [inicio, inicio + dur], [1, 0], Easing.in(Easing.cubic));

export const suave = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Pulo de peça (o `hop` do app): agacha, sobe esticada, cai e amassa.
 * Devolve deslocamento y (px, negativo = para cima) e fator de amassar.
 */
export function pulo(f: number, inicio: number, altura = 60, dur = 33) {
  const t = (f - inicio) / dur;
  if (t <= 0 || t >= 1) return { y: 0, amassar: 1 };
  if (t < 0.2) return { y: 0, amassar: 1 + 0.3 * Math.sin((t / 0.2) * Math.PI) };
  if (t < 0.8) {
    const u = (t - 0.2) / 0.6;
    return { y: -altura * Math.sin(u * Math.PI), amassar: 1 - 0.18 * Math.sin(u * Math.PI) };
  }
  const u = (t - 0.8) / 0.2;
  return { y: 0, amassar: 1 + 0.22 * Math.sin(u * Math.PI) };
}

/** Balanço leve contínuo (respirar), para nada ficar parado. */
export const respira = (f: number, fase = 0, amp = 1) => amp * Math.sin((f + fase) / 22);

/** Tremor determinístico (câmera), decai a partir de `inicio`. */
export function tremor(f: number, inicio: number, forca = 18, dur = 14) {
  const t = f - inicio;
  if (t < 0 || t > dur) return { x: 0, y: 0 };
  const k = forca * (1 - t / dur);
  return { x: Math.sin(t * 2.7) * k, y: Math.cos(t * 3.3) * k * 0.7 };
}

/** Número pseudoaleatório estável a partir de uma semente. */
export const sorte = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
