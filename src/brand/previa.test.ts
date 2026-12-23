import { readFileSync } from "node:fs";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { GAMES } from "@/games/registry";
import { Piece, PIECES } from "./Piece";
import { PREVIA_CORES, previaDaSala, previaDoJogo, semVar, svgTexto } from "./previa";
import type { PieceKind } from "@/engine/core";

describe("prévia do link", () => {
  it("usa as mesmas cores do globals.css", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    for (const [nome, valor] of Object.entries(PREVIA_CORES)) expect(css, nome).toContain(`--color-${nome}: ${valor};`);
  });

  it("toda peça e todo jogo saem sem variável de CSS", () => {
    for (const kind of Object.keys(PIECES) as PieceKind[]) expect(svgTexto(createElement(Piece, { kind, mood: "happy", hat: null }))).not.toContain("var(");
    for (const g of GAMES) expect(semVar(g.tint)).toMatch(/^#/);
  });

  it("gera imagens PNG leves o bastante para o WhatsApp", async () => {
    const longo = [...GAMES].sort((a, b) => b.name.length - a.name.length)[0]!;
    for (const r of [await previaDaSala("R7KM"), await previaDoJogo(longo)]) {
      const png = Buffer.from(await r.arrayBuffer());
      expect(png.subarray(1, 4).toString()).toBe("PNG");
      expect(png.length).toBeLessThan(300_000);
    }
  }, 30_000);
});
