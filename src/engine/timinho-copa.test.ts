import { describe, expect, it } from "vitest";
import { TIMINHO_EXEMPLO } from "@/content/timinho-exemplo";
import { PIECE_KINDS, seeded, type Player } from "./core";
import { completo, novaCampanha, reduceCampanha, sorteioDe, VAGAS, type AcaoCampanha } from "./timinho";
import { cartasDoTime, createCopa, inventado, primeiraRodada, reduceCopa, viewCopaFor, type CopaAction, type CopaState, type CopaView } from "./timinho-copa";

const gente = (n: number): Player[] => TIMINHO_EXEMPLO.amigos.concat(Array.from({ length: 8 }, (_, i) => ({ id: `x${i}`, name: `Extra ${i}`, piece: PIECE_KINDS[i % 6]! }))).slice(0, n).map(({ id, name, piece }) => ({ id, name, piece }));
function copa(n: number, seed = 3) {
  const env = { now: 1_000, absent: new Set<string>() };
  let s: CopaState = createCopa(gente(n), TIMINHO_EXEMPLO, env, seeded(seed));
  return { env, get s() { return s; }, go: (a: CopaAction) => (s = reduceCopa(s, a, env)), ve: (id: string) => viewCopaFor(s, id) };
}
/** Monta como o celular monta: com a semente e o baralho que vieram na vista. */
function montar(v: CopaView): { jogadas: AcaoCampanha[]; time: string[] } {
  let c = novaCampanha(v.sorteio!.foto, v.sorteio!.semente, "raca");
  const jogadas: AcaoCampanha[] = [];
  const faz = (a: AcaoCampanha) => (jogadas.push(a), (c = reduceCampanha(c, a)));
  for (const vaga of VAGAS) {
    faz({ type: "dado" });
    if (vaga === "zaga" || vaga === "ataque") faz({ type: "trocar" });
    faz({ type: "escalar", carta: sorteioDe(c)!.opcoes.at(-1)!.id, vaga });
  }
  expect(completo(c)).toBe(true);
  return { jogadas, time: VAGAS.map((k) => c.time[k]!) };
}

describe("mata-mata", () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])("com %i pessoas, a chave fecha e ninguém da turma falta", (n) => {
    const r = primeiraRodada(gente(n).map((p) => p.id), seeded(n));
    const lados = r.flatMap((c) => [c.a, c.b]);
    expect(Math.log2(lados.length) % 1).toBe(0);
    expect(new Set(lados).size).toBe(lados.length);
    expect(lados.filter((l) => !inventado(l))).toHaveLength(n);
    expect(r.every((c) => !inventado(c.a))).toBe(true);
  });

  it.each([3, 5, 8, 12])("com %i pessoas, vai do começo ao campeão", (n) => {
    const j = copa(n, n);
    for (const p of j.s.players) j.go({ type: "time", playerId: p.id, jogadas: montar(j.ve(p.id)).jogadas });
    expect(j.s.phase).toBe("chave");
    let jogos = 0;
    for (let k = 0; k < 60 && j.s.phase !== "end"; k++) {
      if (j.s.phase === "jogo") {
        jogos++;
        const v = j.ve("");
        // O placar que ainda vai passar na tela não aparece na chave.
        expect(v.rodadas.flat().find((c) => c.agora)!.placar).toBeNull();
        expect(j.s.deadline! - j.env.now).toBeGreaterThan(9_000);
        expect(j.s.deadline! - j.env.now).toBeLessThan(75_000);
      }
      j.go({ type: "time-up" });
    }
    expect(j.s.phase).toBe("end");
    expect(jogos).toBeGreaterThan(0);
    const v = j.ve("");
    expect(v.rodadas).toHaveLength(v.total);
    const c = v.campeao!;
    if (c.lado.dono) expect(v.scores![c.lado.dono]).toBe(v.total);
    expect(Object.keys(v.scores!)).toHaveLength(n);
  });

  it("o servidor chega no mesmo time que o celular montou", () => {
    const j = copa(4);
    const eu = j.s.players[1]!.id;
    const meu = montar(j.ve(eu));
    j.go({ type: "time", playerId: eu, jogadas: meu.jogadas });
    expect(j.s.times[eu]).toEqual(meu.time);
  });

  it("carta que não saiu no sorteio não entra, e tempo esgotado completa o time", () => {
    const j = copa(4);
    const [a, b] = j.s.players.map((p) => p.id) as [string, string];
    const { jogadas } = montar(j.ve(a));
    const fora = j.s.fixas.find((f) => !sorteioDe(reduceCampanha(novaCampanha(j.ve(a).sorteio!.foto, j.ve(a).sorteio!.semente, "raca"), { type: "dado" }))!.opcoes.some((o) => o.id === f.id))!;
    j.go({ type: "time", playerId: a, jogadas: [{ type: "dado" }, { type: "escalar", carta: fora.id, vaga: "gol" }, ...jogadas.slice(2)] });
    expect(j.s.times[a]![0]).not.toBe(fora.id);
    j.go({ type: "time", playerId: b, jogadas: montar(j.ve(b)).jogadas.slice(0, 2), parcial: true });
    j.go({ type: "time-up" });
    expect(j.s.phase).toBe("chave");
    for (const p of j.s.players) expect(new Set(cartasDoTime(j.s, p.id).map((c) => c.amigo)).size).toBe(5);
  });

  it("quem saiu da sala não trava a montagem", () => {
    const j = copa(4);
    j.env.absent.add(j.s.players[3]!.id);
    for (const p of j.s.players.slice(0, 3)) j.go({ type: "time", playerId: p.id, jogadas: [] });
    expect(j.s.phase).toBe("chave");
  });

  it("o veto apaga o texto de tudo, e o resultado não muda", () => {
    const j = copa(6);
    j.go({ type: "time-up" });
    j.go({ type: "seguir" });
    const placar = j.s.rodadas[0]![0]!.jogo;
    const usada = TIMINHO_EXEMPLO.figurinhas.find((f) => Object.values(j.s.times).flat().includes(f.id))!;
    expect(() => j.go({ type: "vetar", playerId: "outro", id: usada.id })).toThrow();
    j.go({ type: "vetar", playerId: usada.amigo, id: usada.id });
    expect(JSON.stringify(j.s)).not.toContain(usada.frase);
    expect(JSON.stringify(j.ve(j.s.players[0]!.id))).not.toContain(usada.apelido);
    expect(j.s.rodadas[0]![0]!.jogo).toEqual(placar);
    for (let k = 0; k < 40 && j.s.phase !== "end"; k++) j.go({ type: "seguir" });
    expect(j.s.phase).toBe("end");
  });

  it("veto no meio da montagem não derruba quem já estava montando", () => {
    const j = copa(4);
    const eu = j.s.players[0]!.id;
    const { jogadas, time } = montar(j.ve(eu));
    const f = TIMINHO_EXEMPLO.figurinhas.find((x) => x.id === time[4])!;
    j.go({ type: "vetar", playerId: f.amigo, id: f.id });
    j.go({ type: "time", playerId: eu, jogadas });
    expect(j.s.times[eu]).toHaveLength(5);
    expect(new Set(cartasDoTime(j.s, eu).map((c) => c.amigo)).size).toBe(5);
  });

  it("precisa de baralho pronto", () => {
    expect(() => createCopa(gente(4), null, { now: 0, absent: new Set() }, seeded(1))).toThrow(/Convocação/);
  });
});
