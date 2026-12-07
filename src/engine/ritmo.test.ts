import { describe, expect, it } from "vitest";
import { RACE_TEXTS, SONG_NAMES } from "@/content/sala-ritmo";
import { seeded, type Player } from "./core";
import { createDigita, digitaDeadline, digitaNorm, digitaPpm, digitaWords, DIGITA_AFTER_FIRST_MS, reduceDigita, type DigitaState } from "./digita";
import { createGuitarra, guitarChart, guitarMaxScore, guitarraDeadline, GUITAR_LANES, reduceGuitarra, type GuitarraState } from "./guitarra";

const mk = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, piece: "bolota" }));
const rng = seeded(7);

describe("guitarra: riff", () => {
  it("a mesma semente gera a mesma música", () => {
    expect(guitarChart(123, "medio")).toEqual(guitarChart(123, "medio"));
    expect(guitarChart(123, "medio").notes).not.toEqual(guitarChart(124, "medio").notes);
  });
  it("notas em ordem, nas 4 trilhas, depois do compasso de entrada e antes do fim", () => {
    for (const level of ["facil", "medio", "dificil"] as const) {
      const c = guitarChart(99, level);
      expect(c.notes.length).toBeGreaterThan(20);
      for (let i = 1; i < c.notes.length; i++) expect(c.notes[i]!.t).toBeGreaterThanOrEqual(c.notes[i - 1]!.t);
      for (const n of c.notes) {
        expect(n.lane).toBeGreaterThanOrEqual(0);
        expect(n.lane).toBeLessThan(GUITAR_LANES);
        expect(n.t).toBeGreaterThanOrEqual(c.beatMs * 4 - 1);
        expect(n.t).toBeLessThan(c.durationMs);
      }
    }
  });
  it("difícil tem mais notas que fácil", () => {
    let easy = 0;
    let hard = 0;
    for (let seed = 1; seed <= 20; seed++) {
      easy += guitarChart(seed, "facil").notes.length;
      hard += guitarChart(seed, "dificil").notes.length;
    }
    expect(hard).toBeGreaterThan(easy * 1.8);
  });
});

/** Toca a rodada inteira: placares escolhidos para cada um. */
function playRound(s: GuitarraState, results: Record<string, number>) {
  const n = guitarChart(s.song.seed, s.config.level).notes.length;
  for (const id of s.duelists) {
    const score = results[id] ?? 0;
    s = reduceGuitarra(s, { type: "progress", playerId: id, now: s.startAt + 1000, live: { score, combo: 0, best: 5, hits: n, perfect: 0, misses: 0 } }, SONG_NAMES, rng);
  }
  return reduceGuitarra(s, { type: "auto", now: s.endAt, absent: [] }, SONG_NAMES, rng);
}

describe("guitarra: X1", () => {
  it("quem ganha fica, quem perde vai para o fim da fila", () => {
    let s = createGuitarra({ rounds: 5, level: "medio", mode: "x1" }, mk(4), SONG_NAMES, seeded(3), 0);
    expect(s.duelists).toHaveLength(2);
    expect(s.queue).toHaveLength(2);
    const [a, b] = s.duelists as [string, string];
    const [c, d] = s.queue as [string, string];
    s = playRound(s, { [a]: 100, [b]: 900 });
    expect(s.phase).toBe("result");
    expect(s.winners).toEqual([b]);
    expect(s.scores[b]).toBe(1);
    s = reduceGuitarra(s, { type: "next", now: 50_000, absent: [] }, SONG_NAMES, rng);
    expect(s.duelists).toEqual([b, c]);
    expect(s.queue).toEqual([d, a]);
    s = playRound(s, { [b]: 500, [c]: 100 });
    expect(s.streak[b]).toBe(2);
    expect(s.bestStreak[b]).toBe(2);
  });
  it("empate exato: ninguém pontua e quem defendia fica", () => {
    let s = createGuitarra({ rounds: 3, level: "facil", mode: "x1" }, mk(3), SONG_NAMES, seeded(4), 0);
    const [a, b] = s.duelists as [string, string];
    s = playRound(s, { [a]: 300, [b]: 300 });
    expect(s.winners).toEqual([]);
    s = reduceGuitarra(s, { type: "time-up", now: 99_000, absent: [] }, SONG_NAMES, rng);
    expect(s.duelists[0]).toBe(a);
    expect(s.duelists[1]).not.toBe(b);
  });
  it("desafiante que saiu da sala é pulado", () => {
    let s = createGuitarra({ rounds: 3, level: "facil", mode: "x1" }, mk(4), SONG_NAMES, seeded(5), 0);
    const [a, b] = s.duelists as [string, string];
    const [c, d] = s.queue as [string, string];
    s = playRound(s, { [a]: 900, [b]: 100 });
    s = reduceGuitarra(s, { type: "next", now: 60_000, absent: [c] }, SONG_NAMES, rng);
    expect(s.duelists).toEqual([a, d]);
  });
  it("placar impossível é limitado e a plateia não manda placar", () => {
    let s = createGuitarra({ rounds: 3, level: "medio", mode: "x1" }, mk(3), SONG_NAMES, seeded(6), 0);
    const chart = guitarChart(s.song.seed, "medio");
    const [a] = s.duelists as [string];
    s = reduceGuitarra(s, { type: "progress", playerId: a, now: s.startAt, live: { score: 99_999_999, combo: 9999, best: 9999, hits: 9999, perfect: 9999, misses: 0 } }, SONG_NAMES, rng);
    expect(s.live[a]!.score).toBe(guitarMaxScore(chart));
    expect(s.live[a]!.hits).toBe(chart.notes.length);
    expect(s.live[a]!.done).toBe(true);
    expect(() => reduceGuitarra(s, { type: "progress", playerId: s.queue[0]!, now: s.startAt, live: { score: 1, combo: 0, best: 0, hits: 1, perfect: 0, misses: 0 } }, SONG_NAMES, rng)).toThrow(/plateia/);
  });
  it("placar mais antigo chegando atrasado não apaga o novo", () => {
    let s = createGuitarra({ rounds: 3, level: "medio", mode: "x1" }, mk(2), SONG_NAMES, seeded(8), 0);
    const a = s.duelists[0]!;
    s = reduceGuitarra(s, { type: "progress", playerId: a, now: s.startAt, live: { score: 500, combo: 5, best: 5, hits: 5, perfect: 5, misses: 0 } }, SONG_NAMES, rng);
    s = reduceGuitarra(s, { type: "progress", playerId: a, now: s.startAt, live: { score: 200, combo: 2, best: 2, hits: 2, perfect: 2, misses: 0 } }, SONG_NAMES, rng);
    expect(s.live[a]!.score).toBe(500);
  });
  it("torcida e tomates contam para quem está tocando", () => {
    let s = createGuitarra({ rounds: 3, level: "medio", mode: "x1" }, mk(3), SONG_NAMES, seeded(9), 0);
    const [a] = s.duelists as [string];
    s = reduceGuitarra(s, { type: "cheer", playerId: s.queue[0]!, target: a, kind: "tomato", n: 4 }, SONG_NAMES, rng);
    s = reduceGuitarra(s, { type: "cheer", playerId: s.queue[0]!, target: a, kind: "fire", n: 2 }, SONG_NAMES, rng);
    expect(s.cheers[a]).toEqual({ fire: 2, tomato: 4 });
    expect(() => reduceGuitarra(s, { type: "cheer", playerId: a, target: s.queue[0]!, kind: "fire", n: 1 }, SONG_NAMES, rng)).toThrow();
  });
  it("prazo: fim da música, e no resultado o próximo começa sozinho; no fim acaba", () => {
    let s = createGuitarra({ rounds: 1, level: "facil", mode: "x1" }, mk(2), SONG_NAMES, seeded(10), 0);
    expect(guitarraDeadline(s)).toBeGreaterThan(s.endAt);
    s = reduceGuitarra(s, { type: "time-up", now: s.endAt + 3000, absent: [] }, SONG_NAMES, rng);
    expect(s.phase).toBe("result");
    s = reduceGuitarra(s, { type: "time-up", now: s.endAt + 20_000, absent: [] }, SONG_NAMES, rng);
    expect(s.phase).toBe("end");
  });
});

describe("guitarra: todos juntos", () => {
  it("todo mundo toca e leva 3, 2 e 1", () => {
    let s = createGuitarra({ rounds: 2, level: "medio", mode: "todos" }, mk(4), SONG_NAMES, seeded(11), 0);
    expect(s.duelists).toHaveLength(4);
    s = playRound(s, { p0: 100, p1: 400, p2: 300, p3: 200 });
    expect(s.gained).toEqual({ p1: 3, p2: 2, p3: 1 });
    expect(s.winners).toEqual(["p1"]);
  });
});

describe("digitação", () => {
  const text = { id: "t", text: "Olá, turma! Bora digitar." };
  const pool = [text, { id: "u", text: "Outra frase qualquer aqui." }];
  const start = (n = 3, rounds = 2) => {
    const s = createDigita({ rounds }, mk(n), pool, seeded(1), 0);
    return { ...s, text } as DigitaState;
  };
  it("compara sem acento, maiúscula ou pontuação", () => {
    expect(digitaWords(text.text)).toEqual(["Olá,", "turma!", "Bora", "digitar."]);
    expect(digitaNorm("Olá,")).toBe(digitaNorm("ola"));
  });
  it("chegada: 3, 2 e 1 pontos, e a velocidade fica guardada", () => {
    let s = start();
    const t0 = s.startAt;
    s = reduceDigita(s, { type: "progress", playerId: "p1", now: t0 + 5000, words: 4, errors: 1 }, pool, rng);
    expect(s.firstAt).toBe(t0 + 5000);
    expect(digitaDeadline(s)).toBe(t0 + 5000 + DIGITA_AFTER_FIRST_MS);
    s = reduceDigita(s, { type: "progress", playerId: "p0", now: t0 + 8000, words: 4, errors: 0 }, pool, rng);
    s = reduceDigita(s, { type: "progress", playerId: "p2", now: t0 + 9000, words: 4, errors: 0 }, pool, rng);
    s = reduceDigita(s, { type: "auto", now: t0 + 9000, absent: [] }, pool, rng);
    expect(s.phase).toBe("result");
    expect(s.gained).toEqual({ p1: 3, p0: 2, p2: 1 });
    expect(s.best.p1).toBe(digitaPpm(text.text, 5000));
  });
  it("não aceita terminar rápido demais (texto colado)", () => {
    const s = start();
    expect(() => reduceDigita(s, { type: "progress", playerId: "p0", now: s.startAt + 100, words: 4, errors: 0 }, pool, rng)).toThrow(/colar/);
  });
  it("não aceita antes da largada e não volta atrás", () => {
    let s = start();
    expect(() => reduceDigita(s, { type: "progress", playerId: "p0", now: s.startAt - 2000, words: 1, errors: 0 }, pool, rng)).toThrow();
    s = reduceDigita(s, { type: "progress", playerId: "p0", now: s.startAt + 2000, words: 3, errors: 0 }, pool, rng);
    s = reduceDigita(s, { type: "progress", playerId: "p0", now: s.startAt + 2100, words: 1, errors: 0 }, pool, rng);
    expect(s.race.p0!.words).toBe(3);
  });
  it("tempo acabou: só pontua quem terminou; depois da última corrida, fim", () => {
    let s = start(2, 1);
    s = reduceDigita(s, { type: "progress", playerId: "p0", now: s.startAt + 6000, words: 4, errors: 0 }, pool, rng);
    s = reduceDigita(s, { type: "time-up", now: s.startAt + 30_000 }, pool, rng);
    expect(s.gained).toEqual({ p0: 3 });
    s = reduceDigita(s, { type: "time-up", now: s.startAt + 50_000 }, pool, rng);
    expect(s.phase).toBe("end");
  });
  it("frases do jogo: ids únicos e tamanho bom para celular", () => {
    expect(new Set(RACE_TEXTS.map((t) => t.id)).size).toBe(RACE_TEXTS.length);
    for (const t of RACE_TEXTS) {
      expect(t.text.length).toBeGreaterThan(60);
      expect(t.text.length).toBeLessThan(180);
    }
  });
});
