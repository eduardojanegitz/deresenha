import { describe, expect, it } from "vitest";
import { challengesFor, themesFor } from "@/content/library";
import { RuleError, seeded } from "@/engine/core";
import type { RspState, RspView } from "@/engine/respostas";
import { EXTRA_THEMES } from "./extra";
import { createRoomState, joinRoom, reduceRoom, viewRoom, type RoomAction, type RoomCtx, type RoomState } from "./room";
import { roomActionSchema } from "./schema";

/** Respostas Sem Perguntas pelo mesmo caminho que o servidor usa (sala + esquema de ações). */

const pools = { nota: challengesFor("nota"), infiltrado: challengesFor("infiltrado"), quiz: challengesFor("quiz"), prefere: challengesFor("voce-prefere"), limite: challengesFor("limite"), mentira: challengesFor("mentira"), quem: challengesFor("quem-sou-eu") };
const tids = (g: Parameters<typeof themesFor>[0]) => themesFor(g).map((t) => t.id);
const themes = { nota: tids("nota"), infiltrado: tids("infiltrado"), quiz: tids("quiz"), "voce-prefere": tids("voce-prefere"), limite: tids("limite"), mentira: tids("mentira"), "quem-sou-eu": tids("quem-sou-eu"), ...EXTRA_THEMES };
let clock = 5_000_000;
const IDS = ["a", "b", "c"];
const presence = () => Object.fromEntries(IDS.map((id) => [id, clock]));
const ctx = (over: Partial<RoomCtx> = {}): RoomCtx => ({ now: clock, rng: seeded(3), pools, presence: presence(), ...over });
const act = (s: RoomState, who: string, a: RoomAction, c: Partial<RoomCtx> = {}) => reduceRoom(s, who, a, ctx(c));
const st = (s: RoomState) => s.match!.state as unknown as RspState;
const game = (action: Record<string, unknown>): RoomAction => roomActionSchema.parse({ type: "game", action }) as RoomAction;

function room(): RoomState {
  clock = 5_000_000;
  let s = createRoomState("RSPX", { id: "a", nickname: "Ana", piece: "bolota" }, clock, themes);
  s = joinRoom(s, { id: "b", nickname: "Beto", piece: "tijolo" }, clock);
  s = joinRoom(s, { id: "c", nickname: "Caio", piece: "pino" }, clock);
  s = act(s, "a", { type: "set-game", game: "respostas" });
  return s;
}
const tick = (s: RoomState, who = "b") => {
  clock = Math.max(clock, s.deadline ?? clock);
  return act(s, who, { type: "time-up" });
};

describe("Respostas Sem Perguntas na sala", () => {
  it("o esquema de ações não descarta o número da vez", () => {
    for (const type of ["pick", "skip", "skip-idle"]) {
      const a = game({ type, index: 2, turn: 7 }) as { action: { turn?: number } };
      expect(a.action.turn, type).toBe(7);
    }
    expect((game({ type: "guess", text: "Qual é?" }) as { action: { text?: string } }).action.text).toBe("Qual é?");
  });

  it("partida inteira pela sala: começa, joga, acaba sozinha e mostra só o que cada um pode ver", () => {
    let s = room();
    s = act(s, "a", { type: "configure", extra: { rounds: 3, mode: "classico" } });
    s = act(s, "a", { type: "start" });
    expect(s.status).toBe("playing");
    expect(s.deadline).toBe(st(s).deadline);
    s = tick(s);
    const turnId = st(s).turnId!;
    s = act(s, turnId, game({ type: "pick", index: 0, turn: st(s).turn }));
    s = act(s, turnId, game({ type: "skip", turn: st(s).turn }));
    expect(st(s).turnId).not.toBe(turnId);
    const v = viewRoom(s, "c", presence(), clock).match!.state as RspView;
    expect(JSON.stringify(v)).not.toContain(st(s).card.question);
    expect(v.words[0]!.text).not.toBeNull();
    let guard = 0;
    while (s.status === "playing" && guard++ < 200) s = tick(s);
    expect(s.status).toBe("ended");
    expect(s.deadline).toBeNull();
  });

  it("revanche: mesma turma e mesma configuração, sem repetir pergunta", () => {
    let s = room();
    s = act(s, "a", { type: "configure", extra: { rounds: 3 } });
    s = act(s, "a", { type: "start" });
    const first = new Set<string>();
    let guard = 0;
    while (s.status === "playing" && guard++ < 200) {
      first.add(st(s).card.id);
      s = tick(s);
    }
    expect(() => act(s, "b", { type: "rematch" })).toThrow(RuleError);
    s = act(s, "a", { type: "rematch" });
    expect(s.status).toBe("playing");
    expect(st(s).players.map((p) => p.id).sort()).toEqual(IDS);
    expect(st(s).config.rounds).toBe(3);
    expect(first.has(st(s).card.id)).toBe(false);
  });

  it("quem saiu no meio da vez não trava a roda", () => {
    let s = room();
    s = act(s, "a", { type: "start" });
    s = tick(s);
    const who = st(s).turnId!;
    s = act(s, who, { type: "leave" });
    expect(st(s).turnId).not.toBe(who);
    expect(["pick", "paused"]).toContain(st(s).phase);
  });

  it("vez de quem ficou sem sinal: qualquer um pede para pular e o servidor confere", () => {
    let s = room();
    s = act(s, "a", { type: "start" });
    s = tick(s);
    const who = st(s).turnId!;
    const other = IDS.find((x) => x !== who)!;
    const turn = st(s).turn;
    s = act(s, other, game({ type: "skip-idle", turn }));
    expect(st(s).turnId).toBe(who);
    const stale = { ...presence(), [who]: clock - 60_000 };
    s = act(s, other, game({ type: "skip-idle", turn }), { presence: stale });
    expect(st(s).turnId).not.toBe(who);
  });

  it("máximo de jogadores e nome da sala", () => {
    let s = room();
    s = act(s, "a", { type: "configure", extra: { maxPlayers: 4 } });
    s = joinRoom(s, { id: "d", nickname: "Duda", piece: "meialua" }, clock);
    expect(() => joinRoom(s, { id: "e", nickname: "Eli", piece: "capsula" }, clock)).toThrow(/cheia \(máximo de 4\)/);
    expect(viewRoom(s, "a", presence(), clock).cap).toBe(4);
    s = act(s, "a", { type: "rename", name: "  Resenha   de sexta  " });
    expect(viewRoom(s, "b", presence(), clock).name).toBe("Resenha de sexta");
    expect(() => act(s, "b", { type: "rename", name: "Minha" })).toThrow(RuleError);
  });
});
