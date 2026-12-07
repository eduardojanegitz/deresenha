import { describe, expect, it } from "vitest";
import { seeded, type Player } from "./core";
import { canTruco, cardStrength, createTruco, handWinner, manilhaRank, reduceTruco, teamOf, TRUCO_PAUSE_MS, trucoDeck, viewTrucoFor, type TrucoState } from "./truco";

const mk = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, piece: "bolota" }));

/** Mesa com cartas escolhidas a dedo (lugar 0 abre). */
function rig(n: number, hands: string[][], vira: string | null = "7o", over: Partial<TrucoState> = {}): TrucoState {
  const s = createTruco({ variant: vira ? "paulista" : "mineiro", seconds: 25 }, mk(n), seeded(1), 0);
  const seats = s.players.map((p) => p.id).sort();
  return { ...s, seats, cards: Object.fromEntries(seats.map((id, i) => [id, hands[i]!])), vira, turn: 0, leader: 0, phase: "play", elevenTeam: null, iron: false, stake: 1, ...over };
}
const play = (s: TrucoState, index = 0, covered = false, now = 1) => reduceTruco(s, { type: "play", playerId: s.seats[s.turn]!, index, covered, now }, seeded(2));

describe("cartas", () => {
  it("baralho de 40 sem 8, 9 e 10", () => {
    const d = trucoDeck();
    expect(d).toHaveLength(40);
    expect(new Set(d).size).toBe(40);
  });
  it("manilha é a força seguinte à vira, e depois do 3 vem o 4", () => {
    expect(manilhaRank("7o")).toBe("Q");
    expect(manilhaRank("3c")).toBe("4");
    expect(manilhaRank("K")).toBe("A");
  });
  it("ordem das manilhas no Paulista: ouros < espadas < copas < paus", () => {
    const v = "7o";
    expect(cardStrength("Qp", "paulista", v)).toBeGreaterThan(cardStrength("Qc", "paulista", v));
    expect(cardStrength("Qc", "paulista", v)).toBeGreaterThan(cardStrength("Qe", "paulista", v));
    expect(cardStrength("Qe", "paulista", v)).toBeGreaterThan(cardStrength("Qo", "paulista", v));
    expect(cardStrength("Qo", "paulista", v)).toBeGreaterThan(cardStrength("3p", "paulista", v));
    expect(cardStrength("3o", "paulista", v)).toBeGreaterThan(cardStrength("2p", "paulista", v));
    expect(cardStrength("Jo", "paulista", v)).toBeGreaterThan(cardStrength("4p", "paulista", v));
  });
  it("Mineiro: 4♣ > 7♥ > A♠ > 7♦ > 3", () => {
    const st = (c: string) => cardStrength(c, "mineiro", null);
    expect(st("4p")).toBeGreaterThan(st("7c"));
    expect(st("7c")).toBeGreaterThan(st("Ae"));
    expect(st("Ae")).toBeGreaterThan(st("7o"));
    expect(st("7o")).toBeGreaterThan(st("3p"));
    expect(st("4o")).toBe(0);
  });
});

describe("quem leva a mão", () => {
  it("segue as regras de empate", () => {
    expect(handWinner([0])).toBeUndefined();
    expect(handWinner([0, 0])).toBe(0);
    expect(handWinner([null, 1])).toBe(1);
    expect(handWinner([1, null])).toBe(1);
    expect(handWinner([0, 1])).toBeUndefined();
    expect(handWinner([0, 1, 1])).toBe(1);
    expect(handWinner([0, 1, null])).toBe(0);
    expect(handWinner([null, null])).toBeUndefined();
    expect(handWinner([null, null, 0])).toBe(0);
    expect(handWinner([null, null, null])).toBeNull();
  });
});

describe("partida", () => {
  it("2, 4 ou 6 na mesa; quem sobra vai para a plateia", () => {
    for (const [n, seats] of [
      [2, 2],
      [3, 2],
      [5, 4],
      [7, 6],
    ] as const) {
      const s = createTruco({ variant: "paulista", seconds: 0 }, mk(n), seeded(n), 0);
      expect(s.seats).toHaveLength(seats);
      expect(s.audience).toHaveLength(n - seats);
      expect(s.players).toHaveLength(seats);
      Object.values(s.cards).forEach((c) => expect(c).toHaveLength(3));
    }
  });

  it("2x2: time que fizer duas vazas leva a mão; mão seguinte começa sozinha", () => {
    // Vira 7♦ → manilha Q. Lugares 0 e 2 = time 0.
    let s = rig(4, [["3o", "3e", "4o"], ["2o", "4e", "5o"], ["Ko", "5e", "6o"], ["Ao", "6e", "7c"]]);
    s = play(play(play(play(s)))); // 3♦ ganha
    expect(s.rounds[0]!.winner).toBe(0);
    expect(s.turn).toBe(0); // quem levou abre
    s = play(play(play(play(s)))); // 3♠ ganha
    expect(s.phase).toBe("hand-end");
    expect(s.teamScores).toEqual([1, 0]);
    expect(s.scores.p0).toBe(1);
    expect(s.scores.p1).toBe(0);
    s = reduceTruco(s, { type: "time-up", now: 1 + TRUCO_PAUSE_MS }, seeded(3));
    expect(s.phase).toBe("play");
    expect(s.hand).toBe(2);
  });

  it("empate na vaza: cangou, e a próxima decide", () => {
    let s = rig(2, [["3o", "4e", "5o"], ["3e", "Ko", "4o"]]);
    s = play(play(s));
    expect(s.rounds[0]!.winner).toBeNull();
    s = play(play(s, 1)); // p0 joga 5♦? índice 1 de [4e,5o] = 5o; p1 joga Ko
    expect(s.phase).toBe("hand-end");
    expect(s.last?.winner).toBe(1);
  });

  it("truco: pede 3, o outro time pode aumentar; correr dá o valor de antes", () => {
    let s = rig(2, [["3o", "4e", "5o"], ["3e", "Ko", "4o"]]);
    expect(canTruco(s, "p0")).toBe(true);
    expect(canTruco(s, "p1")).toBe(false); // não é a vez
    s = reduceTruco(s, { type: "truco", playerId: "p0", now: 1 }, seeded(2));
    expect(() => play(s)).toThrow();
    expect(() => reduceTruco(s, { type: "answer", playerId: "p0", choice: "accept", now: 1 }, seeded(2))).toThrow();
    s = reduceTruco(s, { type: "answer", playerId: "p1", choice: "raise", now: 2 }, seeded(2));
    expect(s.stake).toBe(3);
    expect(s.pending).toMatchObject({ team: 1, to: 6 });
    s = reduceTruco(s, { type: "answer", playerId: "p0", choice: "run", now: 3 }, seeded(2));
    expect(s.phase).toBe("hand-end");
    expect(s.teamScores).toEqual([0, 3]);
    expect(s.last).toMatchObject({ reason: "ran", ranId: "p0" });
    expect(s.stats.trucos).toMatchObject({ p0: 1, p1: 1 });
  });

  it("quem trucou não pode aumentar de novo em seguida", () => {
    let s = rig(2, [["3o", "4e", "5o"], ["3e", "Ko", "4o"]]);
    s = reduceTruco(s, { type: "truco", playerId: "p0", now: 1 }, seeded(2));
    s = reduceTruco(s, { type: "answer", playerId: "p1", choice: "accept", now: 2 }, seeded(2));
    expect(s.stake).toBe(3);
    expect(canTruco(s, "p0")).toBe(false);
    s = play(s); // vez do p1
    expect(canTruco(s, "p1")).toBe(true);
  });

  it("tempo esgotado: joga a carta mais fraca; truco sem resposta é aceito", () => {
    let s = rig(2, [["3o", "4e", "Qp"], ["3e", "Ko", "4o"]]);
    s = reduceTruco(s, { type: "time-up", now: 30_000 }, seeded(2));
    expect(s.table[0]!.card).toBe("4e");
    s = reduceTruco(s, { type: "truco", playerId: "p1", now: 30_001 }, seeded(2));
    s = reduceTruco(s, { type: "time-up", now: 60_000 }, seeded(2));
    expect(s.pending).toBeNull();
    expect(s.stake).toBe(3);
  });

  it("carta coberta só da segunda vaza em diante e não vale nada", () => {
    let s = rig(2, [["3o", "4e", "Qp"], ["3e", "Ko", "4o"]]);
    expect(() => play(s, 0, true)).toThrow();
    s = play(play(s, 1)); // 4♠ x 3♠: p1 leva
    s = play(s, 0); // p1 abre com 3♠? (lugar 1)
    s = play(s, 1, true); // p0 cobre a manilha Q♣
    expect(s.phase).toBe("hand-end");
    expect(s.last?.winner).toBe(1);
    expect(viewTrucoFor(s, "p1").rounds[1]!.plays.find((p) => p.playerId === "p0")!.card).toBeNull();
  });

  it("mão de onze: o time decide; correr dá 1 ao outro; jogar vale 3 sem truco", () => {
    const base = rig(4, [["3o", "3e", "4o"], ["2o", "4e", "5o"], ["Ko", "5e", "6o"], ["Ao", "6e", "7c"]], "7o", { phase: "eleven", elevenTeam: 0, teamScores: [11, 5] });
    const v = viewTrucoFor(base, "p0");
    expect(v.partnerCards).toEqual({ p2: ["Ko", "5e", "6o"] });
    expect(viewTrucoFor(base, "p1").partnerCards).toBeNull();
    expect(() => reduceTruco(base, { type: "eleven", playerId: "p1", play: true, now: 1 }, seeded(2))).toThrow();
    const ran = reduceTruco(base, { type: "eleven", playerId: "p2", play: false, now: 1 }, seeded(2));
    expect(ran.teamScores).toEqual([11, 6]);
    const go = reduceTruco(base, { type: "eleven", playerId: "p0", play: true, now: 1 }, seeded(2));
    expect(go.stake).toBe(3);
    expect(canTruco(go, "p0")).toBe(false);
  });

  it("mão de ferro: ninguém vê as próprias cartas", () => {
    const s = rig(2, [["3o", "4e", "Qp"], ["3e", "Ko", "4o"]], "7o", { iron: true, teamScores: [11, 11] });
    expect(viewTrucoFor(s, "p0").myCards).toEqual([null, null, null]);
    expect(canTruco(s, "p0")).toBe(false);
  });

  it("partida acaba em 12 (sem passar de 12)", () => {
    let s = rig(2, [["3o", "2o", "4e"], ["4o", "5o", "6o"]], "7o", { teamScores: [10, 0], stake: 3 });
    s = play(play(s)); // 3♦ x 4♦
    s = play(play(s)); // 2♦ x 5♦
    expect(s.phase).toBe("end");
    expect(s.teamScores).toEqual([12, 0]);
    expect(s.deadline).toBeNull();
  });

  it("sinal do parceiro aparece só para o parceiro", () => {
    let s = rig(4, [["3o", "3e", "4o"], ["2o", "4e", "5o"], ["Ko", "5e", "6o"], ["Ao", "6e", "7c"]]);
    s = reduceTruco(s, { type: "signal", playerId: "p0", idx: 0, now: 5 }, seeded(2));
    expect(viewTrucoFor(s, "p2").signals.p0!.idx).toBe(0);
    expect(viewTrucoFor(s, "p1").signals.p0!.idx).toBe(-1);
    expect(teamOf(s, "p2")).toBe(0);
  });

  it("quem saiu: joga sozinho a carta mais fraca", () => {
    let s = rig(2, [["3o", "4e", "Qp"], ["3e", "Ko", "4o"]]);
    s = reduceTruco(s, { type: "auto", now: 1, absent: ["p0"] }, seeded(2));
    expect(s.table).toHaveLength(1);
    expect(s.table[0]!.card).toBe("4e");
  });
});
