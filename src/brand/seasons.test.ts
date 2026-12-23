import { describe, expect, it } from "vitest";
import { SEASON_AUTO, seasonFor } from "./seasonChoice";
import { CLASSIC_COLORS, pickSeason, SEASONS, seasonAt, seasonCss, seasonScript } from "./seasons";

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

  it("Carnaval, Festa Junina e Halloween ligam na data; os outros, só quando alguém escolhe", () => {
    const on = (m: number, d: number) => seasonAt(new Date(2028, m - 1, d), "")?.id ?? null;
    expect([on(1, 31), on(2, 1), on(2, 29), on(3, 1)]).toEqual([null, "carnaval", "carnaval", null]);
    expect([on(5, 31), on(6, 1), on(6, 30), on(7, 1)]).toEqual([null, "junina", "junina", null]);
    expect([on(10, 19), on(10, 20), on(10, 31), on(11, 1)]).toEqual([null, "halloween", "halloween", null]);
    const free = SEASONS.filter((s) => !s.from).map((s) => s.id);
    expect(free).toEqual(["neon", "praia", "jogo", "espaco"]);
    for (const id of free) expect(runScript(new Date(2026, 7, 10), `?tema=${id}`).season).toBe(id);
  });

  it("a escolha do seletor vale mais que a data, e o automático volta a seguir a data", () => {
    const xmas = new Date(2026, 11, 24);
    expect(seasonFor("praia", xmas)).toBe("praia");
    expect(seasonFor("nenhum", xmas)).toBeNull();
    expect(seasonFor(SEASON_AUTO, xmas)).toBe("natal");
  });

  it("as letras têm contraste nos botões, na mesa e no fundo de cada tema", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
      return (x + 0.05) / (y + 0.05);
    };
    for (const s of SEASONS) {
      const c = { ...CLASSIC_COLORS, "--color-noite-fg-2": "#a9c7ba", ...s.colors } as Record<string, string>;
      expect(ratio("#ffffff", c["--color-feltro"]!), `${s.id} botão`).toBeGreaterThan(4.5);
      expect(ratio(c["--color-noite-fg-2"]!, c["--color-noite-2"]!), `${s.id} mesa`).toBeGreaterThan(4.5);
      expect(ratio("#4b5e56", c["--color-giz"]!), `${s.id} fundo`).toBeGreaterThan(4.5);
    }
  });
});
