import { describe, expect, it } from "vitest";
import { challengesFor, themesFor } from "@/content/library";
import { seeded } from "@/engine/core";
import { EXTRA_THEMES } from "./extra";
import { createRoomState, HOST_STALE_MS, isTvGame, joinRoom, reduceRoom, rejoinRoom, ROOM_GAMES, viewRoom, viewRoomForTv, type RoomAction, type RoomCtx, type RoomState } from "./room";

const pools = { nota: challengesFor("nota"), infiltrado: challengesFor("infiltrado"), quiz: challengesFor("quiz"), prefere: challengesFor("voce-prefere"), limite: challengesFor("limite"), mentira: challengesFor("mentira"), quem: challengesFor("quem-sou-eu") };
const ids = (g: Parameters<typeof themesFor>[0]) => themesFor(g).map((t) => t.id);
const themes = { nota: ids("nota"), infiltrado: ids("infiltrado"), quiz: ids("quiz"), "voce-prefere": ids("voce-prefere"), limite: ids("limite"), mentira: ids("mentira"), "quem-sou-eu": ids("quem-sou-eu"), ...EXTRA_THEMES };
const now = 1_000_000;
const online = { a: now, b: now, c: now, d: now, z: now };
const act = (s: RoomState, who: string, a: RoomAction, c: Partial<RoomCtx> = {}) => reduceRoom(s, who, a, { now, rng: seeded(3), pools, presence: online, ...c });
const enter = (s: RoomState, id: string, nickname: string) => joinRoom(s, { id, nickname, piece: "pino" }, now, seeded(5));
function start(game: RoomState["game"]) {
  let s = createRoomState("ABCD", { id: "a", nickname: "Ana", piece: "bolota" }, now, themes);
  for (const [id, n] of [["b", "Beto"], ["c", "Caio"], ["d", "Duda"]] as const) s = enter(s, id, n);
  return act(act(s, "a", { type: "set-game", game }), "a", { type: "start" });
}

describe("entrada no meio da partida", () => {
  it.each([...ROOM_GAMES])("%s: entra, não muda a partida, não vê segredo e joga a próxima", (game) => {
    const before = start(game);
    let s = enter(before, "z", "Zé");
    expect(s.match).toEqual(before.match);
    const v = viewRoom(s, "z", online, now);
    expect(v.watch).toEqual({ final: null });
    expect(v.players.filter((p) => p.watching).map((p) => p.id)).toEqual(["z"]);
    // Recebe exatamente o que o telão recebe.
    expect(v.match !== null).toBe(isTvGame(game));
    expect(JSON.stringify(v.match).replace('"me":"z"', '"me":""')).toBe(JSON.stringify(viewRoomForTv(s, online, now).match));
    if (game === "bomba" || !isTvGame(game)) expect(v.deadline).toBeNull();
    expect(viewRoom(s, "a", online, now).watch).toBeNull();
    expect(() => act(s, "z", { type: "game", action: { type: "next" } })).toThrow(/assistindo/);
    s = act(s, "z", { type: "react", emoji: "🔥" });
    expect(s.reactions).toHaveLength(1);
    // Se for embora, a partida continua igual.
    expect(act(s, "z", { type: "leave" }).status).toBe("playing");
    s = act(s, "a", { type: "back-to-lobby" });
    expect(viewRoom(s, "z", online, now).watch).toBeNull();
    s = act(s, "a", { type: "start" });
    expect(viewRoom(s, "z", online, now).watch).toBeNull();
  });

  it("não trava a rodada nem entra no placar, na prenda ou nas medalhas", () => {
    let s = start("provavel");
    s = enter(s, "z", "Zé");
    for (let i = 0; i < 40 && s.status === "playing"; i++) {
      for (const id of ["a", "b", "c", "d"]) s = act(s, id, { type: "game", action: { type: "vote", targetId: "b" } });
      expect((s.match!.state as unknown as { phase: string }).phase).not.toBe("vote");
      s = act(s, "a", { type: "game", action: { type: "next" } });
    }
    expect(s.status).toBe("ended");
    expect(s.penalty?.playerId).not.toBe("z");
    expect(s.night!.scores.z).toBeUndefined();
    const v = viewRoom(s, "z", online, now);
    expect(v.watch!.final!.b).toBeGreaterThanOrEqual(0);
    expect(v.watch!.final!.z).toBeUndefined();
    expect(viewRoom(act(s, "a", { type: "rematch" }), "z", online, now).watch).toBeNull();
  });

  it("quem saiu no lobby de antes e volta no meio também assiste", () => {
    const s = act(enter(start("quiz"), "z", "Zé"), "z", { type: "leave" });
    const back = rejoinRoom(s, "z");
    expect(viewRoom(back, "z", online, now).watch).not.toBeNull();
    // Quem estava jogando volta para o jogo.
    expect(viewRoom(rejoinRoom(act(s, "c", { type: "leave" }), "c"), "c", online, now).watch).toBeNull();
  });

  it("o comando passa primeiro para quem está jogando", () => {
    let s = enter(start("quiz"), "z", "Zé");
    expect(() => act(s, "a", { type: "transfer-host", playerId: "z" })).toThrow(/só assistindo/);
    const later = now + HOST_STALE_MS + 1;
    const presence = { b: later, z: later };
    expect(() => act(s, "z", { type: "claim-host" }, { now: later, presence })).toThrow(/Quem está jogando/);
    expect(act(s, "z", { type: "claim-host" }, { now: later, presence: { z: later } }).hostId).toBe("z");
    expect(act(s, "a", { type: "leave" }, { presence: { z: now, d: now } }).hostId).toBe("d");
    // Todo mundo que jogava saiu: quem assiste assume e volta ao lobby.
    for (const id of ["a", "b", "c", "d"]) s = act(s, id, { type: "leave" });
    expect(s).toMatchObject({ hostId: "z", status: "playing" });
    expect(act(s, "z", { type: "back-to-lobby" })).toMatchObject({ status: "lobby", players: [{ id: "z" }] });
  });

  it("no Truco, quem sobrou da mesa continua na plateia do próprio jogo", () => {
    const s = start("truco");
    const m = s.match!.state as unknown as { players: unknown[]; audience: unknown[] };
    expect(m.players.length + m.audience.length).toBe(4);
    for (const id of ["a", "b", "c", "d"]) expect(viewRoom(s, id, online, now).watch).toBeNull();
  });

  it("na noite no automático, entra no jogo seguinte e as missões já valem", () => {
    let s = createRoomState("ABCD", { id: "a", nickname: "Ana", piece: "bolota" }, now, themes);
    for (const [id, n] of [["b", "Beto"], ["c", "Caio"], ["d", "Duda"]] as const) s = enter(s, id, n);
    s = act(s, "a", { type: "missions", action: { type: "start" } });
    s = act(act(s, "a", { type: "auto", action: { type: "plan", mood: "amigos", minutes: 60 } }), "a", { type: "auto", action: { type: "go" } });
    expect(s.status).toBe("playing");
    s = enter(s, "z", "Zé");
    expect(viewRoom(s, "z", online, now)).toMatchObject({ watch: { final: null } });
    expect(viewRoom(s, "z", online, now).missions).not.toBeNull();
    s = act(act(s, "a", { type: "auto", action: { type: "skip" } }), "a", { type: "auto", action: { type: "go" } });
    expect(s.status).toBe("playing");
    expect(viewRoom(s, "z", online, now).watch).toBeNull();
  });
});
