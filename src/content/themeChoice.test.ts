import { describe, expect, it } from "vitest";
import { activeThemes, toggleTheme } from "./themeChoice";

describe("escolha de temas", () => {
  it("sem mexer, acompanha todos os temas, inclusive os que chegam depois", () => {
    expect(activeThemes(["a", "b"], null)).toEqual(["a", "b"]);
    expect(activeThemes(["a", "b", "c"], null)).toEqual(["a", "b", "c"]);
  });

  it("depois de mexer, a escolha continua quando a lista muda", () => {
    const choice = toggleTheme(["a", "b"], null, "a");
    expect(choice).toEqual(["b"]);
    expect(activeThemes(["novo", "a", "b"], choice)).toEqual(["b"]);
  });

  it("tira só os temas que deixaram de existir", () => {
    expect(activeThemes(["a", "c"], ["a", "b"])).toEqual(["a"]);
  });

  it("volta a todos se não sobrar nenhum, e o próximo toque parte daí", () => {
    expect(activeThemes(["c", "d"], ["a", "b"])).toEqual(["c", "d"]);
    expect(toggleTheme(["c", "d"], ["a", "b"], "c")).toEqual(["d"]);
  });

  it("marca de volta um tema desmarcado", () => {
    expect(toggleTheme(["a", "b"], ["b"], "a")).toEqual(["b", "a"]);
  });

  it("não deixa desmarcar o último, e esse toque não vira escolha", () => {
    expect(toggleTheme(["a", "b"], ["a"], "a")).toEqual(["a"]);
    expect(toggleTheme(["a"], null, "a")).toBeNull();
  });
});
