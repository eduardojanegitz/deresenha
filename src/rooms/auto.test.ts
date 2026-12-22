import { describe, expect, it } from "vitest";
import { challengesFor, themesFor } from "@/content/library";
import { seeded } from "@/engine/core";
import { AUTO_CATALOG, AUTO_MINUTES, AUTO_MOODS, INTRO_MS, pickGame, planNight, themesForMood } from "./auto";
import { EXTRA_DEFAULT_THEMES, EXTRA_THEMES } from "./extra";
import { createRoomState, joinRoom, minPlayersFor, reduceRoom, viewRoom, viewRoomForTv, type RoomAction, type RoomGame, type RoomState } from "./room";
import { roomActionSchema } from "./schema";

const GAMES = ["nota", "infiltrado", "quiz", "voce-prefere", "limite", "mentira", "quem-sou-eu"] as const;
const pools = { nota: challengesFor("nota"), infiltrado: challengesFor("infiltrado"), quiz: challengesFor("quiz"), prefere: challengesFor("voce-prefere"), limite: challengesFor("limite"), mentira: challengesFor("mentira"), quem: challengesFor("quem-sou-eu") };
const themes = { ...(Object.fromEntries(GAMES.map((g) => [g, themesFor(g).map((t) => t.id)])) as Record<(typeof GAMES)[number], string[]>), ...EXTRA_DEFAULT_THEMES };
const NAMES = ["a", "b", "c", "d", "e"];
let now = 1_000_000;
const act = (s: RoomState, who: string, a: RoomAction, seed = 5) => reduceRoom(s, who, roomActionSchema.parse(a) as RoomAction, { now, rng: seeded(seed), pools, presence: Object.fromEntries(NAMES.map((n) => [n, now])) });
const auto = (s: RoomState, action: object, who = "a", seed = 5) => act(s, who, { type: "auto", action } as RoomAction, seed);
const lobby = (n = 5) => {
  now = 1_000_000;
  let s = createRoomState("AUTO", { id: "a", nickname: "a", piece: "bolota" }, now, themes);
  for (const id of NAMES.slice(1, n)) s = joinRoom(s, { id, nickname: id, piece: "pino" }, now);
  return s;
};
const planned = (n = 5, minutes = 90, mood = "amigos") => auto(lobby(n), { type: "plan", mood, minutes });
/** Troca a partida da vez por um quiz curto e joga até o fim, com pontos conhecidos (ganha "b"). */
const finish = (s: RoomState) => {
  let g: RoomState = act({ ...s, status: "lobby", match: null, game: "quiz", auto: null, config: { ...s.config, quiz: { ...s.config.quiz, questions: 3 } }, themes }, "a", { type: "start" });
  g = { ...g, config: s.config, auto: s.auto };
  for (let i = 0; i < 20 && g.status === "playing"; i++) {
    const state = { ...(g.match!.state as object), scores: { a: 10, b: 90, c: 50, d: 0, e: 0 } };
    g = { ...g, match: { game: "quiz", state } as unknown as RoomState["match"] };
    g = act(g, "a", { type: "game", action: { type: (state as unknown as { phase: string }).phase === "question" ? "close" : "next" } });
  }
  return g;
};

describe("planejamento", () => {
  it("monta noites válidas para qualquer clima, duração e tamanho de turma", () => {
    for (const mood of AUTO_MOODS)
      for (const minutes of AUTO_MINUTES)
        for (const n of [2, 3, 5, 8, 12])
          for (let seed = 1; seed <= 6; seed++) {
            const steps = planNight(mood, minutes, n, seeded(seed));
            const tag = `${mood} ${minutes} ${n} ${steps.map((x) => x.game)}`;
            expect(steps.length, tag).toBeGreaterThan(1);
            expect(new Set(steps.map((x) => x.game)).size, tag).toBe(steps.length);
            expect(steps.map((x) => x.final), tag).toEqual(steps.map((_, i) => i === steps.length - 1));
            expect(steps.every((x) => AUTO_CATALOG[x.game]!.min <= n && AUTO_CATALOG[x.game]!.moods.includes(mood)), tag).toBe(true);
            expect(steps.reduce((t, x) => t + x.minutes + 1.5, 0), tag).toBeLessThan(minutes + 5);
          }
  });
  it("o mínimo de pessoas do catálogo é o mesmo de cada jogo", () => {
    const s = lobby();
    for (const g of Object.keys(AUTO_CATALOG) as RoomGame[]) expect(AUTO_CATALOG[g]!.min, g).toBeGreaterThanOrEqual(minPlayersFor({ game: g, config: s.config }));
  });
  it("família nunca recebe tema picante; o Ousado liga o que vem desligado", () => {
    for (const [g, all] of Object.entries(EXTRA_THEMES)) for (const t of themesForMood("familia", all, all)) expect(["role", "amor", "confissoes", "vd-ousado"], g).not.toContain(t);
    for (const mood of ["sexo", "verdade", "eu-nunca"] as const) expect(AUTO_CATALOG[mood]!.moods).not.toContain("familia");
    expect(themesForMood("ousado", ["vd-leve"], ["vd-leve", "vd-ousado"])).toEqual(["vd-leve", "vd-ousado"]);
    expect(themesForMood("amigos", ["vd-leve"], ["vd-leve", "vd-ousado"])).toEqual(["vd-leve"]);
    expect(themesForMood("familia", ["amor", "meu-1"], ["amor", "micos"])).toEqual(["meu-1", "micos"]);
  });
});

describe("a noite na sala", () => {
  it("todos os jogos do catálogo começam de verdade, em todos os climas", () => {
    for (const mood of AUTO_MOODS)
      for (const n of [2, 5])
        for (const g of Object.keys(AUTO_CATALOG) as RoomGame[]) {
          if (!AUTO_CATALOG[g]!.moods.includes(mood) || AUTO_CATALOG[g]!.min > n) continue;
          const s = planned(n, 30, mood);
          const go = auto({ ...s, auto: { ...s.auto!, steps: [{ game: g, minutes: 5, final: false }, s.auto!.steps.at(-1)!] } }, { type: "go" });
          expect([go.status, go.match?.game], `${mood} ${n} ${g}`).toEqual(["playing", g]);
        }
  });

  it("confere, começa, mostra o resultado e segue sozinha para o próximo", () => {
    let s = planned();
    expect(s.auto).toMatchObject({ stage: "review", nextAt: null, endsAt: null });
    expect(() => auto(s, { type: "go" }, "b")).toThrow();
    s = auto(s, { type: "go" });
    expect(s).toMatchObject({ status: "playing", auto: { stage: "play", i: 0, endsAt: now + 90 * 60_000 } });
    s = finish(s);
    expect(s).toMatchObject({ status: "ended", auto: { stage: "result", i: 0 } });
    expect(() => auto(s, { type: "tick" }, "c")).toThrow();
    now = s.auto!.nextAt!;
    s = auto(s, { type: "tick" }, "c");
    expect(s).toMatchObject({ status: "lobby", match: null, auto: { stage: "intro", i: 1, nextAt: now + INTRO_MS } });
    expect(s.game).toBe(s.auto!.steps[1]!.game);
    // Quem chega atrasado entra na tela do próximo jogo.
    s = joinRoom(s, { id: "z", nickname: "Zeca", piece: "capsula" }, now);
    now = s.auto!.nextAt!;
    s = auto(s, { type: "tick" }, "c");
    expect(s.status).toBe("playing");
    expect(s.match!.state.players).toHaveLength(6);
  });

  it("segurar para a contagem; celulares dormindo não fazem a sala disparar", () => {
    let s = auto(auto(planned(), { type: "go" }), { type: "skip" });
    expect(s.night?.matches ?? []).toHaveLength(0);
    s = auto(s, { type: "hold", on: true });
    expect(() => auto(s, { type: "tick" })).toThrow();
    s = auto(s, { type: "hold", on: false });
    now = s.auto!.nextAt! + 10 * 60_000;
    s = auto(s, { type: "tick" });
    expect(s).toMatchObject({ status: "lobby", auto: { stage: "intro", nextAt: now + INTRO_MS } });
  });

  it("a final vale o dobro, fecha a noite e devolve as escolhas do lobby", () => {
    const base = act(lobby(), "a", { type: "set-game", game: "stop" });
    let s = auto(auto(base, { type: "plan", mood: "amigos", minutes: 60 }), { type: "go" });
    s = auto(s, { type: "finale" });
    expect(s.auto!.steps[s.auto!.i]!.final).toBe(true);
    expect(s.auto!.i).toBe(1);
    s = finish(auto(s, { type: "go" }));
    expect(Math.max(...Object.values(s.night!.scores))).toBe(6);
    s = act(s, "a", { type: "back-to-lobby" });
    expect(s).toMatchObject({ status: "lobby", game: "stop", auto: { stage: "over" } });
    expect(s.config).toEqual(base.config);
    expect(s.themes).toEqual(base.themes);
    expect(act(s, "a", { type: "start" })).toMatchObject({ status: "playing", auto: null });
  });

  it("noite atrasada corta o meio e vai para a final; adiantada ganha jogo", () => {
    let s = auto(planned(5, 120), { type: "go" });
    const total = s.auto!.steps.length;
    now = s.auto!.endsAt! - 5 * 60_000;
    s = auto(s, { type: "skip" });
    expect(s.auto!.steps.length).toBeLessThan(total);
    expect(s.auto!.steps[s.auto!.i]!.final).toBe(true);
    let q = auto(planned(5, 90), { type: "go" });
    const plan = q.auto!.steps.length;
    while (q.auto!.i < plan - 2) q = auto(q, { type: "skip" });
    q = auto(q, { type: "skip" });
    expect(q.auto!.steps.length).toBe(plan + 1);
    expect(q.auto!.steps.at(-1)!.final).toBe(true);
  });

  it("se a turma diminui, troca por jogo que ainda serve; com uma pessoa só, espera", () => {
    let s = auto(auto(planned(), { type: "go" }), { type: "skip" });
    for (const id of ["c", "d", "e"]) s = act(s, id, { type: "leave" });
    now = s.auto!.nextAt!;
    const two = auto(s, { type: "tick" }, "b");
    expect(two.status).toBe("playing");
    expect(two.match!.state.players).toHaveLength(2);
    const one = auto(act(s, "b", { type: "leave" }), { type: "tick" });
    expect(one).toMatchObject({ status: "lobby", auto: { stage: "intro", nextAt: null } });
  });

  it("trocar um jogo, encerrar no meio e não deixar mexer na mão", () => {
    let s = planned();
    const old = s.auto!.steps.map((x) => x.game);
    s = auto(s, { type: "swap", index: old.length - 1 }, "a", 9);
    expect(s.auto!.steps.at(-1)!.final).toBe(true);
    expect(s.auto!.steps.at(-1)!.game).not.toBe(old.at(-1));
    expect(() => act(s, "a", { type: "set-game", game: "quiz" })).toThrow();
    s = auto(s, { type: "go" });
    expect(() => auto(s, { type: "swap", index: 0 })).toThrow();
    const game = s.game;
    s = auto(s, { type: "stop" });
    expect(s).toMatchObject({ status: "playing", game, auto: null });
  });

  it("repetir o jogo continua na mesma vez da noite", () => {
    let s = finish(auto(planned(), { type: "go" }));
    s = act(s, "a", { type: "rematch" });
    expect(s).toMatchObject({ status: "playing", auto: { stage: "play", i: 0, nextAt: null } });
  });

  it("celular e telão recebem a sequência, sem o que ficou guardado do lobby", () => {
    const s = planned();
    for (const v of [viewRoom(s, "b", {}, now), viewRoomForTv(s, {}, now)]) {
      expect(v.auto!.steps.length).toBeGreaterThan(1);
      expect(v.auto).not.toHaveProperty("before");
    }
    expect(pickGame("casal", 1, [], seeded(1))).toBeNull();
  });
});
