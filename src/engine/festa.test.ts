import { describe, expect, it } from "vitest";
import { DICIONARIO_WORDS, QUEM_DISSE_PROMPTS, STOP_CATEGORIES, STOP_PACKS, TERMOMETRO_ITEMS } from "@/content/sala-mais";
import { joinNames, seeded, type Player } from "./core";
import { createDicionario, reduceDicionario, viewDicionarioFor } from "./dicionario";
import { createQuemDisse, reduceQuemDisse, viewQuemDisseFor } from "./quemdisse";
import { EXTRA, type ExtraState } from "@/rooms/extra";
import { answered, createStop, normalizeAnswer, parseFields, reduceStop, startsWith, stopCheckMs, STOP_DISPUTE_MS, STOP_DRAW_MS, stopOpen, STOP_GRACE_MS, viewStopFor } from "./stop";
import { createTermometro, reduceTermometro, viewTermometroFor } from "./termometro";

const players: Player[] = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase(), piece: "bolota" }));

it("junta nomes como a gente fala", () => {
  expect([[], ["Ana"], ["Ana", "Duda"], ["Ana", "Duda", "Gui"]].map(joinNames)).toEqual(["", "Ana", "Ana e Duda", "Ana, Duda e Gui"]);
});

describe("Stop", () => {
  const cfg = (rounds: number, seconds = 0) => ({ rounds, seconds, letters: "comuns" as const, double: true });
  const T = STOP_DRAW_MS;
  const start = () => createStop(cfg(2), players.slice(0, 3), STOP_CATEGORIES, seeded(1), 0);
  const filled = () => {
    let s = start();
    const L = s.letter;
    s = reduceStop(s, { type: "write", playerId: "a", answers: s.categories.map(() => `${L}aaa`), now: T }, seeded(2));
    s = reduceStop(s, { type: "write", playerId: "b", answers: [`${L}aaa`, ...s.categories.slice(1).map(() => `${L}bbb`)], now: T }, seeded(2));
    return reduceStop(s, { type: "write", playerId: "c", answers: ["Zzz", `${L}ccc`], now: T }, seeded(2));
  };

  it("confere uma categoria por vez, pontua 10, 5 ou 0 e a maioria anula", () => {
    let s = reduceStop(filled(), { type: "stop", playerId: "a", now: T + 10 }, seeded(2));
    const L = s.letter;
    // Nos segundos de tolerância ainda dá para mandar; depois, não.
    expect(stopOpen(s, T + 10 + STOP_GRACE_MS)).toBe(true);
    expect(() => reduceStop(s, { type: "write", playerId: "c", answers: [], now: T + 11 + STOP_GRACE_MS }, seeded(2))).toThrow();
    s = reduceStop(s, { type: "time-up", now: 9000 }, seeded(2));
    expect([s.phase, s.field, s.until]).toEqual(["check", 0, 9000 + stopCheckMs(3)]);
    let v = viewStopFor(s, "a");
    expect([v.points.a, v.points.b, v.points.c]).toEqual([[5], [5], [0]]);
    // A categoria seguinte ainda é segredo e não pode ser anulada antes da hora.
    expect(v.answers.c).toEqual(["Zzz"]);
    expect(() => reduceStop(s, { type: "mark", playerId: "a", targetId: "c", field: 1, now: 9050 }, seeded(2))).toThrow();
    s = reduceStop(s, { type: "next", now: 9100 }, seeded(2));
    s = reduceStop(s, { type: "mark", playerId: "a", targetId: "c", field: 1, now: 9100 }, seeded(2));
    expect(viewStopFor(s, "a").points.c![1]).toBe(10);
    s = reduceStop(s, { type: "mark", playerId: "b", targetId: "c", field: 1, now: 9100 }, seeded(2));
    v = viewStopFor(s, "a");
    expect([v.points.a![1], v.points.c![1]]).toEqual([10, 0]);
    while (s.phase === "check") s = reduceStop(s, { type: "next", now: 9200 }, seeded(2));
    expect(s.phase).toBe("score");
    expect(s.scores).toEqual({ a: 55, b: 55, c: 0 });
    expect([s.stops.a, s.uniques.a]).toEqual([1, 5]);
    s = reduceStop(s, { type: "next", now: 9300 }, seeded(2));
    expect([s.phase, s.round]).toEqual(["write", 2]);
    expect(s.letter).not.toBe(L);
  });

  it("confirmação de uma categoria que já passou não conta para a seguinte", () => {
    let s = reduceStop(filled(), { type: "close", now: 5000 }, seeded(2));
    s = reduceStop(s, { type: "ready", playerId: "a", field: 0, now: 5001 }, seeded(2));
    expect(s.ready).toEqual(["a"]);
    s = reduceStop(s, { type: "next", now: 5002 }, seeded(2));
    s = reduceStop(s, { type: "ready", playerId: "b", field: 0, now: 5003 }, seeded(2));
    expect([s.field, s.ready]).toEqual([1, []]);
  });

  it("só pede STOP quem preencheu tudo com a letra certa e depois do sorteio", () => {
    const s = filled();
    expect(() => reduceStop(s, { type: "stop", playerId: "c", now: T }, seeded(4))).toThrow();
    expect(() => reduceStop(s, { type: "stop", playerId: "a", now: T - 1 }, seeded(4))).toThrow("Espere");
    expect(startsWith("  Água", "A")).toBe(true);
    expect(startsWith("", "A")).toBe(false);
  });

  it("o tempo começa depois do sorteio, abre a tolerância e, sem respostas, pula a conferência", () => {
    let s = createStop(cfg(1, 60), players.slice(0, 2), STOP_CATEGORIES, seeded(3), 0);
    expect(s.deadline).toBe(60000 + T);
    s = reduceStop(s, { type: "time-up", now: 64000 }, seeded(4));
    expect([s.phase, s.stopAt]).toEqual(["write", 64000]);
    s = reduceStop(s, { type: "time-up", now: 67001 }, seeded(4));
    expect(s.phase).toBe("score");
    s = reduceStop(s, { type: "time-up", now: 90000 }, seeded(4));
    expect(s.phase).toBe("end");
  });

  it("na sala, passa de categoria quando todo mundo conectado confirma", () => {
    const def = EXTRA.stop;
    const ctx = (online: string[]) => ({ rng: seeded(1), now: 5000, actorId: "a", isHost: true, absent: new Set<string>(), themes: [], custom: [], online: new Set(online), seen: [] });
    let s = reduceStop(filled(), { type: "close", now: 5000 }, seeded(2)) as ExtraState;
    s = def.act(s, { type: "ready", field: 0 }, ctx(["a", "b"]));
    expect(def.auto(s, ctx(["a", "b"]))).toBe(s);
    expect(def.auto(s, ctx(["a"]))).toMatchObject({ phase: "check", field: 1, ready: [] });
    expect(() => def.config({ ...def.defaults, fields: "Nome|Cor" })).toThrow("categorias");
  });

  it("o dobro vale uma vez por partida e fica em segredo até a categoria ser conferida", () => {
    let s = reduceStop(filled(), { type: "double", playerId: "a", field: 0, now: T }, seeded(2));
    s = reduceStop(s, { type: "double", playerId: "a", field: 1, now: T }, seeded(2)); // mudou de ideia
    expect([viewStopFor(s, "a").myDouble?.field, viewStopFor(s, "b").myDouble]).toEqual([1, null]);
    s = reduceStop(s, { type: "close", now: 5000 }, seeded(2));
    expect(viewStopFor(s, "b").doubles).toEqual({});
    s = reduceStop(s, { type: "next", now: 5001 }, seeded(2));
    expect(viewStopFor(s, "b").doubles).toEqual({ a: 1 });
    while (s.phase === "check") s = reduceStop(s, { type: "next", now: 5002 }, seeded(2));
    expect([s.lastPoints.a, s.lastPoints.b, s.uniques.a]).toEqual([65, 55, 5]);
    s = reduceStop(s, { type: "next", now: 5003 }, seeded(2));
    expect(() => reduceStop(s, { type: "double", playerId: "a", field: 0, now: 9000 }, seeded(2))).toThrow("já usou");
  });

  it("trocar a letra não gasta a rodada nem o dobro", () => {
    const before = reduceStop(filled(), { type: "double", playerId: "a", field: 0, now: T }, seeded(2));
    const s = reduceStop(before, { type: "swap", now: 9000 }, seeded(5));
    expect([s.round, s.doubles, s.answers, s.startsAt]).toEqual([1, {}, {}, 9000 + STOP_DRAW_MS]);
    expect(s.letter).not.toBe(before.letter);
    expect(s.usedLetters).toContain(before.letter);
  });

  it("aplauso não dá ponto, mas a resposta fica para o fim", () => {
    let s = reduceStop(filled(), { type: "close", now: 5000 }, seeded(2));
    const like = (who: string) => reduceStop(s, { type: "like", playerId: who, targetId: "b", field: 0 }, seeded(2));
    s = like("a");
    s = like("c");
    expect(() => like("b")).toThrow("sua");
    while (s.phase === "check") s = reduceStop(s, { type: "next", now: 5002 }, seeded(2));
    expect(s.scores.b).toBe(55);
    expect(s.claps).toEqual({ b: 2 });
    expect(s.top[0]).toMatchObject({ by: "b", claps: 2, category: s.categories[0] });
  });

  it("contestar segura o relógio uma vez só por resposta", () => {
    let s = reduceStop(filled(), { type: "close", now: 0 }, seeded(2));
    const late = s.until! - 1000;
    const mark = (now: number) => reduceStop(s, { type: "mark", playerId: "a", targetId: "b", field: 0, now }, seeded(2));
    s = mark(late);
    expect(s.until).toBe(late + STOP_DISPUTE_MS);
    s = mark(late + 5000);
    s = mark(late + 6000);
    expect(s.until).toBe(late + STOP_DISPUTE_MS);
  });

  it("o STOP leva as respostas junto e hífen não separa respostas iguais", () => {
    let s = start();
    const all = (x: string) => s.categories.map(() => s.letter + x);
    s = reduceStop(s, { type: "write", playerId: "b", answers: all("a-chuva"), now: T }, seeded(2));
    s = reduceStop(s, { type: "stop", playerId: "a", answers: all("a chuva"), now: T }, seeded(2));
    s = reduceStop(s, { type: "time-up", now: 9000 }, seeded(2));
    expect(viewStopFor(s, "c").points).toMatchObject({ a: [5], b: [5] });
    const texts = { a: ["Bolo"], b: ["Bala"], c: ["bôlo"] };
    expect(answered({ players, answers: texts }, 0).map((p) => p.id)).toEqual(["a", "c", "b"]);
  });

  it("as listas prontas cabem nos limites", () => {
    for (const p of STOP_PACKS) {
      expect(parseFields(p.fields.join("|")), p.name).toEqual(p.fields);
      expect(() => EXTRA.stop.config({ ...EXTRA.stop.defaults, fields: p.fields.join("|") }), p.name).not.toThrow();
    }
    for (const c of STOP_CATEGORIES) expect(c.length, c).toBeLessThanOrEqual(30);
  });

  it("usa as categorias da turma, na ordem dela e sem repetidas", () => {
    const fields = parseFields(" Nome | nome||Apelido do  Beto|Animal|Cor ");
    expect(fields).toEqual(["Nome", "Apelido do Beto", "Animal", "Cor"]);
    expect(createStop(cfg(1), players, STOP_CATEGORIES, seeded(1), 0, fields).categories).toEqual(fields);
  });

  it("compara respostas sem acento nem maiúscula", () => {
    expect(normalizeAnswer("  Pão  de Açúcar ")).toBe("pao de acucar");
  });
});

describe("Quem disse isso?", () => {
  it("chute certo vale 1 e quem engana ganha 1 por pessoa", () => {
    let s = createQuemDisse({ rounds: 1 }, players.slice(0, 3), QUEM_DISSE_PROMPTS, seeded(5));
    for (const id of ["a", "b", "c"]) s = reduceQuemDisse(s, { type: "write", playerId: id, text: `resposta ${id}` }, QUEM_DISSE_PROMPTS, seeded(6));
    s = reduceQuemDisse(s, { type: "open-guess" }, QUEM_DISSE_PROMPTS, seeded(6));
    const of = (author: string) => s.ballot.find((b) => b.author === author)!.id;
    // Ninguém vê o autor antes da revelação.
    expect(viewQuemDisseFor(s, "a").ballot.every((b) => b.author === null)).toBe(true);
    expect(() => reduceQuemDisse(s, { type: "guess", playerId: "a", ballotId: of("a"), targetId: "b" }, QUEM_DISSE_PROMPTS, seeded(6))).toThrow();
    s = reduceQuemDisse(s, { type: "guess", playerId: "a", ballotId: of("b"), targetId: "b" }, QUEM_DISSE_PROMPTS, seeded(6));
    s = reduceQuemDisse(s, { type: "guess", playerId: "a", ballotId: of("c"), targetId: "b" }, QUEM_DISSE_PROMPTS, seeded(6));
    s = reduceQuemDisse(s, { type: "reveal" }, QUEM_DISSE_PROMPTS, seeded(6));
    expect(s.gained).toEqual({ a: 1, c: 1 });
    s = reduceQuemDisse(s, { type: "next" }, QUEM_DISSE_PROMPTS, seeded(6));
    expect(s.phase).toBe("end");
  });
});

describe("Dicionário maluco", () => {
  it("achar a verdadeira vale 2 e cada pessoa enganada vale 1", () => {
    let s = createDicionario({ rounds: 1 }, players.slice(0, 3), DICIONARIO_WORDS, seeded(7));
    s = reduceDicionario(s, { type: "write", playerId: "a", text: "Um tipo de queijo suíço." }, DICIONARIO_WORDS, seeded(8));
    s = reduceDicionario(s, { type: "write", playerId: "b", text: "Dança típica do interior." }, DICIONARIO_WORDS, seeded(8));
    // C sabia a palavra e escreveu a definição certa: não entra repetida.
    s = reduceDicionario(s, { type: "write", playerId: "c", text: s.word.meaning }, DICIONARIO_WORDS, seeded(8));
    s = reduceDicionario(s, { type: "open-vote" }, DICIONARIO_WORDS, seeded(8));
    expect(s.options).toHaveLength(3);
    expect(viewDicionarioFor(s, "a").word.meaning).toBeNull();
    const real = s.options.find((o) => o.author === null)!.id;
    const ofA = s.options.find((o) => o.author === "a")!.id;
    s = reduceDicionario(s, { type: "vote", playerId: "b", optionId: real }, DICIONARIO_WORDS, seeded(8));
    s = reduceDicionario(s, { type: "vote", playerId: "c", optionId: ofA }, DICIONARIO_WORDS, seeded(8));
    expect(() => reduceDicionario(s, { type: "vote", playerId: "a", optionId: ofA }, DICIONARIO_WORDS, seeded(8))).toThrow();
    s = reduceDicionario(s, { type: "reveal" }, DICIONARIO_WORDS, seeded(8));
    expect(s.gained).toEqual({ b: 2, a: 1 });
  });

  it("as palavras não se repetem", () => {
    const words = DICIONARIO_WORDS.map((w) => w.word.toLowerCase());
    expect(new Set(words).size).toBe(words.length);
    expect(words.length).toBeGreaterThanOrEqual(60);
  });
});

describe("Termômetro", () => {
  it("chute exato vale 3, errar por 1 vale 2, por 2 vale 1, e a vez gira", () => {
    let s = createTermometro({ rounds: 2 }, players, TERMOMETRO_ITEMS, seeded(9));
    const t = s.targetId;
    const others = players.map((p) => p.id).filter((id) => id !== t);
    expect(() => reduceTermometro(s, { type: "reveal" }, TERMOMETRO_ITEMS, seeded(1))).toThrow();
    s = reduceTermometro(s, { type: "set", playerId: t, value: 7 }, TERMOMETRO_ITEMS, seeded(1));
    s = reduceTermometro(s, { type: "set", playerId: others[0]!, value: 7 }, TERMOMETRO_ITEMS, seeded(1));
    s = reduceTermometro(s, { type: "set", playerId: others[1]!, value: 8 }, TERMOMETRO_ITEMS, seeded(1));
    s = reduceTermometro(s, { type: "set", playerId: others[2]!, value: 2 }, TERMOMETRO_ITEMS, seeded(1));
    expect(viewTermometroFor(s, others[0]!).values).toEqual({});
    s = reduceTermometro(s, { type: "reveal" }, TERMOMETRO_ITEMS, seeded(1));
    expect(s.gained).toEqual({ [others[0]!]: 3, [others[1]!]: 2, [t]: 1 });
    s = reduceTermometro(s, { type: "next" }, TERMOMETRO_ITEMS, seeded(1));
    expect(s.targetId).not.toBe(t);
  });

  it("pula a vez de quem saiu", () => {
    const s = createTermometro({ rounds: 3 }, players, TERMOMETRO_ITEMS, seeded(10));
    const next = reduceTermometro(s, { type: "skip-target", absent: [] }, TERMOMETRO_ITEMS, seeded(1));
    expect(next.targetId).not.toBe(s.targetId);
  });
});
