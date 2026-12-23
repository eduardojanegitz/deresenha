import { describe, expect, it } from "vitest";
import { challengesFor, themesFor } from "@/content/library";
import { seeded } from "@/engine/core";
import { EXTRA_THEMES } from "./extra";
import { createRoomState, joinRoom, reduceRoom, isTvGame, ROOM_GAMES, viewRoomForTv, type RoomAction, type RoomState } from "./room";
import { clockText, viradaAt, viradaTarget } from "./virada";

const pools = { nota: challengesFor("nota"), infiltrado: challengesFor("infiltrado"), quiz: challengesFor("quiz"), prefere: challengesFor("voce-prefere"), limite: challengesFor("limite"), mentira: challengesFor("mentira"), quem: challengesFor("quem-sou-eu") };
const ids = (g: Parameters<typeof themesFor>[0]) => themesFor(g).map((t) => t.id);
const themes = { nota: ids("nota"), infiltrado: ids("infiltrado"), quiz: ids("quiz"), "voce-prefere": ids("voce-prefere"), limite: ids("limite"), mentira: ids("mentira"), "quem-sou-eu": ids("quem-sou-eu"), ...EXTRA_THEMES };
const now = 1_000_000;
const act = (s: RoomState, who: string, a: RoomAction) => reduceRoom(s, who, a, { now, rng: seeded(3), pools, presence: { a: now, b: now, c: now, d: now } });
function lobby() {
  let s = createRoomState("ABCD", { id: "a", nickname: "Ana", piece: "bolota" }, now, themes);
  for (const [id, nickname] of [["b", "Beto"], ["c", "Caio"], ["d", "Duda"]] as const) s = joinRoom(s, { id, nickname, piece: "pino" }, now);
  return s;
}
const start = (game: RoomState["game"]) => act(act(lobby(), "a", { type: "set-game", game }), "a", { type: "start" });

describe("telão", () => {
  it("só recebe a partida dos jogos com tela de TV", () => {
    for (const game of ROOM_GAMES) {
      const v = viewRoomForTv(start(game), {}, now);
      expect(v.match !== null, game).toBe(isTvGame(game));
      expect(v.final, game).toBeNull();
    }
  });

  it("no Quiz, não recebe a certa nem as respostas antes de fechar", () => {
    let s = act(start("quiz"), "b", { type: "game", action: { type: "answer", choice: 0 } });
    let m = viewRoomForTv(s, {}, now).match!.state as { question: { answer: number | null }; answers: unknown; myAnswer: unknown; answered: string[] };
    expect(m).toMatchObject({ question: { answer: null }, answers: null, myAnswer: null, answered: ["b"] });
    s = act(s, "a", { type: "game", action: { type: "close" } });
    m = viewRoomForTv(s, {}, now).match!.state as typeof m;
    expect(m.question.answer).not.toBeNull();
  });

  it("em Quem é mais provável?, os votos só aparecem na revelação", () => {
    let s = act(start("provavel"), "b", { type: "game", action: { type: "vote", targetId: "c" } });
    const votes = () => (viewRoomForTv(s, {}, now).match!.state as { votes: object }).votes;
    expect(votes()).toEqual({});
    s = act(s, "a", { type: "game", action: { type: "reveal" } });
    expect(votes()).toEqual({ b: "c" });
  });

  it("não recebe texto, resposta nem voto antes da revelação", () => {
    const SECRET = "ZEBRA SECRETA";
    // Jogo, jogada secreta da Bia e o que do estado de verdade não pode aparecer no telão.
    const cases: [RoomState["game"], object | null, (m: Record<string, never>) => unknown[]][] = [
      ["complete", { type: "write", text: SECRET }, () => [SECRET]],
      ["quem-disse", { type: "write", text: SECRET }, () => [SECRET]],
      ["pensa", { type: "write", text: SECRET }, () => [SECRET]],
      ["dicionario", { type: "write", text: SECRET }, (m) => [SECRET, (m.word as unknown as { meaning: string }).meaning]],
      ["telefone", { type: "submit", text: SECRET }, () => [SECRET]],
      ["emoji", null, (m) => [(m.puzzle as unknown as { answer: string }).answer]],
      ["fakefato", { type: "vote", fact: true }, (m) => [(m.item as unknown as { why: string }).why, '"b":true', '"truth":true', '"truth":false']],
      ["limite", { type: "guess", value: 987654 }, (m) => ["987654", `"answer":${(m.item as unknown as { answer: number }).answer}`]],
      ["eu-nunca", { type: "answer", did: true }, () => ['"b":true']],
      ["sexo", { type: "vote", yes: true }, () => ['"b":true']],
      ["concordo", { type: "answer", agree: true, guess: 2 }, () => ['"b":true', '"b":2']],
      ["voce-prefere", { type: "choose", choice: "a" }, () => ['"b":"a"']],
      ["bomba", null, (m) => [m.explodesAt]],
    ];
    for (const [game, move, secrets] of cases) {
      let s = start(game);
      if (move) s = act(s, "b", { type: "game", action: move } as RoomAction);
      const sent = JSON.stringify(viewRoomForTv(s, {}, now));
      for (const secret of secrets(s.match!.state as unknown as Record<string, never>)) expect(sent.includes(String(secret)), `${game}: ${secret}`).toBe(false);
    }
  });

  it("no Stop, respostas e dobro só aparecem na conferência, uma categoria por vez", () => {
    const later = now + 10_000;
    const go = (s: RoomState, who: string, action: object) => reduceRoom(s, who, { type: "game", action } as RoomAction, { now: later, rng: seeded(3), pools, presence: { a: later, b: later, c: later, d: later } });
    let s = go(go(start("stop"), "b", { type: "write", answers: ["PRIMEIRA", "SEGUNDA"] }), "b", { type: "double", field: 1 });
    const sent = () => JSON.stringify(viewRoomForTv(s, {}, later).match);
    expect(sent()).not.toMatch(/PRIMEIRA|SEGUNDA/);
    expect(sent()).toContain('"doubles":{}');
    s = go(s, "a", { type: "close" });
    expect(sent()).toContain("PRIMEIRA");
    expect(sent()).not.toContain("SEGUNDA");
    expect(sent()).toContain('"doubles":{}');
  });

  it("no Desenha Aí, a palavra e as opções ficam só com quem desenha", () => {
    let s = start("desenha");
    const state = () => s.match!.state as unknown as { options: string[]; word: string; drawerId: string };
    const tv = () => viewRoomForTv(s, {}, now).match!.state as { options: string[]; word: string | null };
    expect(state().options.length).toBeGreaterThan(0);
    expect(tv().options).toEqual([]);
    s = act(s, state().drawerId, { type: "game", action: { type: "choose", index: 0 } });
    expect(state().word).toBeTruthy();
    expect(tv().word).toBeNull();
  });

  it("no Termômetro, a nota da pessoa da vez só aparece na revelação", () => {
    let s = start("termometro");
    const target = (s.match!.state as unknown as { targetId: string }).targetId;
    s = act(s, target, { type: "game", action: { type: "set", value: 7 } });
    expect((viewRoomForTv(s, {}, now).match!.state as { values: object }).values).toEqual({});
  });

  it("mostra os pontos finais quando a partida acaba", () => {
    let s = act(lobby(), "a", { type: "set-game", game: "provavel" });
    s = act(act(s, "a", { type: "configure", extra: { rounds: 3 } }), "a", { type: "start" });
    for (let i = 0; i < 20 && s.status === "playing"; i++) {
      s = act(s, "b", { type: "game", action: { type: "vote", targetId: "c" } });
      s = act(act(s, "a", { type: "game", action: { type: "reveal" } }), "a", { type: "game", action: { type: "next" } });
    }
    expect(s.status).toBe("ended");
    expect(viewRoomForTv(s, {}, now).final?.b).toBeGreaterThan(0);
  });
});

describe("virada do ano", () => {
  const at = (...d: [number, number, number, number, number, number]) => {
    const t = new Date(...d);
    const target = viradaTarget(t);
    return viradaAt(t.getTime(), target.getTime(), target.getFullYear());
  };
  it("segue as etapas da noite", () => {
    expect(at(2026, 11, 22, 23, 59, 30).stage).toBe("off");
    expect(at(2026, 11, 31, 17, 0, 0).stage).toBe("off");
    expect(at(2026, 11, 31, 23, 0, 0)).toEqual({ stage: "soon", left: 3600, year: 2027 });
    expect(at(2026, 11, 31, 23, 59, 50)).toEqual({ stage: "final", left: 10, year: 2027 });
    expect(at(2027, 0, 1, 0, 0, 0)).toEqual({ stage: "party", left: 0, year: 2027 });
    expect(at(2027, 0, 1, 0, 5, 0).stage).toBe("off");
  });
  it("escreve o relógio", () => {
    expect(clockText(3909)).toBe("1:05:09");
    expect(clockText(69)).toBe("1:09");
  });
});
