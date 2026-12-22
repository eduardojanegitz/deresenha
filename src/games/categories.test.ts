import { describe, expect, it } from "vitest";
import { ROOM_GAMES } from "@/rooms/room";
import { CATEGORIES, CATEGORY_OF, matchesSearch } from "./categories";
import { getGame } from "./registry";

describe("lista de jogos da sala", () => {
  it("todo jogo de sala tem assunto e ficha, senão some da lista", () => {
    const ids = CATEGORIES.map((c) => c.id);
    for (const g of ROOM_GAMES) {
      expect(ids, g).toContain(CATEGORY_OF[g]);
      expect(getGame(g), g).toBeDefined();
    }
  });
  it("nenhum assunto fica vazio", () => {
    for (const c of CATEGORIES) expect(ROOM_GAMES.some((g) => CATEGORY_OF[g] === c.id), c.id).toBe(true);
  });
  it("a busca ignora acento, maiúscula e ordem das palavras", () => {
    expect(matchesSearch("relampago QUIZ", "Quiz Relâmpago")).toBe(true);
    expect(matchesSearch("  ", "Truco")).toBe(true);
    expect(matchesSearch("bingo", "Truco", "Corre ou aceita?")).toBe(false);
  });
});
