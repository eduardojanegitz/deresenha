import { describe, expect, it } from "vitest";
import type { Move, PalpiteView } from "@/engine/bolsa";
import { mostMoved } from "@/games/bolsa/util";
import { newMesadas } from "./visita";

const DAY = 24 * 60 * 60_000;
const NOW = 100 * DAY;
const move = (at: number, kind: Move["kind"] = "mesada", v = 200): Move => ({ n: at, at, conta: "a", v, kind });

describe("mesada que chegou desde a última visita", () => {
  it("soma as que a pessoa não viu e ignora o resto do extrato", () => {
    const extrato = [move(80 * DAY), move(87 * DAY), move(90 * DAY, "premio", 500), move(94 * DAY)];
    expect(newMesadas(extrato, 0, 80 * DAY, NOW)).toEqual({ count: 2, total: 400, last: 94 * DAY });
    expect(newMesadas(extrato, 0, 94 * DAY, NOW)).toBeNull();
  });

  it("a que veio junto com a entrada na turma não é novidade", () => {
    expect(newMesadas([move(90 * DAY, "mesada", 600)], 90 * DAY, null, NOW)).toBeNull();
  });

  it("em aparelho novo mostra só a desta semana", () => {
    expect(newMesadas([move(80 * DAY), move(87 * DAY), move(94 * DAY)], 0, null, NOW)).toMatchObject({ count: 1, last: 94 * DAY });
  });
});

describe("qual gangorra cai para quem esteve fora", () => {
  const p = (id: number, nets: Record<string, number>, pot: number) => ({ id, nets, trades: [{ amount: pot }], closedAt: id }) as unknown as PalpiteView;

  it("a que mais mexeu com a pessoa, ganhando ou perdendo", () => {
    expect(mostMoved([p(1, { a: 40 }, 900), p(2, { a: -120 }, 200), p(3, { b: 800 }, 2000)], "a")?.id).toBe(2);
  });

  it("sem aposta nenhuma, a que tinha mais resenhas em jogo", () => {
    expect(mostMoved([p(1, { b: 40 }, 300), p(2, { b: 10 }, 700)], "a")?.id).toBe(2);
    expect(mostMoved([], "a")).toBeNull();
  });
});
