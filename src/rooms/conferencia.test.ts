import { describe, expect, it } from "vitest";
import { CHECK_RELEASE_MS, checkMs, type Applause, type Check } from "@/engine/conferencia";
import { seeded } from "@/engine/core";
import { EXTRA_THEMES } from "./extra";
import { createRoomState, filmMoments, joinRoom, reduceRoom, viewRoom, viewRoomForTv, type RoomAction, type RoomState } from "./room";

const pools = { nota: [], infiltrado: [], quiz: [], prefere: [], limite: [], mentira: [], quem: [] };
const themes = { nota: [], infiltrado: [], quiz: [], "voce-prefere": [], limite: [], mentira: [], "quem-sou-eu": [], ...EXTRA_THEMES };
const IDS = ["a", "b", "c"];
const T = 1_000_000;
/** `on`: quem está com o celular aberto. */
const act = (s: RoomState, who: string, a: RoomAction, now = T, on = IDS) => reduceRoom(s, who, a, { now, rng: seeded(5), pools, presence: Object.fromEntries(on.map((id) => [id, now])) });
const game = (s: RoomState, who: string, action: object, now = T, on = IDS) => act(s, who, { type: "game", action } as RoomAction, now, on);

type M = { phase: string; round: number; check?: Check | null; top?: Applause[]; ballot: { id: string; author: string }[]; options: { id: string; author: string | null }[]; authors: string[]; scores: Record<string, number> };
const st = (s: RoomState) => s.match!.state as unknown as M;
type G = "complete" | "quem-disse" | "dicionario" | "pensa";
function start(g: G) {
  let s = createRoomState("CONF", { id: "a", nickname: "Ana", piece: "bolota" }, T, themes);
  s = joinRoom(joinRoom(s, { id: "b", nickname: "Beto", piece: "pino" }, T), { id: "c", nickname: "Caio", piece: "tijolo" }, T);
  return act(act(s, "a", { type: "set-game", game: g }), "a", { type: "start" });
}
/** Joga a rodada até a revelação. */
function reveal(s: RoomState, g: G, now = T) {
  for (const id of IDS) s = game(s, id, { type: "write", text: `texto de ${id}` }, now);
  if (g === "complete") for (const id of IDS) s = game(s, id, { type: "vote", ballotId: st(s).ballot.find((b) => b.author === (id === "b" ? "a" : "b"))!.id }, now);
  if (g === "dicionario") for (const id of IDS) s = game(s, id, { type: "vote", optionId: st(s).options.find((o) => o.author === null)!.id }, now);
  if (g === "quem-disse") for (const id of IDS) for (const b of st(s).ballot.filter((x) => x.author !== id)) s = game(s, id, { type: "guess", ballotId: b.id, targetId: IDS.find((x) => x !== id)! }, now);
  expect(st(s).phase).toBe("reveal");
  return s;
}
const itemOf = (s: RoomState, g: G, who: string) => (g === "pensa" ? `textode${who}` : (g === "dicionario" ? st(s).options : st(s).ballot).find((x) => x.author === who)!.id);
const GAMES: G[] = ["complete", "quem-disse", "dicionario", "pensa"];

describe("conferência das revelações", () => {
  it.each(GAMES)("%s: aplauso não dá ponto, e a resposta vai para as melhores", (g) => {
    let s = reveal(start(g), g);
    const scores = st(s).scores;
    const id = itemOf(s, g, "b");
    s = game(s, "a", { type: "check-clap", id, on: true, round: 1 });
    s = game(s, "a", { type: "check-clap", id, on: true, round: 1 });
    s = game(s, "c", { type: "check-clap", id, on: true, round: 1 });
    expect(() => game(s, "b", { type: "check-clap", id, on: true, round: 1 })).toThrow(/sua/);
    expect(st(s).check!.claps[id]).toEqual(["a", "c"]);
    expect(game(s, "c", { type: "check-clap", id, on: false, round: 1 }).match!.state).toMatchObject({ check: { claps: { [id]: ["a"] } } });
    s = game(s, "a", { type: "next" });
    expect(st(s)).toMatchObject({ phase: "write", round: 2, check: null, top: [{ by: ["b"], text: "texto de b", claps: 2, round: 1 }] });
    expect(st(s).scores).toEqual(scores);
  });

  it.each(GAMES)("%s: segue quando todos avisam ou quando o tempo acaba", (g) => {
    const s = reveal(start(g), g);
    let r = game(game(s, "a", { type: "check-ok", round: 1 }), "b", { type: "check-ok", round: 1 });
    expect(st(r).phase).toBe("reveal");
    r = game(r, "c", { type: "check-ok", round: 1 });
    expect(st(r)).toMatchObject({ phase: "write", round: 2 });
    // Toque atrasado da rodada anterior não mexe na próxima.
    r = reveal(r, g);
    expect(st(game(r, "a", { type: "check-ok", round: 1 })).check!.ready).toEqual([]);

    const until = s.deadline!;
    expect(until).toBeGreaterThan(T);
    expect(() => act(s, "b", { type: "time-up" }, until - 1)).toThrow();
    const late = act(s, "b", { type: "time-up" }, until + 1);
    expect(st(late)).toMatchObject({ phase: "write", round: 2 });
    expect(late.deadline).toBeNull();
  });

  it("quem está sem sinal não segura a turma", () => {
    const s = reveal(start("complete"), "complete");
    const on = ["a", "b"];
    const later = T + 1000;
    const alone = reduceRoom(s, "a", { type: "game", action: { type: "check-ok", round: 1 } } as RoomAction, { now: later, rng: seeded(5), pools, presence: { a: later, b: later } });
    expect(st(alone).phase).toBe("reveal");
    expect(st(game(alone, "b", { type: "check-ok", round: 1 }, later, on)).phase).toBe("write");
  });

  it("segurar para o relógio até a história acabar", () => {
    let s = reveal(start("quem-disse"), "quem-disse");
    s = game(s, "b", { type: "check-ok", round: 1 });
    s = game(s, "b", { type: "check-hold", on: true, round: 1 });
    expect(s.deadline).toBeNull();
    expect(st(s).check).toMatchObject({ held: "b", ready: [] });
    expect(() => act(s, "a", { type: "time-up" }, T + 999_999)).toThrow();
    s = game(game(s, "a", { type: "check-ok", round: 1 }), "c", { type: "check-ok", round: 1 });
    expect(st(s).phase).toBe("reveal");
    const freed = game(s, "a", { type: "check-hold", on: false, round: 1 }, T + 60_000);
    expect(freed.deadline).toBe(T + 60_000 + CHECK_RELEASE_MS);
    // Quem segurou avisa que acabou: todo mundo pronto, segue.
    expect(st(game(s, "b", { type: "check-ok", round: 1 })).phase).toBe("write");
    // Quem comanda sempre pode passar.
    expect(st(game(s, "a", { type: "next" })).phase).toBe("write");
  });

  it("na última rodada, o tempo leva ao resultado e fecha a partida", () => {
    let s = act(createRoomState("CONF", { id: "a", nickname: "Ana", piece: "bolota" }, T, themes), "a", { type: "set-game", game: "complete" });
    for (const id of ["b", "c"]) s = joinRoom(s, { id, nickname: id, piece: "pino" }, T);
    s = act(act(s, "a", { type: "configure", extra: { rounds: 2 } }), "a", { type: "start" });
    s = game(reveal(s, "complete"), "a", { type: "next" });
    s = reveal(s, "complete");
    s = game(s, "a", { type: "check-clap", id: itemOf(s, "complete", "b"), on: true, round: 2 });
    s = act(s, "a", { type: "time-up" }, s.deadline! + 1);
    expect(s.status).toBe("ended");
    expect(st(s).top).toHaveLength(1);
  });

  it("partida começada antes da conferência continua funcionando", () => {
    const s = reveal(start("pensa"), "pensa");
    const { check: _c, top: _t, ...old } = st(s);
    const before = { ...s, match: { ...s.match!, state: old } } as unknown as RoomState;
    expect(viewRoom(before, "a", {}, T).match!.state).toMatchObject({ check: null, top: [] });
    expect(st(game(before, "a", { type: "next" })).phase).toBe("write");
  });

  it("mais respostas, mais tempo, até o limite", () => {
    const t = { base: 12, each: 3, max: 40 };
    expect([1, 4, 12].map((n) => checkMs(n, t))).toEqual([15_000, 24_000, 40_000]);
  });

  it("o telão mostra os aplausos só na revelação", () => {
    let s = start("complete");
    const tv = () => viewRoomForTv(s, {}, T).match!.state as unknown as M;
    expect(tv().check).toBeNull();
    s = reveal(s, "complete");
    const id = itemOf(s, "complete", "b");
    s = game(s, "a", { type: "check-clap", id, on: true, round: 1 });
    expect(tv().check!.claps[id]).toEqual(["a"]);
  });

  it.each(["quem-disse", "pensa"] as const)("%s: a mais aplaudida entra no filme; sem aplauso, nada", (g) => {
    let s = reveal(start(g), g);
    expect(filmMoments(game(s, "a", { type: "next" }))).toEqual([]);
    s = game(s, "a", { type: "check-clap", id: itemOf(s, g, "b"), on: true, round: 1 });
    expect(filmMoments(game(s, "a", { type: "next" }))).toMatchObject([{ kind: "answer", who: { name: "Beto" }, text: "texto de b", foot: "1 aplauso" }]);
  });
});
