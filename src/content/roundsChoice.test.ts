import { describe, expect, it } from "vitest";
import { activeRounds } from "./roundsChoice";

describe("escolha de rodadas", () => {
  it("sem mexer, começa no padrão do jogo e passa para o do painel quando ele chega", () => {
    expect(activeRounds(4, undefined, null)).toBe(4);
    expect(activeRounds(4, 7, null)).toBe(7);
  });

  it("depois de mexer, o número da pessoa continua quando o painel responde", () => {
    expect(activeRounds(4, undefined, 5)).toBe(5);
    expect(activeRounds(4, 7, 5)).toBe(5);
  });

  it("escolher de propósito o padrão do jogo também conta como escolha", () => {
    expect(activeRounds(4, 7, 4)).toBe(4);
  });
});
