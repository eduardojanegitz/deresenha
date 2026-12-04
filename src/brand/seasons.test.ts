import { describe, expect, it } from "vitest";
import { pickSeason, SEASONS, seasonAt, seasonCss, seasonScript } from "./seasons";

describe("temas sazonais", () => {
  it("liga o Natal de 1º de dezembro até o Dia de Reis, virando o ano", () => {
    expect(seasonAt(new Date(2026, 11, 1), "")?.id).toBe("natal");
    expect(seasonAt(new Date(2026, 11, 25), "")?.id).toBe("natal");
    expect(seasonAt(new Date(2027, 0, 6), "")?.id).toBe("natal");
    expect(seasonAt(new Date(2027, 0, 7), "")).toBeNull();
    expect(seasonAt(new Date(2026, 10, 30), "")).toBeNull();
    expect(seasonAt(new Date(2026, 6, 15), "")).toBeNull();
  });

  it("dá para forçar um tema ou desligar", () => {
    expect(pickSeason(SEASONS, 7, 15, "natal")).toBe("natal");
    expect(pickSeason(SEASONS, 12, 25, "nenhum")).toBeNull();
    // Tema que não existe é ignorado e vale a data.
    expect(pickSeason(SEASONS, 12, 25, "marte")).toBe("natal");
  });

  /** Roda o script inline num "navegador" de mentira e devolve o tema que ele escolheu. */
  const runScript = (date: Date, search = "", stored: string | null = null) => {
    const attrs: Record<string, string> = {};
    let saved = stored;
    const storage = { getItem: () => saved, setItem: (_: string, v: string) => (saved = v), removeItem: () => (saved = null) };
    const doc = { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) }, addEventListener: () => {}, querySelectorAll: () => [] };
    const FakeDate = class extends Date {
      constructor() {
        super(date.getTime());
      }
    };
    new Function("location", "localStorage", "document", "Date", seasonScript())({ search }, storage, doc, FakeDate);
    return { season: attrs["data-season"] ?? null, saved };
  };

  it("o script inline escolhe igual a pickSeason", () => {
    for (let m = 0; m < 12; m++)
      for (const d of [1, 6, 7, 15, 25, 30]) {
        const date = new Date(2026, m, d);
        expect(runScript(date).season).toBe(pickSeason(SEASONS, m + 1, d, null));
      }
  });

  it("?tema= na URL fica guardado no aparelho", () => {
    expect(runScript(new Date(2026, 6, 1), "?tema=natal")).toEqual({ season: "natal", saved: "natal" });
    expect(runScript(new Date(2026, 11, 24), "?tema=nenhum")).toEqual({ season: null, saved: "nenhum" });
    expect(runScript(new Date(2026, 11, 24), "", "nenhum").season).toBeNull();
    expect(runScript(new Date(2026, 11, 24), "?tema=auto", "nenhum")).toEqual({ season: "natal", saved: null });
  });

  it("gera o CSS de cada tema", () => {
    const css = seasonCss();
    for (const s of SEASONS) expect(css).toContain(`html[data-season="${s.id}"]`);
    expect(new Set(SEASONS.map((s) => s.id)).size).toBe(SEASONS.length);
  });
});
