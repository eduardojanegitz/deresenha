import { describe, expect, it } from "vitest";
import { Fisica } from "./fisica";

const roda = (m: Fisica, s: number) => {
  for (let t = 0; t < s; t += 1 / 60) m.passo(1 / 60);
};
describe("Timinho: física dos botões", () => {
  it("o peteleco para no alvo", () => {
    const m = new Fisica([[0.2, 0.5]]);
    m.peteleco(0, 200, 100);
    roda(m, 2);
    expect(m.discos[0]!.x).toBeCloseTo(200, 0);
    expect(m.discos[0]!.y).toBeCloseTo(100, 0);
  });
  it("quem está no caminho leva a trombada, e ninguém termina em cima de ninguém", () => {
    const m = new Fisica([[0.2, 0.5], [0.5, 0.5]]);
    let bateu = 0;
    m.aoBater = () => bateu++;
    m.peteleco(0, 200, 206);
    const antes = m.discos[1]!.x;
    roda(m, 2);
    expect(bateu).toBeGreaterThan(0);
    expect(m.discos[1]!.x).toBeGreaterThan(antes + 10);
    expect(m.discos[1]!.x - m.discos[0]!.x).toBeGreaterThan(45);
  });
  it("empilhado não empurra ninguém e volta para casa no fim", () => {
    const m = new Fisica([[0.3, 0.5], [0.7, 0.5]]);
    m.pula(1, m.discos[0]!.x, m.discos[0]!.y, 30, 0.3);
    roda(m, 0.5);
    expect(m.discos[1]!.z).toBeCloseTo(30);
    m.arruma();
    roda(m, 2);
    expect(m.discos[1]).toMatchObject({ z: 0, preso: false });
    expect(m.discos[1]!.x).toBeCloseTo(m.discos[1]!.casa.x, 0);
  });
  it("a agenda roda na ordem, mesmo marcada de dentro dela", () => {
    const m = new Fisica([]);
    const l: number[] = [];
    m.em(0.2, () => l.push(2));
    m.em(0.1, () => (l.push(1), m.em(0.05, () => l.push(1.5))));
    roda(m, 0.4);
    expect(l).toEqual([1, 1.5, 2]);
  });
});
