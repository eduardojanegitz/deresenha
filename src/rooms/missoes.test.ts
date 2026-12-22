import { describe, expect, it } from "vitest";
import { MISSIONS } from "@/content/missoes";
import { seeded } from "@/engine/core";
import { CONTEST_MS, type MissionAction } from "@/engine/missoes";
import { createRoomState, joinRoom, reduceRoom, viewRoom, viewRoomForTv, type RoomAction, type RoomState } from "./room";
import { EXTRA_THEMES } from "./extra";
import { roomActionSchema } from "./schema";

const pools = { nota: [], infiltrado: [], quiz: [], prefere: [], limite: [], mentira: [], quem: [] };
const themes = { nota: [], infiltrado: [], quiz: [], "voce-prefere": [], limite: [], mentira: [], "quem-sou-eu": [], ...EXTRA_THEMES };
const T = 1_000_000;
const act = (s: RoomState, who: string, a: RoomAction, now = T) => reduceRoom(s, who, a, { now, rng: seeded(now + who.charCodeAt(0)), pools, presence: { a: now, b: now, c: now, d: now } });
const ms = (s: RoomState, who: string, action: MissionAction, now = T) => act(s, who, { type: "missions", action }, now);
function lobby(n = 4) {
  let s = createRoomState("ABCD", { id: "a", nickname: "Ana", piece: "bolota" }, T, themes);
  for (const id of ["b", "c", "d"].slice(0, n - 1)) s = joinRoom(s, { id, nickname: id.toUpperCase(), piece: "pino" }, T);
  return s;
}
const on = () => ms(lobby(), "a", { type: "start" });
const hand = (s: RoomState, id: string) => s.missions!.hands[id]!;
const claim = (s: RoomState, id: string, now = T) => ms(s, id, { type: "claim", n: hand(s, id).n }, now);

describe("missões secretas", () => {
  it("as missões são todas diferentes", () => {
    expect(new Set(MISSIONS.map((m) => m.text)).size).toBe(MISSIONS.length);
  });

  it("só quem comanda liga, com pelo menos 3 pessoas", () => {
    expect(() => ms(lobby(), "b", { type: "start" })).toThrow(/Só quem comanda/);
    expect(() => ms(lobby(2), "a", { type: "start" })).toThrow(/pelo menos 3/);
    expect(new Set(Object.values(on().missions!.hands).map((h) => h.id)).size).toBe(4);
  });

  it("ninguém recebe a missão dos outros, nem o telão", () => {
    const s = on();
    for (const me of ["a", "b", "c", "d"]) {
      const json = JSON.stringify(viewRoom(s, me, {}, T));
      for (const id of ["a", "b", "c", "d"]) expect(json.includes(hand(s, id).text)).toBe(id === me);
    }
    const tv = JSON.stringify(viewRoomForTv(s, {}, T));
    for (const m of MISSIONS) expect(tv).not.toContain(m.text);
  });

  it("cumprir dá 3 pontos, conta para todos e entrega outra; toque repetido não vale", () => {
    const s = on();
    const n = hand(s, "b").n;
    const next = claim(s, "b");
    expect(next.missions!.scores.b).toBe(3);
    expect(next.missions!.feed.at(-1)).toMatchObject({ kind: "done", by: "b", text: hand(s, "b").text });
    expect(hand(next, "b").id).not.toBe(hand(s, "b").id);
    expect(() => ms(next, "b", { type: "claim", n })).toThrow(/já mudou/);
  });

  it("a maioria dos outros anula, dentro do prazo", () => {
    let s = claim(on(), "b");
    const n = s.missions!.feed.at(-1)!.n;
    expect(() => ms(s, "b", { type: "contest", n })).toThrow(/sua/);
    expect(() => ms(s, "a", { type: "contest", n }, T + CONTEST_MS)).toThrow(/tempo/);
    s = ms(ms(s, "a", { type: "contest", n }), "a", { type: "contest", n });
    expect(s.missions!.scores.b).toBe(3);
    s = ms(s, "c", { type: "contest", n });
    expect(s.missions!.scores.b).toBe(0);
    expect(s.missions!.feed.at(-1)!.void).toBe(true);
  });

  it("acusar: as opções só aparecem depois de abrir; acertar pega, errar custa e trava", () => {
    let s = on();
    const n = hand(s, "b").n;
    const opts = (who: string) => viewRoom(s, who, {}, T).missions!.targets.find((t) => t.id === "b")?.options;
    expect(opts("c")).toBeNull();
    expect(() => ms(s, "c", { type: "accuse", targetId: "b", n, choice: 0 })).toThrow(/Abra/);
    s = ms(ms(s, "c", { type: "open", targetId: "b", n }), "d", { type: "open", targetId: "b", n });
    expect(opts("c")).toHaveLength(4);
    expect(opts("a")).toBeNull();
    const right = hand(s, "b").options.indexOf(hand(s, "b").text);
    s = ms(s, "c", { type: "accuse", targetId: "b", n, choice: (right + 1) % 4 });
    expect(s.missions!.scores.c).toBe(-1);
    expect(s.missions!.feed.at(-1)!.text).toBeUndefined();
    expect(() => ms(s, "c", { type: "open", targetId: "b", n })).toThrow(/já errou/);
    s = ms(s, "d", { type: "accuse", targetId: "b", n, choice: right });
    expect(s.missions!.scores.d).toBe(2);
    expect(hand(s, "b").n).not.toBe(n);
  });

  it("troca no máximo duas vezes", () => {
    let s = on();
    for (let i = 0; i < 2; i++) s = ms(s, "b", { type: "swap", n: hand(s, "b").n });
    expect(() => ms(s, "b", { type: "swap", n: hand(s, "b").n })).toThrow(/trocas/);
  });

  it("segue valendo durante as partidas e acompanha quem entra e quem sai", () => {
    let s = act(on(), "a", { type: "kick", playerId: "d" });
    expect(s.missions!.hands.d).toBeUndefined();
    s = joinRoom(s, { id: "e", nickname: "Eli", piece: "pino" }, T);
    expect(hand(s, "e")).toBeDefined();
    s = act(act(s, "a", { type: "set-game", game: "eu-nunca" }), "a", { type: "start" });
    s = claim(s, "b");
    expect(s.status).toBe("playing");
    s = act(s, "a", { type: "back-to-lobby" });
    expect(s.missions!.scores.b).toBe(3);
  });

  it("encerrar revela o que sobrou e dá medalhas da noite", () => {
    let s = claim(claim(on(), "b"), "b", T + 1);
    s = claim(s, "c", T + 2);
    const left = hand(s, "a").text;
    s = ms(s, "a", { type: "stop" });
    expect(s.missions).toBeNull();
    expect(s.missionsResult!.leftovers.a).toBe(left);
    expect(s.night!.scores).toEqual({ b: 3, c: 2 });
  });

  it("não repete missões enquanto houver inéditas", () => {
    let s = on();
    const seen = Object.values(s.missions!.hands).map((h) => h.id);
    for (let i = 0; i < MISSIONS.length - 4; i++) {
      s = claim(s, "b", T + i);
      seen.push(hand(s, "b").id);
    }
    expect(new Set(seen).size).toBe(MISSIONS.length);
    s = claim(s, "b", T + 999); // baralho acabou: recomeça sem travar
    expect(hand(s, "b")).toBeDefined();
  });

  it("a API aceita as ações das missões", () => {
    expect(roomActionSchema.safeParse({ type: "missions", action: { type: "claim", n: 1 } }).success).toBe(true);
    expect(roomActionSchema.safeParse({ type: "missions", action: { type: "claim" } }).success).toBe(false);
  });
});
