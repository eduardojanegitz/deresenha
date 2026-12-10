/**
 * Clássicos em domínio público para o Duelo de guitarra ("Clássicos no rock").
 * A melodia é a da obra original (compositores mortos há mais de 70 anos); o arranjo, a bateria
 * e o baixo são do jogo. Trechos marcados "arranjo" ligam as partes famosas.
 *
 * Formato de cada compasso: "Acorde: nota/duração nota/duração ...".
 * - Duração em semicolcheias (2 = colcheia, 4 = semínima, 8 = mínima). "r" é pausa.
 * - Dois acordes no compasso: "D-A:" (um em cada metade).
 * - Cada compasso precisa somar 16 (4/4) ou 12 (3/4 e 6/8); um teste confere.
 */

export type ClassicMeter = "4/4" | "3/4" | "6/8";
export interface ClassicSong {
  id: string;
  name: string;
  credit: string;
  /** Andamento em semínimas por minuto, no nível Médio. */
  bpm: number;
  meter: ClassicMeter;
  bars: string[];
}

const rep = (n: number, bars: string[]) => Array.from({ length: n }, () => bars).flat();

/* Na Gruta do Rei da Montanha */
const MK = [
  "Bm: B4/2 C#5/2 D5/2 E5/2 F#5/2 D5/2 F#5/4",
  "F#-E: F5/2 C#5/2 F5/4 E5/2 C5/2 E5/4",
  "Bm: B4/2 C#5/2 D5/2 E5/2 F#5/2 D5/2 F#5/2 B5/2",
  "Bm-F#: A5/2 F#5/2 D5/2 F#5/2 A5/8",
];

/* Für Elise: dois compassos de 3/8 por linha */
const FE_IN = "Am: r/4 E5/1 D#5/1 E5/1 D#5/1 E5/1 B4/1 D5/1 C5/1";
const FE_A = [
  "Am-E: A4/2 r/1 C4/1 E4/1 A4/1 B4/2 r/1 E4/1 G#4/1 B4/1",
  "Am: C5/2 r/1 E4/1 E5/1 D#5/1 E5/1 D#5/1 E5/1 B4/1 D5/1 C5/1",
  "Am-E: A4/2 r/1 C4/1 E4/1 A4/1 B4/2 r/1 E4/1 C5/1 B4/1",
];
const FE_AGAIN = "Am: A4/2 r/2 E5/1 D#5/1 E5/1 D#5/1 E5/1 B4/1 D5/1 C5/1";
const FE_B = [
  "Am-C: A4/2 r/1 B4/1 C5/1 D5/1 E5/3 G4/1 F5/1 E5/1",
  "G-Am: D5/3 F4/1 E5/1 D5/1 C5/3 E4/1 D5/1 C5/1",
  "E-Am: B4/2 r/2 E5/1 D#5/1 E5/1 D#5/1 E5/1 B4/1 D5/1 C5/1",
];

/* Ode à Alegria */
const ODE_A = [
  "C: E4/4 E4/4 F4/4 G4/4",
  "G: G4/4 F4/4 E4/4 D4/4",
  "C: C4/4 C4/4 D4/4 E4/4",
  "G: E4/6 D4/2 D4/8",
  "C: E4/4 E4/4 F4/4 G4/4",
  "G: G4/4 F4/4 E4/4 D4/4",
  "C: C4/4 C4/4 D4/4 E4/4",
  "G-C: D4/6 C4/2 C4/8",
];
const ODE_B = [
  "G: D4/4 D4/4 E4/4 C4/4",
  "G-C: D4/4 E4/2 F4/2 E4/4 C4/4",
  "G-C: D4/4 E4/2 F4/2 E4/4 D4/4",
  "C-G: C4/4 D4/4 G3/8",
  ...ODE_A.slice(4),
];

/* 5ª Sinfonia */
const V = {
  a: "Cm: r/2 G4/2 G4/2 G4/2 Eb4/8",
  b: "G: r/2 F4/2 F4/2 F4/2 D4/8",
  c: "Cm: r/2 G4/2 G4/2 G4/2 Ab4/2 Ab4/2 Ab4/2 G4/2",
  d: "Cm: Eb5/2 Eb5/2 Eb5/2 C5/10",
  e: "G: r/2 D4/2 D4/2 D4/2 Eb4/2 Eb4/2 Eb4/2 D4/2",
  f: "G: B4/2 B4/2 B4/2 G4/10",
};

/* Cânone em Ré */
const CANON_SLOW = ["D-A: F#5/8 E5/8", "Bm-F#m: D5/8 C#5/8", "G-D: B4/8 A4/8", "G-A: B4/8 C#5/8"];
const CANON_Q = ["D-A: D4/4 F#4/4 A4/4 G4/4", "Bm-F#m: F#4/4 D4/4 F#4/4 E4/4", "G-D: D4/4 B3/4 D4/4 A4/4", "G-A: G4/4 B4/4 A4/4 G4/4"];
const CANON_8 = [
  "D-A: F#5/2 D5/2 E5/2 F#5/2 E5/2 C#5/2 D5/2 E5/2",
  "Bm-F#m: D5/2 B4/2 C#5/2 D5/2 C#5/2 A4/2 B4/2 C#5/2",
  "G-D: B4/2 G4/2 A4/2 B4/2 A4/2 F#4/2 G4/2 A4/2",
  "G-A: B4/2 G4/2 A4/2 B4/2 C#5/2 A4/2 B4/2 C#5/2",
];

/* O Voo do Besouro */
const BEE = {
  a: "Am: E5/1 D#5/1 D5/1 C#5/1 C5/1 F5/1 E5/1 D#5/1 E5/1 D#5/1 D5/1 C#5/1 C5/1 C#5/1 D5/1 D#5/1",
  b: "Dm: A4/1 G#4/1 G4/1 F#4/1 F4/1 A#4/1 A4/1 G#4/1 A4/1 G#4/1 G4/1 F#4/1 F4/1 F#4/1 G4/1 G#4/1",
  c: "Am: E5/1 F5/1 E5/1 D#5/1 E5/1 F5/1 E5/1 D#5/1 E5/1 F5/1 F#5/1 G5/1 G#5/1 A5/1 G#5/1 G5/1",
  d: "E: F#5/1 F5/1 E5/1 D#5/1 D5/1 C#5/1 C5/1 B4/1 C5/1 B4/1 A#4/1 A4/1 G#4/1 A4/1 B4/1 G#4/1",
};

/* Pequena Serenata Noturna */
const SER = [
  "G: G4/4 r/2 D4/2 G4/4 r/2 D4/2",
  "G: G4/2 D4/2 G4/2 B4/2 D5/8",
  "D: C5/4 r/2 A4/2 C5/4 r/2 A4/2",
  "D: C5/2 A4/2 F#4/2 A4/2 D4/8",
  "G: G4/4 G4/4 r/2 B4/2 A4/2 G4/2",
  "D: G4/2 F#4/2 F#4/4 r/2 A4/2 C5/2 F#4/2",
  "D-G: A4/4 G4/4 r/2 B4/2 A4/2 G4/2",
  "D-G: G4/2 F#4/2 F#4/4 G4/8",
];

/* Marcha Turca: dois compassos de 2/4 por linha */
const TURK = [
  "Am: B4/1 A4/1 G#4/1 A4/1 C5/2 r/2 D5/1 C5/1 B4/1 C5/1 E5/2 r/2",
  "Am: F5/1 E5/1 D#5/1 E5/1 B5/1 A5/1 G#5/1 A5/1 B5/1 A5/1 G#5/1 A5/1 C6/4",
  "Am-E: A5/2 C6/2 B5/2 A5/2 G#5/2 A5/2 B5/2 A5/2",
  "E-Am: G#5/2 F#5/2 E5/2 G#5/2 A5/8",
];

/* Greensleeves */
const GS = {
  a1: "Am: C5/4 D5/2 E5/3 F5/1 E5/2",
  a2: "G: D5/4 B4/2 G4/3 A4/1 B4/2",
  a3: "Am: C5/4 A4/2 A4/3 G#4/1 A4/2",
  a4: "E: B4/4 G#4/2 E4/4 A4/2",
  a7: "Am-E: C5/3 B4/1 A4/2 G#4/3 F#4/1 G#4/2",
  c1: "C: G5/6 G5/3 F#5/1 E5/2",
  c4: "E: B4/4 G#4/2 E4/6",
};

/* Minueto em Sol */
const MIN_A = [
  "G: D5/4 G4/2 A4/2 B4/2 C5/2",
  "G: D5/4 G4/4 G4/4",
  "C: E5/4 C5/2 D5/2 E5/2 F#5/2",
  "G: G5/4 G4/4 G4/4",
];
const MIN_B = ["C: C5/4 D5/2 C5/2 B4/2 A4/2", "G: B4/4 C5/2 B4/2 A4/2 G4/2"];

export const CLASSICS: ClassicSong[] = [
  {
    id: "rei-montanha",
    name: "Na Gruta do Rei da Montanha",
    credit: "Edvard Grieg",
    bpm: 116,
    meter: "4/4",
    bars: [...rep(4, MK), "Bm: B5/4 F#5/4 B4/8"],
  },
  {
    id: "pour-elise",
    name: "Für Elise",
    credit: "Ludwig van Beethoven",
    bpm: 120,
    meter: "6/8",
    bars: [FE_IN, ...FE_A, FE_AGAIN, ...FE_A, FE_AGAIN, ...FE_A, ...FE_B, ...FE_A, "Am: A4/12"],
  },
  {
    id: "ode-alegria",
    name: "Ode à Alegria",
    credit: "Ludwig van Beethoven",
    bpm: 140,
    meter: "4/4",
    bars: [...ODE_A, ...ODE_B, ...ODE_B],
  },
  {
    id: "quinta-sinfonia",
    name: "5ª Sinfonia",
    credit: "Ludwig van Beethoven",
    bpm: 150,
    meter: "4/4",
    bars: [V.a, V.b, V.c, V.d, V.e, V.f, V.a, V.b, V.c, V.d, V.e, V.f, V.a, V.b, "Cm: G4/2 G4/2 G4/2 C5/10", "Cm: C5/4 G4/4 C4/8"],
  },
  {
    id: "canone",
    name: "Cânone em Ré",
    credit: "Johann Pachelbel",
    bpm: 100,
    meter: "4/4",
    bars: [...CANON_SLOW, ...CANON_Q, ...CANON_8, ...CANON_8, "D: D5/16"],
  },
  {
    id: "besouro",
    name: "O Voo do Besouro",
    credit: "Nikolai Rimsky-Korsakov",
    bpm: 92,
    meter: "4/4",
    bars: [BEE.a, BEE.a, BEE.b, BEE.b, BEE.a, BEE.a, BEE.c, BEE.d, BEE.a, BEE.a, BEE.c, BEE.d, "Am: A4/4 E4/4 A3/8"],
  },
  {
    id: "serenata",
    name: "Pequena Serenata Noturna",
    credit: "Wolfgang Amadeus Mozart",
    bpm: 128,
    meter: "4/4",
    bars: [...SER, ...SER, "G: G4/4 D4/4 G3/8"],
  },
  {
    id: "marcha-turca",
    name: "Marcha Turca",
    credit: "Wolfgang Amadeus Mozart",
    bpm: 116,
    meter: "4/4",
    bars: [...TURK, ...TURK, ...TURK.slice(0, 2), "Am: A5/4 E5/4 A4/8"],
  },
  {
    id: "greensleeves",
    name: "Greensleeves",
    credit: "Tradicional inglesa",
    bpm: 96,
    meter: "6/8",
    bars: ["Am: r/10 A4/2", GS.a1, GS.a2, GS.a3, GS.a4, GS.a1, GS.a2, GS.a7, "Am: A4/6 A4/4 r/2", GS.c1, GS.a2, GS.a3, GS.c4, GS.c1, GS.a2, GS.a7, "Am: A4/12"],
  },
  {
    id: "minueto",
    name: "Minueto em Sol",
    credit: "Christian Petzold (atribuído a Bach)",
    bpm: 126,
    meter: "3/4",
    bars: [...MIN_A, ...MIN_B, "D: F#4/4 G4/2 A4/2 B4/2 G4/2", "D: A4/12", ...MIN_A, ...MIN_B, "D: A4/4 B4/2 A4/2 G4/2 F#4/2", "G: G4/12"],
  },
];
