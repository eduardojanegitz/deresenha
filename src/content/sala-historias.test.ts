import { describe, expect, it } from "vitest";
import { EXTRA_DEFAULT_THEMES, EXTRA_THEMES } from "@/rooms/extra";
import { themesForMood } from "@/rooms/auto";
import { COMPLETE_PROMPTS, EU_NUNCA_PROMPTS, PROVAVEL_PROMPTS } from "./sala";
import { CONCORDO_PROMPTS } from "./sala-festa";
import { HISTORIA_THEMES } from "./sala-historias";
import { QUEM_DISSE_PROMPTS } from "./sala-mais";
import { themeLabel } from "./library";

const GAMES = { provavel: PROVAVEL_PROMPTS, "eu-nunca": EU_NUNCA_PROMPTS, complete: COMPLETE_PROMPTS, concordo: CONCORDO_PROMPTS, "quem-disse": QUEM_DISSE_PROMPTS };

describe("temas de historinha", () => {
  it.each(Object.entries(GAMES))("%s: sem repetir id nem frase", (_, list) => {
    expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    const texts = list.map((x) => x.text.toLowerCase());
    expect(texts.filter((t, i) => texts.indexOf(t) !== i)).toEqual([]);
  });

  it("cada tema tem nome, já vem marcado, tem conteúdo e serve para a noite em família", () => {
    for (const t of HISTORIA_THEMES) {
      expect(themeLabel(t.id)).toBe(t.label);
      for (const [game, list] of Object.entries(GAMES)) {
        const g = game as keyof typeof GAMES;
        expect(list.filter((x) => x.theme === t.id).length, `${g} ${t.id}`).toBeGreaterThanOrEqual(6);
        expect(EXTRA_DEFAULT_THEMES[g]).toContain(t.id);
        expect(themesForMood("familia", EXTRA_THEMES[g], EXTRA_THEMES[g])).toContain(t.id);
      }
    }
  });

  it("no Complete a frase, cada frase tem uma lacuna só para os temas novos", () => {
    const ids = new Set(HISTORIA_THEMES.map((t) => t.id));
    for (const x of COMPLETE_PROMPTS.filter((c) => ids.has(c.theme))) expect(x.text.split("___").length, x.text).toBe(2);
  });
});
