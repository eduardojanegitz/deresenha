import { describe, expect, it } from "vitest";
import { DICIONARIO_WORDS, QUEM_DISSE_PROMPTS, STOP_CATEGORIES, TERMOMETRO_ITEMS } from "@/content/sala-mais";
import { seeded, type Player } from "./core";
import { createDicionario, reduceDicionario, viewDicionarioFor } from "./dicionario";
import { createQuemDisse, reduceQuemDisse, viewQuemDisseFor } from "./quemdisse";
import { createStop, normalizeAnswer, reduceStop, stopOpen, STOP_GRACE_MS, viewStopFor } from "./stop";
import { createTermometro, reduceTermometro, viewTermometroFor } from "./termometro";

const players: Player[] = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase(), piece: "bolota" }));

describe("Stop", () => {
  const start = () => createStop({ rounds: 2, seconds: 0 }, players.slice(0, 3), STOP_CATEGORIES, seeded(1), 0);

  it("pontua 10 para resposta só sua, 5 repetida e 0 para letra errada ou anulada", () => {
    let s = start();
    const L = s.letter;
    const fill = (first: string) => s.categories.map(() => `${L}${first}`);
    s = reduceStop(s, { type: "write", playerId: "a", answers: fill("aaa"), now: 1 }, seeded(2));
    s = reduceStop(s, { type: "write", playerId: "b", answers: [`${L}aaa`, ...s.categories.slice(1).map(() => `${L}bbb`)], now: 1 }, seeded(2));
    s = reduceStop(s, { type: "write", playerId: "c", answers: ["Zzz", `${L}ccc`], now: 1 }, seeded(2));
    s = reduceStop(s, { type: "stop", playerId: "a", now: 10 }, seeded(2));
    // Nos segundos de tolerância ainda dá para mandar; depois, não.
    expect(stopOpen(s, 10 + STOP_GRACE_MS)).toBe(true);
    expect(() => reduceStop(s, { type: "write", playerId: "c", answers: [], now: 11 + STOP_GRACE_MS }, seeded(2))).toThrow();
    s = reduceStop(s, { type: "time-up", now: 11 + STOP_GRACE_MS }, seeded(2));
    expect(s.phase).toBe("check");
    const v = viewStopFor(s, "a");
    expect(v.points.a![0]).toBe(5); // igual à do B
    expect(v.points.b![0]).toBe(5);
    expect(v.points.c![0]).toBe(0); // não começa com a letra
    expect(v.points.c![1]).toBe(10);
    expect(v.points.a![1]).toBe(10);
    // Um "não vale" sozinho não anula; a maioria dos outros (A e B) anula.
    s = reduceStop(s, { type: "mark", playerId: "a", targetId: "c", field: 1 }, seeded(2));
    expect(viewStopFor(s, "a").points.c![1]).toBe(10);
    s = reduceStop(s, { type: "mark", playerId: "b", targetId: "c", field: 1 }, seeded(2));
    expect(viewStopFor(s, "a").points.c![1]).toBe(0);
    s = reduceStop(s, { type: "next", now: 20 }, seeded(2));
    expect(s.round).toBe(2);
    expect(s.letter).not.toBe(L);
  });

  it("só pede STOP quem preencheu tudo, e o fim do tempo abre a tolerância", () => {
    let s = createStop({ rounds: 1, seconds: 60 }, players.slice(0, 2), STOP_CATEGORIES, seeded(3), 0);
    expect(() => reduceStop(s, { type: "stop", playerId: "a", now: 5 }, seeded(4))).toThrow();
    expect(s.deadline).toBe(60000);
    s = reduceStop(s, { type: "time-up", now: 60000 }, seeded(4));
    expect(s.stopAt).toBe(60000);
    s = reduceStop(s, { type: "time-up", now: 63001 }, seeded(4));
    expect(s.phase).toBe("check");
    s = reduceStop(s, { type: "next", now: 70000 }, seeded(4));
    expect(s.phase).toBe("end");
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
