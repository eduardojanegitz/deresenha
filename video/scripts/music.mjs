// Trilha e efeitos sonoros originais, sintetizados por código (nada de áudio de terceiros).
// Uso: node scripts/music.mjs  → public/audio/trilha.wav e public/audio/sfx-*.wav
// A trilha segue src/tempo.json: 120 BPM, 1 compasso = 2 s = 120 quadros a 60 fps.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const TEMPO = JSON.parse(readFileSync(join(RAIZ, "src/tempo.json"), "utf8"));
const SR = 44100;
const BEAT = 60 / TEMPO.bpm;
const BAR = BEAT * 4;
const TOTAL = TEMPO.total / TEMPO.fps + 0.5;

/* ---------- utilitários ---------- */
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 7;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;

function buffer(seconds) {
  const n = Math.ceil(seconds * SR);
  return { L: new Float32Array(n), R: new Float32Array(n), n };
}
/** Soma um som (função de t em segundos → amostra) num ponto do buffer, com pan (-1..1). */
function add(buf, start, dur, fn, gain = 1, pan = 0) {
  const s0 = Math.floor(start * SR);
  const n = Math.floor(dur * SR);
  const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
  for (let i = 0; i < n; i++) {
    const j = s0 + i;
    if (j < 0 || j >= buf.n) continue;
    const v = fn(i / SR, i);
    buf.L[j] += v * gl;
    buf.R[j] += v * gr;
  }
}
const lp = (fc) => {
  const a = 1 - Math.exp((-2 * Math.PI * fc) / SR);
  let y = 0;
  return (x, f) => {
    const aa = f ? 1 - Math.exp((-2 * Math.PI * f) / SR) : a;
    return (y += aa * (x - y));
  };
};
const hp = (fc) => {
  const low = lp(fc);
  return (x) => x - low(x);
};
const saw = (ph) => 2 * (ph - Math.floor(ph + 0.5));
const tri = (ph) => 1 - 4 * Math.abs(ph - Math.floor(ph + 0.5));
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));

/* ---------- instrumentos ---------- */
const kick = (buf, t, g = 1) => {
  let ph = 0;
  add(buf, t, 0.5, (x) => {
    const f = 45 + 110 * Math.exp(-x * 28);
    ph += f / SR;
    return Math.sin(2 * Math.PI * ph) * Math.exp(-x * 7) + (x < 0.004 ? rnd() * 0.4 : 0);
  }, 0.9 * g);
};
const clap = (buf, t, g = 1) => {
  const h = hp(900);
  const l = lp(5000);
  add(buf, t, 0.3, (x) => {
    const burst = x < 0.03 ? Math.exp(-((x % 0.01) * 300)) : 1;
    return l(h(rnd())) * Math.exp(-x * 14) * burst + Math.sin(2 * Math.PI * 190 * x) * Math.exp(-x * 30) * 0.4;
  }, 0.5 * g, 0.05);
};
const hat = (buf, t, g = 1, open = false) => {
  const h = hp(7000);
  add(buf, t, open ? 0.3 : 0.06, (x) => h(rnd()) * Math.exp(-x * (open ? 12 : 60)), 0.22 * g, 0.25);
};
const crash = (buf, t, g = 1) => {
  const h = hp(4000);
  add(buf, t, 2.2, (x) => h(rnd()) * Math.exp(-x * 1.9), 0.28 * g, -0.2);
};
const bass = (buf, t, m, dur, g = 1) => {
  const f = mtof(m);
  const l = lp(500);
  add(buf, t, dur, (x) => l(saw(f * x) * 0.6 + Math.sin(2 * Math.PI * f * x) * 0.6, 300 + 1500 * Math.exp(-x * 9)) * env(x, 0.005, dur * 0.6), 0.5 * g);
};
/** Pluck de marimba/brinquedo: o som "festa" da trilha. */
const pluck = (buf, t, m, g = 1, pan = 0, dec = 0.25) => {
  const f = mtof(m);
  add(buf, t, dec * 5, (x) => (Math.sin(2 * Math.PI * f * x) + 0.35 * Math.sin(2 * Math.PI * f * 4 * x) * Math.exp(-x * 30) + 0.2 * tri(f * 2 * x)) * env(x, 0.002, dec), 0.18 * g, pan);
};
const lead = (buf, t, m, dur, g = 1) => {
  const f = mtof(m);
  const l = lp(2500);
  add(buf, t, dur + 0.2, (x) => {
    const vib = 1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * x) * Math.min(1, x * 4);
    const sq = Math.sign(Math.sin(2 * Math.PI * f * vib * x)) * 0.5 + saw(f * 1.005 * x) * 0.4;
    return l(sq) * (x < dur ? env(x, 0.01, 0.5) : Math.exp(-(x - dur) * 30) * env(dur, 0.01, 0.5));
  }, 0.11 * g, 0.15);
};
const pad = (buf, t, notes, dur, g = 1) => {
  for (const [k, m] of notes.entries()) {
    const f = mtof(m);
    const l = lp(900);
    add(buf, t, dur + 0.6, (x) => {
      const a = Math.min(1, x / 0.5) * (x > dur ? Math.exp(-(x - dur) * 4) : 1);
      return l(saw(f * x) + saw(f * 1.006 * x)) * a;
    }, 0.05 * g, k % 2 ? 0.4 : -0.4);
  }
};
/** Acorde "metal" das pancadas da abertura. */
const stab = (buf, t, notes, g = 1) => {
  for (const m of notes) {
    const f = mtof(m);
    const l = lp(3000);
    add(buf, t, 0.6, (x) => l(saw(f * x) + saw(f * 1.01 * x), 400 + 4000 * Math.exp(-x * 10)) * env(x, 0.004, 0.16), 0.09 * g);
  }
};
const violin = (buf, t, m, dur, g = 1) => {
  const f = mtof(m);
  const l = lp(2200);
  add(buf, t, dur + 0.4, (x) => {
    const vib = 1 + 0.012 * Math.sin(2 * Math.PI * 6 * x) * Math.min(1, x * 2);
    const a = Math.min(1, x / 0.12) * (x > dur ? Math.exp(-(x - dur) * 8) : 1);
    return l(saw(f * vib * x) * 0.7 + saw(f * 2.001 * vib * x) * 0.2) * a;
  }, 0.16 * g, -0.1);
};
const snareRoll = (buf, t0, t1, g = 1) => {
  let t = t0;
  while (t < t1) {
    const p = (t - t0) / (t1 - t0);
    const h = hp(1500);
    add(buf, t, 0.08, (x) => h(rnd()) * Math.exp(-x * 40), 0.12 * g * (0.3 + p * 1.2), 0.1);
    t += 0.07 - 0.035 * p;
  }
};
const jingle = (buf, t, g = 1) => {
  const h = hp(6000);
  add(buf, t, 0.12, (x) => h(rnd()) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 5200 * x)) * Math.exp(-x * 35), 0.16 * g, 0.5);
};
const riser = (buf, t, dur, g = 1) => {
  const h = hp(500);
  let ph = 0;
  add(buf, t, dur, (x) => {
    const p = x / dur;
    ph += (180 + 1600 * p * p) / SR;
    return (h(rnd()) * 0.5 + saw(ph) * 0.25) * p * p;
  }, 0.35 * g);
};

/* ---------- harmonia ---------- */
const C = [60, 64, 67], Am = [57, 60, 64], F = [53, 57, 60], G = [55, 59, 62], Dm = [50, 53, 57], E = [52, 56, 59];
const PROG = [C, Am, F, G];
const ROOT = new Map([[C, 36], [Am, 33], [F, 29], [G, 31], [Dm, 38], [E, 40]]);
const HOOK = [
  [72, 0, 76, 79, 0, 76, 74, 0],
  [72, 0, 69, 72, 0, 76, 0, 0],
  [77, 0, 76, 74, 0, 72, 74, 0],
  [71, 74, 79, 0, 77, 76, 74, 0],
];

/** Um compasso de groove. Partes: kick, clap, hat, bass, pluck, lead, jingle. */
function groove(buf, bar, parts, i = bar) {
  const t0 = bar * BAR;
  const ch = PROG[i % 4];
  const root = ROOT.get(ch);
  for (let b = 0; b < 4; b++) {
    const t = t0 + b * BEAT;
    if (parts.kick) kick(buf, t, parts.kick);
    if (parts.clap && b % 2 === 1) clap(buf, t, parts.clap);
    if (parts.hat) {
      hat(buf, t + BEAT / 2, parts.hat);
      if (parts.hat16) {
        hat(buf, t + BEAT / 4, parts.hat * 0.5);
        hat(buf, t + (3 * BEAT) / 4, parts.hat * 0.5);
      }
    }
    if (parts.jingle) {
      jingle(buf, t + BEAT / 2, parts.jingle);
      jingle(buf, t + BEAT / 4, parts.jingle * 0.5);
    }
  }
  if (parts.bass) {
    const pat = [0, 0, 12, 0, 0, 12, 7, 12];
    pat.forEach((o, k) => bass(buf, t0 + (k * BEAT) / 2, root + o, BEAT * 0.45, parts.bass));
  }
  if (parts.pluck) {
    for (const k of [1, 3, 4, 6]) ch.forEach((m, n) => pluck(buf, t0 + (k * BEAT) / 2 + n * 0.008, m + 12, parts.pluck, n - 1));
  }
  if (parts.lead) {
    HOOK[i % 4].forEach((m, k) => m && lead(buf, t0 + (k * BEAT) / 2, m, BEAT * 0.42, parts.lead));
  }
}

/* ---------- arranjo (compassos de 2 s) ---------- */
const music = buffer(TOTAL);
const M = music;

// 0–1: Abertura. Quatro pancadas (TRUCO! SEIS! NOVE! DOZE!) e subida até o toque.
[[60, 64, 67], [62, 66, 69], [64, 68, 71], [65, 69, 72]].forEach((ch, k) => {
  const t = k * BEAT;
  kick(M, t, 1.2);
  crash(M, t, 0.6);
  stab(M, t, [...ch, ch[0] + 12], 1.3);
  bass(M, t, ch[0] - 24, BEAT * 0.8, 1.2);
});
riser(M, BAR, BEAT * 3.4, 0.9);
for (let k = 0; k < 6; k++) kick(M, BAR + k * (BEAT / 2), 0.25 + k * 0.08);

// 2–5: Proposta. Entra a marca, entra o groove.
crash(M, 2 * BAR, 1);
stab(M, 2 * BAR, [60, 64, 67, 72], 1);
for (let b = 2; b < 6; b++) groove(M, b, { kick: b > 2 ? 0.8 : 0.5, hat: b > 3 ? 0.8 : 0, bass: 0.8, pluck: 1, clap: b > 3 ? 0.8 : 0 }, b - 2);

// 6–9: Problema. Some a festa: só um pad triste e notas soltas.
const triste = [Am, F, C, E];
for (let b = 6; b < 10; b++) {
  const ch = triste[b - 6];
  pad(M, b * BAR, ch.map((m) => m), BAR * 0.98, 1);
  pluck(M, b * BAR, ch[0] + 12, 0.8, 0, 0.6);
  pluck(M, b * BAR + BEAT * 2.5, ch[2] + 12, 0.5, 0.3, 0.6);
}
riser(M, 9 * BAR + BEAT * 2, BEAT * 2, 0.7);

// 10–21: Demonstração. Groove completo, prato em cada corte (1 jogo por compasso).
for (let b = 10; b < 22; b++) {
  crash(M, b * BAR, b === 10 || b === 18 ? 1 : 0.45);
  groove(M, b, { kick: 1, clap: 1, hat: 1, hat16: b >= 14, bass: 1, pluck: 0.9, lead: b >= 12 && b < 18 ? 1 : b >= 18 ? 0.8 : 0 }, b - 10);
}

// 22–27: Jornada. Mais leve, para a narração respirar.
for (let b = 22; b < 28; b++) groove(M, b, { kick: 0.8, hat: 0.7, bass: 0.8, pluck: 1, clap: b >= 26 ? 0.7 : 0 }, b - 22);
crash(M, 26 * BAR, 0.6);

// 28–33: Diferenciais. Groove cheio.
for (let b = 28; b < 34; b++) groove(M, b, { kick: 1, clap: 1, hat: 0.8, hat16: b >= 32, bass: 1, pluck: 0.9, lead: b >= 30 ? 0.8 : 0, jingle: b >= 32 ? 0.6 : 0 }, b - 28);
crash(M, 28 * BAR, 0.8);

// 34–39: Novidades. Quatro blocos de um compasso e meio, prato em cada corte.
for (let b = 34; b < 40; b++) groove(M, b, { kick: 0.9, clap: b >= 35 ? 0.9 : 0, hat: 0.9, hat16: true, bass: 1, pluck: 1, lead: b >= 37 ? 0.7 : 0 }, b - 34);
[34, 35.5, 37, 38.5].forEach((b) => crash(M, b * BAR, 0.6));

// 40–43: Prenda. A música para; rufar; revelação; melodrama de novela.
const P = 40 * BAR; // = 80 s (quadro 4800)
snareRoll(M, P + 1.0, P + 3.33, 1.2);
crash(M, P + 3.33, 1.1);
stab(M, P + 3.33, [57, 60, 64, 69], 0.8);
const novela = [[76, 1.5], [74, 0.5], [72, 0.5], [71, 0.5], [72, 1], [69, 2.5]];
let tn = P + 4.1;
for (const [m, d] of novela) {
  violin(M, tn, m, d * BEAT * 1.6 - 0.05, 1);
  tn += d * BEAT * 1.6;
}
[Am, Dm, E, Am].forEach((ch, k) => {
  const t = P + 4.1 + k * BEAT * 2.4;
  pad(M, t, ch.map((m) => m - 12), BEAT * 2.3, 0.9);
  ch.forEach((m) => pluck(M, t, m, 0.5, 0, 0.3));
});

// 44–46: Encerramento. Pancada, groove e acorde final.
const Z = 44 * BAR;
crash(M, Z, 1.1);
stab(M, Z, [60, 64, 67, 72], 1.2);
for (let b = 44; b < 46; b++) groove(M, b, { kick: 1, clap: 1, hat: 1, bass: 1, pluck: 1, lead: 1 }, b - 44);
kick(M, 46 * BAR, 1.2);
crash(M, 46 * BAR, 1);
stab(M, 46 * BAR, [48, 60, 64, 67, 72], 1);
pad(M, 46 * BAR, [48, 55, 60, 64, 67], BAR * 0.9, 1.6);
[72, 76, 79, 84].forEach((m, k) => pluck(M, 46 * BAR + k * 0.07, m, 0.8, k / 2 - 0.75, 0.6));

/* ---------- efeitos avulsos (cada um num arquivo, para usar em <Audio> nas cenas) ---------- */
const sfx = {
  carimbo: (b) => {
    kick(b, 0, 1.2);
    const l = lp(1200);
    add(b, 0, 0.25, (x) => l(rnd()) * Math.exp(-x * 25), 0.8);
  },
  pop: (b) => {
    let ph = 0;
    add(b, 0, 0.14, (x) => {
      ph += (300 + 1400 * (x / 0.14)) / SR;
      return Math.sin(2 * Math.PI * ph) * Math.exp(-x * 30);
    }, 0.6);
  },
  whoosh: (b) => {
    const l = lp(400);
    add(b, 0, 0.55, (x) => {
      const p = x / 0.55;
      return l(rnd(), 300 + 5000 * Math.sin(Math.PI * p)) * Math.sin(Math.PI * p) ** 2;
    }, 1.1);
  },
  toque: (b) => {
    add(b, 0, 0.08, (x) => (Math.sin(2 * Math.PI * 1800 * x) * 0.6 + rnd() * 0.3) * Math.exp(-x * 80), 0.7);
  },
  tique: (b) => add(b, 0, 0.05, (x) => Math.sin(2 * Math.PI * 2400 * x) * Math.exp(-x * 120), 0.5),
  taque: (b) => add(b, 0, 0.05, (x) => Math.sin(2 * Math.PI * 1700 * x) * Math.exp(-x * 120), 0.5),
  grilo: (b) => {
    for (let k = 0; k < 3; k++)
      add(b, k * 0.16, 0.1, (x) => Math.sin(2 * Math.PI * 4600 * x) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 90 * x)) * Math.sin((Math.PI * x) / 0.1), 0.25);
  },
  plim: (b) => {
    for (const [r, g, d] of [[1, 1, 0.8], [2.76, 0.4, 0.4], [5.4, 0.2, 0.2]]) add(b, 0, 1.2, (x) => Math.sin(2 * Math.PI * 1318 * r * x) * Math.exp(-x / d), 0.3 * g);
  },
  coracao: (b) => {
    for (const [k, m] of [84, 88, 91].entries()) pluck(b, k * 0.06, m, 1.4, 0, 0.3);
  },
  tecla: (b) => add(b, 0, 0.03, (x) => rnd() * Math.exp(-x * 200), 0.35),
};

/* ---------- gravação ---------- */
function master(buf, gain = 1) {
  // Limitador suave (tanh) depois de um ganho geral.
  for (const ch of [buf.L, buf.R]) for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i] * gain);
}
function wav(path, buf) {
  const n = buf.n;
  const out = Buffer.alloc(44 + n * 4);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + n * 4, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(2, 22);
  out.writeUInt32LE(SR, 24);
  out.writeUInt32LE(SR * 4, 28);
  out.writeUInt16LE(4, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf.L[i])) * 32767), 44 + i * 4);
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, buf.R[i])) * 32767), 46 + i * 4);
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, out);
}

master(music, 1.1);
wav(join(RAIZ, "public/audio/trilha.wav"), music);
for (const [nome, fn] of Object.entries(sfx)) {
  const b = buffer(1.3);
  fn(b);
  master(b, 1);
  wav(join(RAIZ, `public/audio/sfx-${nome}.wav`), b);
}
console.log("Trilha e efeitos gravados em public/audio/");
