import { describe, expect, it } from "vitest";
import { bestDjSet, createDjBattle, djSetPoints, DJ_INTRO_MS, DJ_VOTE_MS, reduceDjBattle, viewDjBattleFor, type DjBattleState } from "./batalha-dj";
import type { Player } from "./core";

const players: Player[] = ["ana", "bia", "cau"].map((id) => ({ id, name: id, piece: "bolota" }));
const fresh = (mode: "batalha" | "festa" = "batalha") => createDjBattle({ rounds: 1, seconds: 60, mode }, players, "ana", 0);
const noAbsent: string[] = [];

describe("Batalha de DJ", () => {
  it("cada um é DJ uma vez por rodada, na ordem", () => {
    const s = createDjBattle({ rounds: 2, seconds: 60, mode: "batalha" }, players, "ana", 0);
    expect(s.order).toEqual(["ana", "bia", "cau", "ana", "bia", "cau"]);
    expect(s.dj).toBe("ana");
    expect(s.phase).toBe("intro");
  });

  it("set completo: começa, torcida, pedido, nota e pontos", () => {
    let s = fresh();
    expect(() => reduceDjBattle(s, { type: "start", playerId: "bia", now: 1 })).toThrow();
    s = reduceDjBattle(s, { type: "start", playerId: "ana", now: 1000 });
    expect(s.phase).toBe("set");
    expect(s.endsAt).toBe(61_000);
    s = reduceDjBattle(s, { type: "cheer", playerId: "bia", counts: { fire: 30, drop: 2 } });
    expect(s.crowd.fire).toBe(20); // no máximo 20 por vez
    expect(s.crowd.drop).toBe(2);
    s = reduceDjBattle(s, { type: "cheer", playerId: "cau", counts: { tomato: 5 } });
    expect(() => reduceDjBattle(s, { type: "cheer", playerId: "ana", counts: { fire: 1 } })).toThrow();
    s = reduceDjBattle(s, { type: "request", playerId: "bia", text: "  Evidências   ao vivo " });
    expect(s.requests[0]).toMatchObject({ from: "bia", text: "Evidências ao vivo", status: "novo" });
    s = reduceDjBattle(s, { type: "answer", playerId: "ana", id: s.requests[0]!.id, ok: true });
    expect(s.requests[0]!.status).toBe("aceito");
    s = reduceDjBattle(s, { type: "progress", playerId: "ana", now: 11_000, live: { points: 900, peak: 80, drops: 1, mixes: 1, onBeat: 70 } });
    expect(s.live.points).toBe(900);
    s = reduceDjBattle(s, { type: "time-up", now: 61_000, absent: noAbsent });
    expect(s.phase).toBe("vote");
    s = reduceDjBattle(s, { type: "vote", playerId: "bia", stars: 5, now: 62_000, absent: noAbsent });
    expect(viewDjBattleFor(s, "cau").myVote).toBeNull();
    expect(viewDjBattleFor(s, "cau").voted).toBe(1);
    s = reduceDjBattle(s, { type: "vote", playerId: "cau", stars: 4, now: 63_000, absent: noAbsent });
    expect(s.phase).toBe("result");
    const set = s.sets[0]!;
    expect(set.stars).toBe(4.5);
    expect(set.gained).toBe(djSetPoints(4.5, { fire: 20, tomato: 5, drop: 0 }, s.live));
    expect(set.gained).toBe(450 + 20 - 5 + 90);
    expect(s.scores.ana).toBe(set.gained);
    s = reduceDjBattle(s, { type: "next", now: 70_000 });
    expect(s.dj).toBe("bia");
    expect(s.crowd.fire).toBe(0);
    expect(s.requests).toEqual([]);
  });

  it("placar impossível do aparelho do DJ é cortado", () => {
    let s = reduceDjBattle(fresh(), { type: "start", playerId: "ana", now: 0 });
    s = reduceDjBattle(s, { type: "progress", playerId: "ana", now: 2000, live: { points: 1e9, peak: 500, drops: 99, mixes: 99, onBeat: 300 } });
    expect(s.live.points).toBe(900);
    expect(s.live.peak).toBe(100);
    expect(s.live.drops).toBe(1);
    expect(s.live.onBeat).toBe(100);
  });

  it("pedidos: no máximo 2 esperando por pessoa", () => {
    let s = fresh();
    s = reduceDjBattle(s, { type: "request", playerId: "bia", text: "a" });
    s = reduceDjBattle(s, { type: "request", playerId: "bia", text: "b" });
    expect(() => reduceDjBattle(s, { type: "request", playerId: "bia", text: "c" })).toThrow();
    expect(() => reduceDjBattle(s, { type: "request", playerId: "cau", text: "   " })).toThrow();
  });

  it("DJ que demora começa sozinho; DJ que sai passa a vez", () => {
    let s = reduceDjBattle(fresh(), { type: "time-up", now: DJ_INTRO_MS, absent: noAbsent });
    expect(s.phase).toBe("set");
    s = reduceDjBattle(fresh(), { type: "auto", now: 10, absent: ["ana"] });
    expect(s.phase).toBe("intro");
    expect(s.dj).toBe("bia");
  });

  it("ninguém vota a tempo: nota zero e segue", () => {
    let s = reduceDjBattle(fresh(), { type: "start", playerId: "ana", now: 0 });
    s = reduceDjBattle(s, { type: "end-set", playerId: "ana", isHost: true, now: 5000, absent: noAbsent });
    s = reduceDjBattle(s, { type: "time-up", now: 5000 + DJ_VOTE_MS, absent: noAbsent });
    expect(s.phase).toBe("result");
    expect(s.sets[0]!.stars).toBe(0);
  });

  it("modo festa: só quem comanda toca, sem tempo, e a partida acaba depois da nota", () => {
    let s: DjBattleState = createDjBattle({ rounds: 3, seconds: 60, mode: "festa" }, players, "cau", 0);
    expect(s.order).toEqual(["cau"]);
    s = reduceDjBattle(s, { type: "start", playerId: "cau", now: 0 });
    expect(s.endsAt).toBeNull();
    s = reduceDjBattle(s, { type: "end-set", playerId: "cau", isHost: true, now: 600_000, absent: noAbsent });
    s = reduceDjBattle(s, { type: "vote", playerId: "ana", stars: 5, now: 600_100, absent: noAbsent });
    s = reduceDjBattle(s, { type: "vote", playerId: "bia", stars: 5, now: 600_200, absent: noAbsent });
    s = reduceDjBattle(s, { type: "next", now: 600_300 });
    expect(s.phase).toBe("end");
    expect(bestDjSet(s)?.dj).toBe("cau");
  });
});
