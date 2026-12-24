import { describe, expect, it } from "vitest";
import { CLUB_BY_ID, FOOTBALLER_BY_ID, FOOTBALLERS, fits, NATIONS } from "@/content/futebol";
import { seeded, type Player } from "./core";
import { BINGO_LINES, BINGO_LIVES, bingoFits, bingoFootballer, createBingo, makeCard, makeDeck, reduceBingo, viewBingoFor, type BingoState } from "./bingo";
import { createGrade, gradeAnswers, makeGrid, reduceGrade, type GradeState } from "./grade";

const mk = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, piece: "bolota" }));

describe("banco de futebol", () => {
  it("ids únicos, clubes e países existem", () => {
    expect(new Set(FOOTBALLERS.map((f) => f.id)).size).toBe(FOOTBALLERS.length);
    for (const f of FOOTBALLERS) {
      for (const c of f.clubs) expect(CLUB_BY_ID.has(c), `${f.name}: clube ${c}`).toBe(true);
      expect(NATIONS[f.nat], `${f.name}: país ${f.nat}`).toBeTruthy();
    }
  });
  it("fatos conhecidos batem", () => {
    const by = (n: string) => FOOTBALLERS.find((f) => f.name === n)!;
    expect(fits(by("Pelé"), "club:santos")).toBe(true);
    expect(fits(by("Pelé"), "tag:eu")).toBe(false);
    expect(fits(by("Ronaldinho Gaúcho"), "tag:libertadores")).toBe(true);
    expect(fits(by("Lionel Messi"), "tag:eu")).toBe(true);
    expect(fits(by("Zico"), "tag:eu")).toBe(true);
    // Corrigidos na conferência de dez/2026.
    expect(fits(by("Samuel Eto'o"), "club:realmadrid")).toBe(true);
    expect(fits(by("Deco"), "club:corinthians")).toBe(true);
    expect(fits(by("Lamine Yamal"), "tag:copa")).toBe(true);
    expect(fits(by("Cesc Fàbregas"), "tag:champions")).toBe(false);
  });
});

describe("bingo: cartela e baralho", () => {
  it("16 casas diferentes e todas com resposta no baralho", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rng = seeded(seed);
      const cells = makeCard(rng);
      expect(cells).toHaveLength(16);
      expect(new Set(cells).size).toBe(16);
      const deck = makeDeck(rng, cells, 36);
      expect(new Set(deck).size).toBe(deck.length);
      for (const c of cells) expect(deck.some((id) => fits(FOOTBALLER_BY_ID.get(id)!, c)), `${seed}: ${c}`).toBe(true);
    }
  });
});

/** Coloca o jogador da vez numa casa certa (ou numa errada). */
const cellFor = (s: BingoState, id: string, right = true) => {
  const okCells = bingoFits(s);
  const board = s.boards[id]!;
  return right ? okCells.find((i) => board[i] === null) ?? null : board.findIndex((x, i) => x === null && !okCells.includes(i));
};

describe("bingo: partida", () => {
  it("acerto marca e pontua; erro tira vida; todos escolheram: revela; depois o próximo", () => {
    let s = createBingo({ seconds: 10, deck: 36 }, mk(2), seeded(3), 0);
    const right = cellFor(s, "p0");
    const wrong = cellFor(s, "p1", false);
    s = reduceBingo(s, { type: "pick", playerId: "p0", cell: right, now: 1 });
    if (right !== null) {
      expect(s.boards.p0![right]).toBe(bingoFootballer(s)!.id);
      expect(s.scores.p0).toBe(1);
    }
    // O outro não vê onde o p0 marcou enquanto escolhe.
    expect(viewBingoFor(s, "p1").picks.p0).toBe("done");
    expect(viewBingoFor(s, "p1").boards.p0!.every((x) => x === null)).toBe(true);
    s = reduceBingo(s, { type: "pick", playerId: "p1", cell: wrong, now: 2 });
    expect(s.lives.p1).toBe(BINGO_LIVES - 1);
    s = reduceBingo(s, { type: "auto", now: 3, absent: [] });
    expect(s.phase).toBe("reveal");
    s = reduceBingo(s, { type: "time-up", now: 5000 });
    expect(s.phase).toBe("pick");
    expect(s.pos).toBe(1);
  });
  it("linha completa é BINGO (+3, e +3 para o primeiro); cartela cheia acaba", () => {
    let s = createBingo({ seconds: 10, deck: 36 }, mk(1), seeded(4), 0);
    // Cartela quase pronta: só falta uma casa da primeira linha.
    const f = bingoFootballer(s)!;
    const target = s.cells.findIndex((c) => fits(f, c));
    const line = BINGO_LINES.find((l) => l.includes(target))!;
    s = { ...s, boards: { p0: s.boards.p0!.map((_, i) => (line.includes(i) && i !== target ? "x" : null)) } };
    s = reduceBingo(s, { type: "pick", playerId: "p0", cell: target, now: 1 });
    expect(s.bingos).toEqual(["p0"]);
    expect(s.firstLine).toBe("p0");
    expect(s.scores.p0).toBe(1 + 3 + 3);
    let full: BingoState = { ...s, phase: "pick", picks: {}, boards: { p0: s.boards.p0!.map((x, i) => (i === target ? null : (x ?? "x"))) }, lines: { p0: [] } };
    full = reduceBingo(full, { type: "pick", playerId: "p0", cell: target, now: 2 });
    expect(full.full).toEqual(["p0"]);
    full = reduceBingo(full, { type: "auto", now: 3, absent: [] });
    full = reduceBingo(full, { type: "next", now: 4 });
    expect(full.phase).toBe("end");
  });
  it("sem vidas não escolhe mais; casa ocupada não aceita", () => {
    let s = createBingo({ seconds: 10, deck: 36 }, mk(1), seeded(5), 0);
    s = { ...s, lives: { p0: 0 } };
    expect(() => reduceBingo(s, { type: "pick", playerId: "p0", cell: 0, now: 1 })).toThrow(/vidas/);
  });
});

describe("grade", () => {
  it("toda grade sorteada tem resposta em todos os quadrados", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { rows, cols } = makeGrid(seeded(seed));
      expect(new Set([...rows, ...cols]).size).toBe(6);
      for (const r of rows) for (const c of cols) expect(gradeAnswers(r, c).length, `${seed}: ${r} x ${c}`).toBeGreaterThan(0);
    }
  });
  const answerFor = (s: GradeState, cell: number) => gradeAnswers(s.rows[Math.floor(cell / 3)]!, s.cols[cell % 3]!).find((f) => !s.used.includes(f.id))!.id;
  it("times se revezam; três em linha ganha", () => {
    let s = createGrade({ rounds: 1, seconds: 25 }, mk(2), seeded(6), 0);
    const [a] = s.teams[0];
    const [b] = s.teams[1];
    expect(() => reduceGrade(s, { type: "answer", playerId: b!, cell: 0, fid: answerFor(s, 0), now: 1 }, seeded(1))).toThrow(/vez/);
    for (const [who, cell] of [
      [a, 0],
      [b, 3],
      [a, 1],
      [b, 4],
      [a, 2],
    ] as [string, number][]) {
      s = reduceGrade(s, { type: "answer", playerId: who, cell, fid: answerFor(s, cell), now: 1 }, seeded(1));
    }
    expect(s.phase).toBe("result");
    expect(s.winner).toBe(0);
    expect(s.winLine).toEqual([0, 1, 2]);
    expect(s.scores[a!]).toBe(3);
    s = reduceGrade(s, { type: "next", now: 2 }, seeded(1));
    expect(s.phase).toBe("end");
  });
  it("erro, jogador repetido e tempo esgotado passam a vez", () => {
    let s = createGrade({ rounds: 2, seconds: 25 }, mk(2), seeded(7), 0);
    const [a] = s.teams[0];
    const [b] = s.teams[1];
    const fid = answerFor(s, 0);
    s = reduceGrade(s, { type: "answer", playerId: a!, cell: 0, fid, now: 1 }, seeded(1));
    s = reduceGrade(s, { type: "answer", playerId: b!, cell: 1, fid, now: 2 }, seeded(1));
    expect(s.last?.reason).toBe("used");
    expect(s.turn).toBe(0);
    s = reduceGrade(s, { type: "time-up", now: 30_000 }, seeded(1));
    expect(s.turn).toBe(1);
    expect(s.last?.reason).toBe("time");
  });
  it("sozinho: 12 tentativas, pontua os quadrados preenchidos", () => {
    let s = createGrade({ rounds: 1, seconds: 0 }, mk(1), seeded(8), 0);
    expect(s.solo).toBe(true);
    s = reduceGrade(s, { type: "answer", playerId: "p0", cell: 4, fid: answerFor(s, 4), now: 1 }, seeded(1));
    const wrong = FOOTBALLERS.find((f) => !fits(f, s.rows[0]!) || !fits(f, s.cols[0]!))!.id;
    s = reduceGrade(s, { type: "answer", playerId: "p0", cell: 0, fid: wrong, now: 2 }, seeded(1));
    expect(s.tries).toBe(10);
    s = reduceGrade(s, { type: "pass", playerId: "p0", now: 3 }, seeded(1));
    expect(s.phase).toBe("result");
    expect(s.scores.p0).toBe(1);
  });
});
