import { describe, expect, it } from "vitest";
import { seeded } from "@/engine/core";
import type { DesenhaState } from "@/engine/desenha";
import { pointCount, type Stroke } from "@/engine/draw";
import { EXTRA_THEMES } from "@/rooms/extra";
import { createRoomState, filmMoments, joinRoom, reduceRoom, viewRoom, viewRoomForTv, type RoomAction, type RoomState } from "@/rooms/room";
import { skinsFor } from "./draw";
import { addMoments, thinStrokes, type FilmMoment } from "./moments";
import { autoPick, buildTimeline, MAX_PICKS, type FilmPick } from "./script";

const pools = { nota: [], infiltrado: [], quiz: [], prefere: [], limite: [], mentira: [], quem: [] };
const themes = { nota: [], infiltrado: [], quiz: [], "voce-prefere": [], limite: [], mentira: [], "quem-sou-eu": [], ...EXTRA_THEMES };
const IDS = ["a", "b", "c"];
const presence = { a: 1000, b: 1000, c: 1000 };
const act = (s: RoomState, who: string, a: RoomAction, now = 1000) => reduceRoom(s, who, a, { now, rng: seeded(5), pools, presence });
const game = (s: RoomState, who: string, action: object, now?: number) => act(s, who, { type: "game", action } as RoomAction, now);
const start = (g: RoomState["game"]) => {
  let s = createRoomState("FILM", { id: "a", nickname: "Ana", piece: "bolota" }, 1000, themes);
  s = joinRoom(joinRoom(s, { id: "b", nickname: "Beto", piece: "pino" }, 1000), { id: "c", nickname: "Caio", piece: "tijolo" }, 1000);
  return act(act(s, "a", { type: "set-game", game: g }), "a", { type: "start" });
};
const stroke = (id: string, n = 4): Stroke => ({ id, g: id, c: 0, w: 1, p: Array.from({ length: n * 2 }, (_, i) => i % 700) });

describe("momentos da noite", () => {
  it("guarda o desenho na revelação, com o chute errado, e sobrevive à volta ao lobby", () => {
    let s = start("desenha");
    const d = () => s.match!.state as unknown as DesenhaState;
    const drawer = d().drawerId;
    const [x, y] = IDS.filter((i) => i !== drawer) as [string, string];
    s = game(s, drawer, { type: "choose", index: 0 });
    s = game(s, drawer, { type: "draw", strokes: [stroke("t1")] });
    s = game(s, x, { type: "guess", text: "geladeira voadora" });
    expect(filmMoments(s)).toEqual([]);
    const word = d().word!;
    s = game(game(s, x, { type: "guess", text: word }), y, { type: "guess", text: word });
    s = act(s, "a", { type: "back-to-lobby" });
    expect(filmMoments(s)).toMatchObject([{ kind: "drawing", word, solved: 2, guess: "geladeira voadora" }]);
    // O filme é pesado: nem a sala nem o telão carregam os momentos a cada consulta.
    expect(JSON.stringify([viewRoom(s, "a", presence, 1000), viewRoomForTv(s, presence, 1000)])).not.toContain("geladeira voadora");
    expect(filmMoments(act(s, "a", { type: "reset-night" }))).toEqual([]);
  });

  it("guarda a resposta mais votada do Complete a frase, uma vez só", () => {
    let s = start("complete");
    for (const id of IDS) s = game(s, id, { type: "write", text: `resposta de ${id}` });
    const ballot = (s.match!.state as unknown as { ballot: { id: string; author: string }[] }).ballot;
    const of = (id: string) => ballot.find((b) => b.author === id)!.id;
    s = game(s, "a", { type: "vote", ballotId: of("b") });
    s = game(s, "c", { type: "vote", ballotId: of("b") });
    s = game(s, "b", { type: "vote", ballotId: of("a") });
    s = act(s, "a", { type: "react", emoji: "😂" });
    expect(filmMoments(s)).toMatchObject([{ kind: "quote", who: { name: "Beto" }, text: "resposta de b", votes: 2 }]);
  });

  it("Stop: a resposta mais aplaudida da letra; sem aplauso, nada", () => {
    let s = start("stop");
    const later = 20_000;
    const L = (s.match!.state as unknown as { letter: string }).letter;
    for (const id of IDS) s = game(s, id, { type: "write", answers: [`${L} de ${id}`] }, later);
    s = game(s, "a", { type: "close" }, later);
    const quiet = game(s, "a", { type: "next" }, later);
    expect(filmMoments(quiet)).toEqual([]);
    s = game(s, "a", { type: "like", targetId: "b", field: 0 }, later);
    s = game(s, "c", { type: "like", targetId: "b", field: 0 }, later);
    s = game(s, "a", { type: "next" }, later);
    expect(filmMoments(s)).toMatchObject([{ kind: "answer", who: { name: "Beto" }, tag: `Stop com ${L}`, text: `${L} de b`, foot: "2 aplausos" }]);
  });

  it("Dicionário maluco: a invenção que mais enganou, nunca o significado de verdade", () => {
    let s = start("dicionario");
    for (const id of IDS) s = game(s, id, { type: "write", text: `invento de ${id}` });
    const options = (s.match!.state as unknown as { options: { id: string; author: string | null }[] }).options;
    const of = (id: string | null) => options.find((o) => o.author === id)!.id;
    s = game(s, "a", { type: "vote", optionId: of("c") });
    s = game(s, "b", { type: "vote", optionId: of("c") });
    s = game(s, "c", { type: "vote", optionId: of(null) });
    expect(filmMoments(s)).toMatchObject([{ kind: "answer", who: { name: "Caio" }, text: "invento de c", foot: "enganou 2 pessoas" }]);
  });

  it("Telefone sem fio: a frase do começo, a do fim e o desenho", () => {
    let s = start("telefone");
    for (const id of IDS) s = game(s, id, { type: "submit", text: `frase de ${id}` });
    for (const id of IDS) s = game(s, id, { type: "submit", strokes: [stroke(id)] });
    for (const id of IDS) s = game(s, id, { type: "submit", text: `virou ${id}` });
    for (let i = 0; i < 20 && s.status === "playing"; i++) s = game(s, "a", { type: "show-next" });
    const m = filmMoments(s);
    expect(m).toHaveLength(2);
    expect(m[0]).toMatchObject({ kind: "phone", from: expect.stringMatching(/^frase/), to: expect.stringMatching(/^virou/) });
  });

  it("missões cumpridas entram, com elas valendo ou encerradas; as anuladas, não", () => {
    let s = act(start("provavel"), "a", { type: "missions", action: { type: "start" } });
    const claim = (id: string) => act(s, id, { type: "missions", action: { type: "claim", n: s.missions!.hands[id]!.n } });
    s = claim("b");
    s = claim("c");
    const n = s.missions!.feed.at(-1)!.n;
    s = act(act(s, "a", { type: "missions", action: { type: "contest", n } }), "b", { type: "missions", action: { type: "contest", n } });
    expect(filmMoments(s)).toMatchObject([{ kind: "mission", who: { name: "Beto" } }]);
    expect(filmMoments(act(s, "a", { type: "missions", action: { type: "stop" } }))).toHaveLength(1);
  });

  it("não deixa a sala crescer sem fim: desenhos simplificados e poucos por tipo", () => {
    const thin = thinStrokes([stroke("x", 6000)]);
    expect(pointCount(thin)).toBeLessThan(1700);
    expect(thin[0]!.p.slice(-2)).toEqual(stroke("x", 6000).p.slice(-2));
    const who = { name: "Ana", piece: "bolota" as const };
    const many: FilmMoment[] = Array.from({ length: 9 }, (_, i) => ({ kind: "quote", at: i, who, prompt: "", text: `${i}`, votes: i % 5 }));
    expect(addMoments([], many).map((m) => (m as { votes: number }).votes).sort()).toEqual([2, 3, 3, 4]);
  });
});

describe("roteiro", () => {
  const who = { name: "Ana", piece: "bolota" as const };
  const picks: FilmPick[] = [
    ...Array.from({ length: 6 }, (_, i): FilmPick => ({ kind: "title", at: i, who, text: `t${i}`, votes: 1 })),
    { kind: "drawing", at: 7, who, word: "gato", strokes: [], solved: 0, guess: null },
    { kind: "line", at: 8, game: "Truco", text: "x" },
  ];
  it("reveza os tipos e respeita o máximo", () => {
    const set = autoPick(picks);
    expect(set.size).toBe(MAX_PICKS);
    expect(set.has(6) && set.has(7)).toBe(true);
    expect(autoPick([]).size).toBe(0);
  });
  it("nenhuma cena esconde o boneco nem repete a cor da anterior", () => {
    const pieces = ["bolota", "tijolo", "pino", "meialua", "capsula", "estrela"] as const;
    for (const a of pieces)
      for (const b of pieces) {
        const bg = skinsFor([a, b, a, b, a, b].map((piece): FilmPick => ({ kind: "title", at: 0, who: { name: "", piece }, text: "", votes: 1 }))).map((x) => x.bg);
        bg.forEach((c, i) => i > 0 && expect(c).not.toBe(bg[i - 1]));
      }
    expect(skinsFor([{ kind: "title", at: 0, who, text: "", votes: 1 }])[0]!.bg).not.toBe("#ff6f91");
  });
  it("fica em cerca de 30 segundos, mesmo com as cenas mais longas", () => {
    const phone: FilmPick = { kind: "phone", at: 0, who, from: "a", to: "b", strokes: [] };
    const t = buildTimeline([{ kind: "intro", title: "", date: "", people: [] }, { kind: "numbers", matches: 1, people: 3 }, ...Array(MAX_PICKS).fill(phone), { kind: "podium", rows: [] }, { kind: "outro", host: "" }]);
    expect(t.total).toBeLessThan(33);
    expect(t.scenes[1]!.start).toBe(t.scenes[0]!.end);
  });
});
