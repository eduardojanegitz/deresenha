import { describe, expect, it } from "vitest";
import { seeded } from "@/engine/core";
import { EXTRA_THEMES } from "./extra";
import { createRoomState, joinRoom, reduceRoom, rejoinRoom, viewRoom, viewRoomForTv, type BolsaRoomAction, type RoomAction, type RoomState } from "./room";
import { roomActionSchema } from "./schema";

const pools = { nota: [], infiltrado: [], quiz: [], prefere: [], limite: [], mentira: [], quem: [] };
const themes = { nota: [], infiltrado: [], quiz: [], "voce-prefere": [], limite: [], mentira: [], "quem-sou-eu": [], ...EXTRA_THEMES };
const T = 1_000_000;
const END = T + 600_000;
const act = (s: RoomState, who: string, a: RoomAction, now = T) => reduceRoom(s, who, a, { now, rng: seeded(now), pools, presence: { a: now, b: now, c: now, d: now } });
const bs = (s: RoomState, who: string, action: BolsaRoomAction, now = T) => act(s, who, { type: "bolsa", action }, now);
function lobby(n = 4) {
  let s = createRoomState("ABCD", { id: "a", nickname: "Ana", piece: "bolota" }, T, themes);
  for (const [id, nickname] of ([["b", "Beto"], ["c", "Caio"], ["d", "Duda"]] as const).slice(0, n - 1)) s = joinRoom(s, { id, nickname, piece: "pino" }, T);
  return s;
}
const on = () => bs(bs(lobby(), "a", { type: "start" }), "a", { type: "create", text: "Vai chegar atrasada?", closesAt: END, target: { playerId: "d" } });
const pid = (s: RoomState) => s.bolsa!.state.palpites.at(-1)!.id;
const bet = (s: RoomState, who: string, side: "vai" | "nao", amount: number, now = T) => bs(s, who, { type: "bet", p: pid(s), side, amount, seen: 50 }, now);
const balance = (s: RoomState, who: string) => viewRoom(s, who, {}, T).bolsa!.balance;

describe("Bolsa na sala", () => {
  it("só quem comanda abre, com 3 pessoas ou mais", () => {
    expect(() => bs(lobby(), "b", { type: "start" })).toThrow(/Só quem comanda/);
    expect(() => bs(lobby(2), "a", { type: "start" })).toThrow(/pelo menos 3/);
    expect(balance(on(), "c")).toBe(1000);
  });

  it("corre por baixo de uma partida e sobrevive à volta ao lobby", () => {
    let s = act(act(on(), "a", { type: "set-game", game: "provavel" }), "a", { type: "start" });
    s = bet(s, "b", "vai", 100);
    expect(s.status).toBe("playing");
    s = act(s, "a", { type: "back-to-lobby" });
    expect(balance(s, "b")).toBe(900);
  });

  it("o relógio vale em qualquer ação da sala, e o aviso adiantado é recusado", () => {
    const s = on();
    expect(() => bs(s, "b", { type: "tick" })).toThrow(/Ainda não/);
    expect(bs(s, "b", { type: "tick" }, END).bolsa!.state.palpites[0]!.phase).toBe("apuracao");
    expect(act(s, "b", { type: "react", emoji: "🔥" }, END).bolsa!.state.palpites[0]!.phase).toBe("apuracao");
  });

  it("apostas simultâneas: a segunda é refeita sobre o estado novo, com a cotação nova", () => {
    const s = on();
    // As duas pessoas viram a mesma tela. O servidor grava uma e reaplica a outra por cima.
    const first = bet(s, "b", "vai", 60);
    const both = bet(first, "c", "nao", 60);
    expect([balance(both, "b"), balance(both, "c")]).toEqual([940, 940]);
    expect(both.bolsa!.state.palpites[0]!.trades).toHaveLength(2);
    // Mesmo lado, com a cotação já longe do que a tela mostrava: volta para confirmar.
    expect(() => bet(bet(s, "b", "vai", 30), "c", "vai", 60)).not.toThrow();
    expect(() => bet(bet(s, "b", "vai", 200), "c", "vai", 60)).toThrow(expect.objectContaining({ code: "price-moved" }));
  });

  it("quem cai e volta encontra tudo igual", () => {
    let s = act(act(on(), "a", { type: "set-game", game: "provavel" }), "a", { type: "start" });
    s = bet(s, "b", "nao", 150);
    const before = viewRoom(s, "b", {}, T).bolsa!;
    const back = viewRoom(rejoinRoom(act(s, "b", { type: "leave" }), "b"), "b", {}, T).bolsa!;
    expect(back.balance).toBe(850);
    expect(back.palpites[0]!.mine).toEqual(before.palpites[0]!.mine);
  });

  it("sair e entrar de novo não zera a dívida: o apelido reencontra a conta", () => {
    let s = act(bet(on(), "b", "vai", 100), "b", { type: "leave" });
    s = joinRoom(s, { id: "b2", nickname: "beto", piece: "pino" }, T);
    expect(balance(s, "b2")).toBe(900);
    expect(viewRoom(s, "b2", {}, T).bolsa!.palpites[0]!.mine).toMatchObject({ paid: 100 });
    s = joinRoom(s, { id: "e", nickname: "Eva", piece: "pino" }, T);
    expect(balance(s, "e")).toBe(1000);
  });

  it("quem tem o nome num palpite vira alvo ao entrar na sala", () => {
    let s = bs(on(), "a", { type: "create", text: "O Léo chega antes das 21h?", closesAt: END, target: { name: "Léo" } });
    s = joinRoom(s, { id: "l", nickname: "leo", piece: "pino" }, T);
    expect(viewRoom(s, "l", {}, T).bolsa!.palpites.at(-1)).toMatchObject({ aboutMe: true, chance: null });
    expect(() => bet(s, "l", "vai", 50)).toThrow(/sobre você/);
  });

  it("o telão vê a gangorra, mas nunca quem apostou", () => {
    const tv = (s: RoomState) => viewRoomForTv(s, {}, T).bolsa!;
    const s = bet(bet(on(), "b", "vai", 60), "c", "nao", 60);
    expect(tv(s).me).toBeNull();
    expect(tv(s).palpites[0]!.trades.map((t) => t.conta)).toEqual([null, null]);
    expect(tv(s).palpites[0]!.chance).toBeGreaterThan(0);
    expect(JSON.stringify(tv(s))).toBe(JSON.stringify(tv(bet(bet(on(), "c", "vai", 60), "b", "nao", 60))));
  });

  it("fechar o pregão devolve o que está no ar e dá medalha a quem lucrou", () => {
    let s = bet(on(), "b", "vai", 100);
    s = bs(bs(s, "a", { type: "confirm", p: pid(s), result: "vai" }, END), "c", { type: "confirm", p: pid(s), result: "vai" }, END);
    s = bs(s, "a", { type: "create", text: "Vai chover hoje?", closesAt: END * 2, target: null }, END);
    s = bet(s, "c", "vai", 100, END);
    expect(() => bs(s, "b", { type: "stop" }, END)).toThrow(/Só quem comanda/);
    s = bs(s, "a", { type: "stop" }, END);
    expect(s.bolsa).toBeNull();
    expect(s.night!.scores).toEqual({ b: 3 });
    expect(viewRoom(s, "c", {}, END).bolsaResult!.rows.map((r) => r.balance)).toEqual([1074, 1000, 1000, 1000]);
  });

  it("só aceita ação bem formada", () => {
    const ok = (action: object) => roomActionSchema.safeParse({ type: "bolsa", action }).success;
    expect(ok({ type: "bet", p: 5, side: "vai", amount: 100, seen: 50 })).toBe(true);
    expect(ok({ type: "bet", p: 5, side: "vai", amount: 10.5, seen: 50 })).toBe(false);
    expect(ok({ type: "bet", p: 5, side: "talvez", amount: 100, seen: 50 })).toBe(false);
    expect(ok({ type: "bet", p: 5, side: "vai", amount: -100, seen: 50 })).toBe(false);
  });
});
