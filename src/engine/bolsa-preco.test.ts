import { describe, expect, it } from "vitest";
import { buyShares, chanceOf, costOf, moved, other, prizeOf, quote, sellValue } from "./bolsa-preco";
import { seeded } from "./core";

describe("a conta da Bolsa", () => {
  it("bate com a tabela, saindo de 50%", () => {
    expect(quote(0, "vai", 100)).toMatchObject({ prize: 174 });
    expect(quote(0, "vai", 100).chance).toBeCloseTo(64.2, 1);
    expect(quote(0, "nao", 200)).toMatchObject({ prize: 318 });
    expect(quote(0, "nao", 200).chance).toBeCloseTo(74.3, 1);
  });

  it("é a mesma fórmula do pedido: C = 100·b·ln(e^(v/b) + e^(n/b))", () => {
    const C = (v: number, n: number) => 300 * Math.log(Math.exp(v / 3) + Math.exp(n / 3));
    for (const [v, n, x] of [[0, 0, 2], [4, 1, 1.5], [1, 6, 3]] as const) expect(costOf((v - n) * 1000, "vai", x * 1000)).toBeCloseTo(C(v + x, n) - C(v, n), 8);
  });

  it("os dois lados somam 100% e não estouram em valores enormes", () => {
    for (const d of [0, 1234, -98765, 5e7, -5e7]) {
      expect(chanceOf(d) + chanceOf(d, "nao")).toBeCloseTo(100, 9);
      for (const side of ["vai", "nao"] as const) for (const m of [10, 1000, 1e6]) expect(Number.isFinite(buyShares(d, side, m))).toBe(true);
    }
  });

  it("comprar e vender em seguida nunca dá lucro, e fatiar a aposta não rende mais", () => {
    const rng = seeded(11);
    for (let i = 0; i < 20_000; i++) {
      const d = Math.round((rng() - 0.5) * 60_000);
      const side = rng() < 0.5 ? "vai" : "nao";
      const m = 10 + Math.floor(rng() * 3000);
      const x = buyShares(d, side, m);
      expect(costOf(d, side, x)).toBeLessThanOrEqual(m + 1e-6);
      expect(sellValue(moved(d, side, x), side, x)).toBeLessThanOrEqual(m);
      let at = d;
      let got = 0;
      for (let k = 0; k < 10; k++) {
        const y = buyShares(at, side, 50);
        at = moved(at, side, y);
        got += y;
      }
      expect(got).toBeLessThanOrEqual(buyShares(d, side, 500));
    }
  });

  it("apostar nos dois lados ao mesmo tempo também não dá lucro", () => {
    const rng = seeded(5);
    for (let i = 0; i < 5000; i++) {
      const d = Math.round((rng() - 0.5) * 20_000);
      const m = 10 + Math.floor(rng() * 500);
      const x = buyShares(d, "vai", m);
      const after = moved(d, "vai", x);
      expect(prizeOf(Math.min(x, buyShares(after, "nao", m)))).toBeLessThanOrEqual(2 * m);
      expect(other("vai")).toBe("nao");
    }
  });
});
