import { describe, expect, it } from "vitest";
import { GAMES } from "@/games/registry";
import { ROOM_GAMES } from "@/rooms/room";
import { ALL, categoryOf, filterGames, readFilters, writeFilters } from "./filters";

const ids = (f: Partial<typeof ALL>) => filterGames({ ...ALL, ...f }).map((g) => g.id);

describe("página Jogos", () => {
  it("todo jogo pronto tem assunto, senão some da página", () => {
    for (const g of GAMES.filter((x) => x.status === "ready")) expect(categoryOf(g.id), g.id).toBeDefined();
  });
  it("a ficha de cada jogo diz a verdade sobre o Modo Sala", () => {
    for (const g of GAMES) expect(g.available.includes("room"), g.id).toBe((ROOM_GAMES as string[]).includes(g.id));
  });
  it("filtra por pessoas e por um celular só", () => {
    expect(ids({ people: 1 })).toEqual(expect.arrayContaining(["ranking", "guitarra"]));
    expect(ids({ people: 1 })).not.toContain("quiz");
    expect(ids({ people: 3 })).not.toContain("infiltrado");
    expect(ids({ people: 4 })).toContain("infiltrado");
    expect(ids({ onePhone: true })).not.toContain("musica");
    expect(ids({ onePhone: true })).toContain("mimica");
  });
  it("a busca acha o jogo mesmo com outro assunto marcado", () => {
    expect(ids({ query: "mimica", category: "bola" })).toEqual(["mimica"]);
  });
  it("os filtros vão e voltam pelo endereço, e valor estranho é ignorado", () => {
    const f = { query: "pé & bola", people: 3, onePhone: true, category: "bola" as const };
    expect(readFilters(writeFilters(f))).toEqual(f);
    expect(writeFilters(ALL)).toBe("");
    expect(readFilters("?gente=99&assunto=nada")).toEqual(ALL);
  });
});
