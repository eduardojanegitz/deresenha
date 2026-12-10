import { describe, expect, it } from "vitest";
import { CLASSICS } from "@/content/guitarra-classicos";
import { SONG_NAMES } from "@/content/sala-ritmo";
import { analyzeAudio, mixDown, songNameFromFile } from "@/games/guitarra/analyze";
import { seeded, type Player } from "./core";
import { classicChart, createGuitarra, decodeNotes, encodeNotes, GUITAR_COUNTDOWN_MINHA_MS, GUITAR_LANES, guitarMaxScore, midiOf, parseClassic, reduceGuitarra, songChart, type GuitarCustom } from "./guitarra";

const mk = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, piece: "bolota" }));
const rng = seeded(21);

describe("guitarra: clássicos", () => {
  it("todos os compassos fecham a conta", () => {
    for (const c of CLASSICS) expect(() => parseClassic(c), c.id).not.toThrow();
  });
  it("ids únicos e nomes de nota certos", () => {
    expect(new Set(CLASSICS.map((c) => c.id)).size).toBe(CLASSICS.length);
    expect(midiOf("C4")).toBe(60);
    expect(midiOf("A4")).toBe(69);
    expect(midiOf("F#5")).toBe(78);
    expect(midiOf("Eb4")).toBe(63);
  });
  it("pista em ordem, nas 4 trilhas, depois da contagem, com duração razoável", () => {
    for (const c of CLASSICS) {
      for (const level of ["facil", "medio", "dificil"] as const) {
        const ch = classicChart(c.id, level);
        expect(ch.notes.length, `${c.id} ${level}`).toBeGreaterThan(15);
        expect(ch.durationMs, c.id).toBeGreaterThan(18_000);
        expect(ch.durationMs, c.id).toBeLessThan(75_000);
        for (let i = 1; i < ch.notes.length; i++) expect(ch.notes[i]!.t).toBeGreaterThanOrEqual(ch.notes[i - 1]!.t);
        for (const n of ch.notes) {
          expect(n.lane).toBeGreaterThanOrEqual(0);
          expect(n.lane).toBeLessThan(GUITAR_LANES);
          expect(n.t).toBeGreaterThanOrEqual(ch.measureSteps * ch.stepMs - 1);
          expect(n.t).toBeLessThan(ch.durationMs);
        }
      }
    }
  });
  it("Pesado tem mais notas que Fácil", () => {
    for (const c of CLASSICS) expect(classicChart(c.id, "dificil").notes.length, c.id).toBeGreaterThan(classicChart(c.id, "facil").notes.length);
  });
  it("a melodia sobe e desce nas trilhas: nota mais aguda nunca fica à esquerda de uma mais grave", () => {
    const ch = classicChart("ode-alegria", "medio");
    const byPitch = new Map<number, number>();
    for (const n of ch.notes) byPitch.set(n.pitch, n.lane);
    const pitches = [...byPitch.keys()].sort((a, b) => a - b);
    for (let i = 1; i < pitches.length; i++) expect(byPitch.get(pitches[i]!)!).toBeGreaterThanOrEqual(byPitch.get(pitches[i - 1]!)!);
  });
  it("clássicos têm notas longas e, fora do Fácil, scratch no começo das frases", () => {
    for (const c of CLASSICS) {
      const medio = classicChart(c.id, "medio");
      const facil = classicChart(c.id, "facil");
      expect(facil.notes.some((n) => n.scratch)).toBe(false);
      for (const n of medio.notes) if (n.len) expect(n.len).toBeGreaterThanOrEqual(350);
      expect(guitarMaxScore(medio)).toBeGreaterThan(medio.notes.length * 100);
    }
    expect(CLASSICS.some((c) => classicChart(c.id, "medio").notes.some((n) => n.len))).toBe(true);
    expect(CLASSICS.some((c) => classicChart(c.id, "medio").notes.some((n) => n.scratch))).toBe(true);
  });
  it("a partida sorteia clássicos sem repetir", () => {
    let s = createGuitarra({ rounds: 10, level: "medio", mode: "todos", playlist: "classicos" }, mk(2), SONG_NAMES, rng, 0);
    const seen = new Set<string>();
    for (let r = 0; r < CLASSICS.length; r++) {
      expect(s.song.kind).toBe("classico");
      expect(s.song.credit).toBeTruthy();
      seen.add(s.song.classic!);
      expect(songChart(s.song, "medio")).toBe(classicChart(s.song.classic!, "medio"));
      s = reduceGuitarra(s, { type: "time-up", now: s.endAt + 5000, absent: [] }, SONG_NAMES, rng);
      s = reduceGuitarra(s, { type: "time-up", now: s.endAt + 99_000, absent: [] }, SONG_NAMES, rng);
    }
    expect(seen.size).toBe(CLASSICS.length);
  });
});

describe("guitarra: sua música", () => {
  const notes = Array.from({ length: 40 }, (_, i) => ({ t: 1000 + i * 400, lane: i % 4 }));
  const custom: GuitarCustom = { key: "m-abc-123", notes: encodeNotes(notes), durationMs: 30_000, bpm: 150, beatOffset: 120 };

  it("notas vão e voltam pelo texto curto", () => {
    const withChord = [...notes.slice(0, 3), { t: notes[2]!.t, lane: 3 }];
    expect(decodeNotes(encodeNotes(withChord))).toEqual(withChord);
    expect(decodeNotes("xx")).toBeNull();
    expect(decodeNotes("1z9")).toBeNull();
  });
  it("começa esperando a música, e o relógio só anda quando ela chega", () => {
    let s = createGuitarra({ rounds: 2, level: "medio", mode: "x1", playlist: "minha" }, mk(3), SONG_NAMES, rng, 1000);
    expect(s.phase).toBe("pick");
    expect(s.duelists).toHaveLength(2);
    expect(() => reduceGuitarra(s, { type: "progress", playerId: s.duelists[0]!, now: 2000, live: { score: 0, combo: 0, best: 0, hits: 0, perfect: 0, misses: 0 } }, SONG_NAMES, rng)).toThrow();
    s = reduceGuitarra(s, { type: "song", now: 50_000, name: "  Minha música  ", custom }, SONG_NAMES, rng);
    expect(s.phase).toBe("play");
    expect(s.song.name).toBe("Minha música");
    expect(s.startAt).toBe(50_000 + GUITAR_COUNTDOWN_MINHA_MS);
    expect(s.endAt).toBe(s.startAt + 30_000);
    const ch = songChart(s.song, s.config.level);
    expect(ch.backing).toBe(false);
    expect(ch.notes).toHaveLength(40);
    // O placar parcial é conferido contra as notas da música trazida.
    const id = s.duelists[0]!;
    s = reduceGuitarra(s, { type: "progress", playerId: id, now: s.startAt + 5000, live: { score: 999_999, combo: 0, best: 0, hits: 999, perfect: 0, misses: 0 } }, SONG_NAMES, rng);
    expect(s.live[id]!.hits).toBe(40);
    // Próxima rodada volta a esperar uma música.
    s = reduceGuitarra(s, { type: "time-up", now: s.endAt + 5000, absent: [] }, SONG_NAMES, rng);
    s = reduceGuitarra(s, { type: "next", now: s.endAt + 6000, absent: [] }, SONG_NAMES, rng);
    expect(s.phase).toBe("pick");
    expect(s.song.custom).toBeUndefined();
  });
  it("recusa música estranha", () => {
    const s = createGuitarra({ rounds: 1, level: "facil", mode: "todos", playlist: "minha" }, mk(2), SONG_NAMES, rng, 0);
    const bad = (c: Partial<GuitarCustom>) => () => reduceGuitarra(s, { type: "song", now: 1, name: "x", custom: { ...custom, ...c } }, SONG_NAMES, rng);
    expect(bad({ durationMs: 5000 })).toThrow();
    expect(bad({ durationMs: 20 * 60_000 })).toThrow();
    expect(bad({ notes: "abc" })).toThrow();
    expect(bad({ notes: encodeNotes(notes.slice(0, 3)) })).toThrow();
    expect(bad({ durationMs: 16_000 })).toThrow(); // última nota depois do fim
    expect(bad({ key: "../../etc" })).toThrow();
    expect(() => reduceGuitarra(s, { type: "song", now: 1, name: "   ", custom }, SONG_NAMES, rng)).toThrow();
  });
  it("só aceita música na hora de escolher", () => {
    const s = createGuitarra({ rounds: 1, level: "facil", mode: "todos", playlist: "riffs" }, mk(2), SONG_NAMES, rng, 0);
    expect(() => reduceGuitarra(s, { type: "song", now: 1, name: "x", custom }, SONG_NAMES, rng)).toThrow();
  });
});

describe("guitarra: análise do áudio", () => {
  /** Batida sintética: pancadas curtas de ruído a 120 bpm (uma a cada 500 ms). */
  function clicks(seconds: number, rate = 11025, bpm = 120) {
    const data = new Float32Array(seconds * rate);
    const r = seeded(5);
    const every = (60 / bpm) * rate;
    const hits: number[] = [];
    for (let at = rate * 0.25; at < data.length - 2000; at += every) {
      hits.push((at / rate) * 1000);
      for (let i = 0; i < 900; i++) data[Math.floor(at) + i] = (r() * 2 - 1) * Math.exp(-i / 180);
    }
    return { data, rate, hits };
  }
  it("acha o andamento e põe as notas em cima das batidas", async () => {
    const { data, rate, hits } = clicks(24);
    const a = await analyzeAudio(data, rate, "medio");
    expect(Math.abs(a.bpm - 120)).toBeLessThan(3);
    expect(a.notes.length).toBeGreaterThan(20);
    const near = a.notes.filter((n) => hits.some((h) => Math.abs(h - n.t) < 40)).length;
    expect(near / a.notes.length).toBeGreaterThan(0.9);
    for (const n of a.notes) expect(n.lane).toBeGreaterThanOrEqual(0);
    expect(a.durationMs).toBe(24_000);
  });
  /** Notas de verdade (seno com harmônicos), com ataque, numa sequência de alturas MIDI. */
  function melody(midis: number[], gapMs: number, rate = 11025, startMs = 1000) {
    const data = new Float32Array(Math.ceil(((startMs + gapMs * (midis.length + 2)) / 1000) * rate));
    const hits: number[] = [];
    midis.forEach((m, k) => {
      const at = Math.floor(((startMs + k * gapMs) / 1000) * rate);
      hits.push((at / rate) * 1000);
      const hz = 440 * 2 ** ((m - 69) / 12);
      const len = Math.floor((gapMs / 1000) * rate * 0.9);
      for (let i = 0; i < len; i++) {
        const tt = i / rate;
        const env = Math.min(1, i / 40, (len - i) / 300) * Math.exp(-tt * 3);
        data[at + i] = env * (0.6 * Math.sin(2 * Math.PI * hz * tt) + 0.3 * Math.sin(4 * Math.PI * hz * tt) + 0.15 * Math.sin(6 * Math.PI * hz * tt));
      }
    });
    return { data, rate, hits };
  }
  it("segue música que acelera: as notas continuam em cima das batidas", async () => {
    const rate = 11025;
    const data = new Float32Array(40 * rate);
    const r = seeded(9);
    const hits: number[] = [];
    let at = rate * 0.5;
    while (at < data.length - 2000) {
      hits.push((at / rate) * 1000);
      for (let i = 0; i < 900; i++) data[Math.floor(at) + i] = (r() * 2 - 1) * Math.exp(-i / 180);
      const bpm = 110 + (20 * at) / data.length; // de 110 a 130 bpm
      at += (60 / bpm) * rate;
    }
    const a = await analyzeAudio(data, rate, "medio");
    expect(a.notes.length).toBeGreaterThan(40);
    const near = a.notes.filter((n) => hits.some((h) => Math.abs(h - n.t) < 35)).length;
    expect(near / a.notes.length).toBeGreaterThan(0.9);
  });
  it("a trilha segue a melodia: subiu vai para a direita, desceu para a esquerda", async () => {
    const up = [48, 52, 55, 60];
    const seq = Array.from({ length: 12 }, (_, k) => (k % 2 ? [...up].reverse() : up)).flat();
    const { data, rate, hits } = melody(seq, 500);
    const a = await analyzeAudio(data, rate, "medio");
    const lanes = hits.map((h) => a.notes.find((n) => Math.abs(n.t - h) < 40)?.lane);
    let right = 0;
    let total = 0;
    for (let k = 1; k < seq.length; k++) {
      const x = lanes[k - 1];
      const y = lanes[k];
      if (x === undefined || y === undefined || seq[k] === seq[k - 1]) continue;
      total++;
      if (Math.sign(y - x) === Math.sign(seq[k]! - seq[k - 1]!)) right++;
    }
    expect(total).toBeGreaterThan(30);
    expect(right / total).toBeGreaterThan(0.8);
  });
  it("parte agitada tem mais notas que a parte calma", async () => {
    const rate = 11025;
    const data = new Float32Array(32 * rate);
    const r = seeded(3);
    // 16 s calmos (uma pancada fraca por batida) e 16 s agitados (quatro fortes por batida).
    for (let at = rate * 0.5; at < data.length - 2000; ) {
      const busy = at > 16 * rate;
      for (let i = 0; i < 700; i++) data[Math.floor(at) + i] = (r() * 2 - 1) * Math.exp(-i / 150) * (busy ? 1 : 0.35);
      at += (busy ? 0.125 : 0.5) * rate;
    }
    const a = await analyzeAudio(data, rate, "dificil");
    const calm = a.notes.filter((n) => n.t < 16_000).length;
    const busy = a.notes.filter((n) => n.t >= 16_000).length;
    expect(busy).toBeGreaterThan(calm * 1.5);
  });
  it("acha o ataque exato: notas a poucos ms da pancada", async () => {
    const { data, rate, hits } = clicks(24, 11025, 117);
    const a = await analyzeAudio(data, rate, "medio");
    const close = a.notes.filter((n) => hits.some((h) => Math.abs(h - n.t) <= 8)).length;
    expect(close / a.notes.length).toBeGreaterThan(0.9);
    const m = melody([48, 52, 55, 60, 57, 53, 50, 55], 545);
    const b = await analyzeAudio(m.data, m.rate, "medio");
    const closeM = b.notes.filter((n) => m.hits.some((h) => Math.abs(h - n.t) <= 12)).length;
    expect(closeM / b.notes.length).toBeGreaterThan(0.9);
  });
  it("som que continua vira nota longa; virada para parte forte vira scratch", async () => {
    const rate = 11025;
    const data = new Float32Array(40 * rate);
    const r = seeded(4);
    const hits: number[] = [];
    // 0 a 20 s: notas compridas e calmas (1,8 s de som a cada 2 s). Depois: pancadas fortes.
    for (let k = 0; k < 10; k++) {
      const at = Math.floor((0.5 + 2 * k) * rate);
      hits.push((at / rate) * 1000);
      const len = Math.floor(1.8 * rate);
      for (let i = 0; i < len; i++) data[at + i] = 0.3 * Math.min(1, i / 30, (len - i) / 400) * Math.sin((2 * Math.PI * 220 * i) / rate);
    }
    for (let at = 20 * rate; at < data.length - 2000; at += 0.25 * rate) {
      for (let i = 0; i < 900; i++) data[Math.floor(at) + i] = (r() * 2 - 1) * Math.exp(-i / 200);
    }
    const a = await analyzeAudio(data, rate, "medio");
    const holds = a.notes.filter((n) => n.len && n.t < 20_000);
    expect(holds.length).toBeGreaterThanOrEqual(3);
    for (const h of holds) expect(h.len!).toBeGreaterThan(1000);
    expect(a.notes.some((n) => n.scratch && Math.abs(n.t - 20_000) < 300)).toBe(true);
    // Notas longas e scratch viajam pela sala sem perder nada.
    expect(decodeNotes(encodeNotes(a.notes))).toEqual(a.notes);
  });
  it("mixDown junta canais e reduz a taxa", () => {
    const l = new Float32Array(44100).fill(1);
    const r = new Float32Array(44100).fill(0);
    const { data, rate } = mixDown([l, r], 44100);
    expect(rate).toBe(11025);
    expect(data.length).toBe(11025);
    expect(data[100]).toBeCloseTo(0.5);
  });
  it("nome da música vem do arquivo", () => {
    expect(songNameFromFile("Minha_Banda - Musica.mp3")).toBe("Minha Banda - Musica");
    expect(songNameFromFile(".mp3")).toBe("Música da turma");
  });
});
