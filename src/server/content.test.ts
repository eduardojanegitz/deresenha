import { beforeEach, describe, expect, it, vi } from "vitest";

const sql = vi.fn();
vi.mock("./db", () => ({ db: () => sql }));
vi.mock("next/cache", () => ({ unstable_cache: (f: unknown) => f, revalidateTag: () => {} }));

import { contentFor, invalidateContent } from "./content";

const row = { id: "q1", game: "quiz", theme: "geral", difficulty: "facil", min_age: null, status: "published", lang: "pt-BR", data: { question: "?", options: ["a", "b"], answer: 0 } };

describe("conteúdo do banco", () => {
  beforeEach(() => {
    invalidateContent();
    sql.mockReset();
    sql.mockImplementation(async (q: TemplateStringsArray) => (q[0]!.includes("from themes") ? [{ id: "geral", label: "Geral" }] : q[0]!.includes("game_settings") ? [] : [row]));
  });

  it("vários jogos ao mesmo tempo fazem uma busca só (três consultas)", async () => {
    const all = await Promise.all([contentFor("quiz"), contentFor("nota"), contentFor("limite"), contentFor("mentira")]);
    expect(sql).toHaveBeenCalledTimes(3);
    expect(all[0]!.challenges).toHaveLength(1);
  });

  it("salvar no painel no meio de uma busca não deixa o resultado velho no cache", async () => {
    const old = contentFor("quiz");
    invalidateContent();
    await old;
    await contentFor("quiz");
    expect(sql).toHaveBeenCalledTimes(6);
  });

  it("banco fora do ar: usa o conteúdo embutido e tenta de novo na próxima", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    sql.mockRejectedValue(new Error("fora"));
    expect((await contentFor("quiz")).source).toBe("fallback");
    sql.mockClear();
    await contentFor("quiz");
    expect(sql).toHaveBeenCalled();
  });
});
