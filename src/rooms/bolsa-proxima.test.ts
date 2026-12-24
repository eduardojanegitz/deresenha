import { describe, expect, it } from "vitest";
import { challengesFor, themesFor } from "@/content/library";
import { seeded } from "@/engine/core";
import { EXTRA_THEMES } from "./extra";
import { createRoomState, joinRoom, reduceRoom, ROOM_GAMES, viewRoom, viewRoomForTv, type BolsaRoomAction, type RoomAction, type RoomState } from "./room";
import { roomActionSchema } from "./schema";

const pools = { nota: challengesFor("nota"), infiltrado: challengesFor("infiltrado"), quiz: challengesFor("quiz"), prefere: challengesFor("voce-prefere"), limite: challengesFor("limite"), mentira: challengesFor("mentira"), quem: challengesFor("quem-sou-eu") };
const ids = (g: Parameters<typeof themesFor>[0]) => themesFor(g).map((t) => t.id);
const themes = { nota: ids("nota"), infiltrado: ids("infiltrado"), quiz: ids("quiz"), "voce-prefere": ids("voce-prefere"), limite: ids("limite"), mentira: ids("mentira"), "quem-sou-eu": ids("quem-sou-eu"), ...EXTRA_THEMES };
const T = 1_000_000;
const act = (s: RoomState, who: string, a: RoomAction, now = T) => reduceRoom(s, who, a, { now, rng: seeded(3), pools, presence: { a: now, b: now, c: now, d: now } });
const bs = (s: RoomState, who: string, action: BolsaRoomAction, now = T) => act(s, who, { type: "bolsa", action }, now);
function lobby(game: RoomState["game"] = "quiz") {
  let s = createRoomState("ABCD", { id: "a", nickname: "Ana", piece: "bolota" }, T, themes);
  for (const [id, nickname] of [["b", "Beto"], ["c", "Caio"], ["d", "Duda"]] as const) s = joinRoom(s, { id, nickname, piece: "pino" }, T);
  return bs(act(s, "a", { type: "set-game", game }), "a", { type: "start" });
}
const balance = (s: RoomState, who: string) => viewRoom(s, who, {}, T).bolsa!.balance;
const about = (s: RoomState, who: string) => s.bolsa!.state.palpites.findLast((p) => p.auto !== undefined && p.target!.conta === who)!;
const bet = (s: RoomState, who: string, on: string, side: "vai" | "nao") => bs(s, who, { type: "bet", p: about(s, on).id, side, amount: 100, seen: 100 });
/** Quiz de 3 perguntas em que só o Beto acerta. */
function playQuiz(raw: RoomState, now = T) {
  let s = raw;
  for (let i = 0; i < 60 && s.status === "playing"; i++) {
    const m = s.match!.state as unknown as { phase: string; question: { answer: number } };
    if (m.phase === "question") {
      s = act(s, "b", { type: "game", action: { type: "answer", choice: m.question.answer } }, now);
      s = act(s, "a", { type: "game", action: { type: "close" } }, now);
    } else s = act(s, "a", { type: "game", action: { type: "next" } }, now);
  }
  expect(s.status).toBe("ended");
  return s;
}

describe("quem ganha a próxima? na sala", () => {
  it("qualquer um abre no lobby; o jogo tranca e o placar paga", () => {
    let s = bet(bet(bs(lobby(), "c", { type: "next" }), "c", "b", "vai"), "d", "a", "vai");
    s = act(s, "a", { type: "start" });
    expect(about(s, "b").phase).toBe("rolando");
    expect(() => bs(s, "c", { type: "next" })).toThrow(/próxima partida/);
    s = playQuiz(s);
    expect([balance(s, "c"), balance(s, "d")]).toEqual([1074, 900]);
  });

  it("voltar ao lobby no meio devolve tudo", () => {
    let s = act(bet(bs(lobby(), "a", { type: "next" }), "c", "b", "vai"), "a", { type: "start" });
    expect(balance(s, "c")).toBe(900);
    s = act(s, "a", { type: "back-to-lobby" });
    expect(balance(s, "c")).toBe(1000);
  });

  it("encerrado na hora, sem ninguém pontuar, devolve", () => {
    let s = act(bet(bs(lobby(), "a", { type: "next" }), "c", "b", "vai"), "a", { type: "start" });
    for (let i = 0; i < 60 && s.status === "playing"; i++) s = act(s, "a", { type: "game", action: { type: (s.match!.state as { phase: string }).phase === "question" ? "close" : "next" } });
    expect(s.status).toBe("ended");
    expect(balance(s, "c")).toBe(1000);
  });

  it("jogo sem placar não oferece; trocado depois das apostas, devolve ao começar", () => {
    for (const g of ["telefone", "voce-prefere"] as const) {
      expect(viewRoom(lobby(g), "a", {}, T).bolsa!.next).toBeNull();
      expect(() => bs(lobby(g), "a", { type: "next" })).toThrow();
    }
    let s = act(bet(bs(lobby(), "a", { type: "next" }), "c", "b", "vai"), "a", { type: "set-game", game: "telefone" });
    s = act(s, "a", { type: "start" });
    expect(balance(s, "c")).toBe(1000);
  });

  it("quem entra no lobby com o grupo aberto também ganha o seu", () => {
    const s = joinRoom(bs(lobby(), "a", { type: "next" }), { id: "e", nickname: "Eva", piece: "pino" }, T);
    expect(about(s, "e").text).toBe("Eva ganha a próxima?");
  });

  it("todos os jogos de sala começam com o grupo aberto, sem palpite preso nem segredo na TV", () => {
    for (const game of ROOM_GAMES) {
      let s = lobby(game);
      if (viewRoom(s, "a", {}, T).bolsa!.next) s = bet(bs(s, "a", { type: "next" }), "c", "b", "vai");
      s = act(s, "a", { type: "start" });
      expect(s.bolsa!.state.palpites.some((p) => p.auto !== undefined && p.phase === "aberto"), game).toBe(false);
      expect(viewRoomForTv(s, {}, T).bolsa!.palpites.flatMap((p) => p.trades).every((t) => t.conta === null), game).toBe(true);
      s = act(s, "a", { type: "back-to-lobby" });
      expect(balance(s, "c"), game).toBe(1000);
    }
  });

  it("na noite no automático, abre antes de começar, na contagem e no resultado, e paga sozinho", () => {
    let s = act(lobby(), "a", { type: "auto", action: { type: "plan", mood: "amigos", minutes: 60 } });
    const steps = s.auto!.steps.map((x, i) => (i < 2 ? { ...x, game: "quiz" as const } : x));
    s = { ...s, auto: { ...s.auto!, steps, stage: "review" } };
    s = bet(bs(s, "d", { type: "next" }), "c", "b", "vai");
    s = playQuiz(act(s, "a", { type: "auto", action: { type: "go" } }));
    expect(s.auto!.stage).toBe("result");
    expect(balance(s, "c")).toBe(1074);
    s = bs(s, "d", { type: "next" });
    expect(about(s, "b").phase).toBe("aberto");
    s = act(s, "a", { type: "auto", action: { type: "go" } });
    expect([s.auto!.stage, about(s, "b").phase]).toEqual(["intro", "aberto"]);
  });

  it("o pedido passa pela porta de entrada do servidor", () => {
    expect(roomActionSchema.safeParse({ type: "bolsa", action: { type: "next" } }).success).toBe(true);
  });
});
