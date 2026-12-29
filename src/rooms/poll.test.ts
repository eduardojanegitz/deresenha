import { describe, expect, it } from "vitest";
import { pollDelay } from "./poll";
import { ONLINE_WINDOW_MS } from "./room";

const MIN = 60_000;
const at = (o: Partial<Parameters<typeof pollDelay>[0]>) => pollDelay({ visible: true, hiddenFor: 0, idleFor: 0, failures: 0, ...o });

describe("ritmo das consultas da sala", () => {
  it("em jogo é rápido, e sala parada vai espaçando até parar", () => {
    expect([0, 3 * MIN, 15 * MIN, 61 * MIN].map((idleFor) => at({ idleFor }))).toEqual([700, 1500, 4000, null]);
  });
  it("aba escondida consulta pouco e para quando a sala também parou", () => {
    expect(at({ visible: false, hiddenFor: MIN })).toBe(5000);
    expect(at({ visible: false, hiddenFor: 10 * MIN, idleFor: MIN })).toBe(15_000);
    expect(at({ visible: false, hiddenFor: 30 * MIN, idleFor: 30 * MIN })).toBeNull();
  });
  it("quem ainda consulta continua aparecendo como presente", () => {
    for (const visible of [true, false]) for (let m = 0; m < 60; m += 1) expect(at({ visible, hiddenFor: m * MIN, idleFor: m * MIN }) ?? 0).toBeLessThan(ONLINE_WINDOW_MS);
  });
  it("o telão nunca para, e com o servidor fora ninguém insiste demais", () => {
    expect(at({ tv: true, idleFor: 300 * MIN })).toBe(MIN);
    expect(at({ failures: 1 })).toBe(2000);
    expect(at({ failures: 20, idleFor: 300 * MIN })).toBe(30_000);
  });
});
