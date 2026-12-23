import { describe, expect, it } from "vitest";
import { PENSA_PROMPTS, TABU_CARDS, VD_CARDS } from "@/content/sala-jogos";
import { THEMES } from "@/content/library";
import { EXTRA_DEFAULT_THEMES } from "@/rooms/extra";
import { seeded, type Player } from "./core";
import { createPensa, pensaGroups, pensaKey, reducePensa, viewPensaFor } from "./pensa";
import { createTabu, reduceTabu, viewTabuFor } from "./tabu";
import { createVerdade, reduceVerdade, verdadeAllVoted, viewVerdadeFor } from "./verdade";

const players: Player[] = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase(), piece: "bolota" }));
const norm = (x: string) =>
  x
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

describe("conteúdo", () => {
  it("não tem ids nem textos repetidos", () => {
    for (const list of [PENSA_PROMPTS, TABU_CARDS, VD_CARDS]) {
      const ids = list.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    expect(new Set(PENSA_PROMPTS.map((p) => p.text)).size).toBe(PENSA_PROMPTS.length);
    expect(new Set(VD_CARDS.map((p) => p.text)).size).toBe(VD_CARDS.length);
  });
  it("toda carta da Palavra proibida tem 4 proibidas diferentes, sem a própria palavra", () => {
    for (const c of TABU_CARDS) {
      expect(c.banned, c.word).toHaveLength(4);
      expect(new Set(c.banned.map(norm)).size, c.word).toBe(4);
      expect(c.banned.map(norm), c.word).not.toContain(norm(c.word));
    }
  });
  it("todo tema tem rótulo e verdade ou desafio tem os dois tipos nos dois níveis", () => {
    for (const p of [...PENSA_PROMPTS, ...VD_CARDS]) expect(THEMES.some((t) => t.id === p.theme), p.theme).toBe(true);
    for (const theme of ["vd-leve", "vd-junto", "vd-palco", "vd-ousado"]) for (const kind of ["verdade", "desafio"]) expect(VD_CARDS.some((c) => c.theme === theme && c.kind === kind)).toBe(true);
  });
  it("sala nova começa sem as cartas ousadas", () => {
    expect(EXTRA_DEFAULT_THEMES.verdade).toEqual(["vd-leve", "vd-junto", "vd-palco"]);
  });
});

describe("Pensou igual", () => {
  it("junta acento, artigo, maiúscula e plural", () => {
    expect(pensaKey("Maçãs")).toBe(pensaKey("a maçã"));
    expect(pensaKey("MORANGO")).toBe(pensaKey("morangos"));
    expect(pensaKey("Homem-Aranha")).toBe(pensaKey("homem aranha"));
    expect(pensaKey("O")).toBe("o");
  });
  it("cada um ganha 1 ponto por pessoa que escreveu igual", () => {
    let s = createPensa({ rounds: 2 }, players, PENSA_PROMPTS, seeded(1));
    s = reducePensa(s, { type: "write", playerId: "a", text: "Morango" }, PENSA_PROMPTS, seeded(2));
    expect(viewPensaFor(s, "b").groups).toEqual([]);
    s = reducePensa(s, { type: "write", playerId: "b", text: "morangos" }, PENSA_PROMPTS, seeded(2));
    s = reducePensa(s, { type: "write", playerId: "c", text: "Morango" }, PENSA_PROMPTS, seeded(2));
    s = reducePensa(s, { type: "write", playerId: "d", text: "Cereja" }, PENSA_PROMPTS, seeded(2));
    s = reducePensa(s, { type: "reveal" }, PENSA_PROMPTS, seeded(2));
    expect(s.scores).toMatchObject({ a: 2, b: 2, c: 2, d: 0 });
    expect(pensaGroups(s.answers)[0]!.ids).toHaveLength(3);
  });
});

describe("Palavra proibida", () => {
  it("só quem descreve vê a carta; acerto vale para os dois; apito perde a carta", () => {
    let s = createTabu({ rounds: 1, seconds: 60 }, players.slice(0, 3), TABU_CARDS, seeded(3));
    const d = s.describerId;
    const other = s.order.find((id) => id !== d)!;
    expect(s.phase).toBe("ready");
    s = reduceTabu(s, { type: "start", now: 0 }, TABU_CARDS, seeded(4));
    expect(s.deadline).toBe(60_000);
    expect(viewTabuFor(s, d).card?.word).toBeTruthy();
    expect(viewTabuFor(s, other).card).toBeNull();
    expect(() => reduceTabu(s, { type: "hit", guesserId: d }, TABU_CARDS, seeded(4))).toThrow();
    const first = s.card.id;
    s = reduceTabu(s, { type: "hit", guesserId: other }, TABU_CARDS, seeded(4));
    expect(s.card.id).not.toBe(first);
    expect(s.scores[d]).toBe(1);
    expect(s.scores[other]).toBe(1);
    s = reduceTabu(s, { type: "buzz", playerId: other }, TABU_CARDS, seeded(5));
    s = reduceTabu(s, { type: "skip" }, TABU_CARDS, seeded(6));
    expect(s.log.map((l) => l.result)).toEqual(["hit", "foul", "skip"]);
    expect(s.scores[d]).toBe(1);
    s = reduceTabu(s, { type: "time-up" }, TABU_CARDS, seeded(7));
    expect(s.phase).toBe("summary");
    s = reduceTabu(s, { type: "next" }, TABU_CARDS, seeded(8));
    expect(s.phase).toBe("ready");
    expect(s.describerId).not.toBe(d);
    expect(s.log).toEqual([]);
  });
  it("pula quem saiu e termina depois da última vez", () => {
    let s = createTabu({ rounds: 1, seconds: 45 }, players.slice(0, 3), TABU_CARDS, seeded(3));
    const [, second, third] = s.order;
    s = reduceTabu(s, { type: "pass-turn", absent: [second!] }, TABU_CARDS, seeded(4));
    expect(s.describerId).toBe(third);
    s = reduceTabu(s, { type: "start", now: 0 }, TABU_CARDS, seeded(4));
    s = reduceTabu(s, { type: "time-up" }, TABU_CARDS, seeded(4));
    s = reduceTabu(s, { type: "next" }, TABU_CARDS, seeded(4));
    expect(s.phase).toBe("end");
  });
});

describe("Verdade ou desafio", () => {
  it("desafio que valeu dá 2; quem está na vez não vota; troca só uma vez", () => {
    let s = createVerdade({ rounds: 1 }, players.slice(0, 3), seeded(9));
    const me = s.playerId;
    const [x, y] = s.order.filter((id) => id !== me);
    s = reduceVerdade(s, { type: "choose", kind: "desafio" }, VD_CARDS, seeded(10));
    expect(s.card?.kind).toBe("desafio");
    s = reduceVerdade(s, { type: "swap" }, VD_CARDS, seeded(11));
    expect(() => reduceVerdade(s, { type: "swap" }, VD_CARDS, seeded(12))).toThrow();
    expect(() => reduceVerdade(s, { type: "vote", playerId: me, ok: true }, VD_CARDS, seeded(12))).toThrow();
    s = reduceVerdade(s, { type: "vote", playerId: x!, ok: true }, VD_CARDS, seeded(12));
    expect(verdadeAllVoted(s, new Set())).toBe(false);
    s = reduceVerdade(s, { type: "vote", playerId: y!, ok: false }, VD_CARDS, seeded(12));
    expect(verdadeAllVoted(s, new Set())).toBe(true);
    s = reduceVerdade(s, { type: "close" }, VD_CARDS, seeded(12));
    // Empate conta a favor.
    expect(s.passed).toBe(true);
    expect(s.scores[me]).toBe(2);
    expect(viewVerdadeFor(s, x!).yes).toBe(1);
  });
  it("amarelou não pontua", () => {
    let s = createVerdade({ rounds: 1 }, players.slice(0, 3), seeded(9));
    const me = s.playerId;
    s = reduceVerdade(s, { type: "choose", kind: "verdade" }, VD_CARDS, seeded(10));
    s.order.filter((id) => id !== me).forEach((id) => (s = reduceVerdade(s, { type: "vote", playerId: id, ok: false }, VD_CARDS, seeded(12))));
    s = reduceVerdade(s, { type: "close" }, VD_CARDS, seeded(12));
    expect(s.passed).toBe(false);
    expect(s.scores[me]).toBe(0);
  });
});
