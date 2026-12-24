import { describe, expect, it } from "vitest";
import { ADVERSARIOS, type PoderId } from "@/content/timinho";
import { RuleError, seeded } from "./core";
import type { Carta } from "./timinho-baralho";
import { baterPenaltis, FASES, forcas, golsPor, simular, type LanceTipo, type Resultado } from "./timinho-partida";

const carta = (i: number, poder: PoderId | null = null, v = 60): Carta => ({
  id: `c${i}`,
  amigo: `p${i}`,
  epoca: "x",
  apelido: "",
  frase: "",
  poder,
  acessorios: [],
  nota: 5,
  controles: { chute: 5, marcacao: 5, folego: 5 },
  raridade: "titular",
  atributos: { chute: v, marcacao: v, folego: v },
});
const time = (poderes: (PoderId | null)[] = [], v = 60) => [0, 1, 2, 3, 4].map((i) => carta(i, poderes[i] ?? null, v));
const varias = (t: Carta[], n = 400, poderes = true) => Array.from({ length: n }, (_, seed) => simular(seed, t, { poderes }));
const jogosDe = (rs: Resultado[]) => rs.flatMap((r) => r.jogos);
const lancesDe = (rs: Resultado[], tipo: LanceTipo) => jogosDe(rs).flatMap((j) => j.lances.filter((l) => l.tipo === tipo));
const media = (rs: Resultado[]) => rs.reduce((t, r) => t + r.vitorias, 0) / rs.length;

describe("campanha", () => {
  it("mesma semente e mesmo time dão sempre o mesmo resultado", () => {
    const t = time(["juiz", "area", "caixa", "some", "fominha"]);
    expect(simular(123, t)).toEqual(simular(123, t));
    expect(new Set(varias(t, 30).map((r) => JSON.stringify(r))).size).toBeGreaterThan(25);
  });

  it("fases na ordem, grupo com 4 pontos e mata-mata até perder", () => {
    for (const r of [...varias(time()), ...varias(time([], 80))]) {
      expect(r.jogos.map((j) => j.fase)).toEqual(FASES.slice(0, r.jogos.length));
      expect(r.jogos.map((j) => j.adversario)).toEqual(ADVERSARIOS.slice(0, r.jogos.length).map((a) => a.id));
      const pontos = r.jogos.slice(0, 3).reduce((t, j) => t + (j.resultado === "vitoria" ? 3 : j.resultado === "empate" ? 1 : 0), 0);
      expect(r.caiu === "grupo").toBe(pontos < 4);
      if (r.caiu === "grupo") expect(r.jogos).toHaveLength(3);
      expect(r.campeao).toBe(r.caiu === null);
      if (r.campeao) expect(r.jogos).toHaveLength(7);
      else expect(r.jogos.at(-1)!.fase).toBe(r.caiu);
      expect(r.perfeita).toBe(r.vitorias === 7);
    }
  });

  it("o placar bate com os lances, e os minutos cabem no jogo", () => {
    for (const j of jogosDe(varias(time(["juiz", "area", "caixa", "some", "atrasado"])))) {
      expect(j.lances.filter((l) => l.tipo === "gol" || l.tipo === "penalti-gol")).toHaveLength(j.nos);
      expect(j.lances.filter((l) => l.tipo === "gol-sofrido")).toHaveLength(j.eles);
      expect(j.lances.every((l) => l.min >= 1 && l.min <= 90)).toBe(true);
      expect(j.lances.map((l) => l.min)).toEqual(j.lances.map((l) => l.min).sort((a, b) => a - b));
    }
  });

  it("empate: no grupo fica assim; no mata-mata vai para os pênaltis e não conta como vitória", () => {
    const rs = varias(time([], 78), 1500);
    const empates = jogosDe(rs).filter((j) => j.nos === j.eles);
    expect(empates.some((j) => j.fase === "grupo")).toBe(true);
    expect(empates.some((j) => j.fase !== "grupo")).toBe(true);
    for (const j of jogosDe(rs)) expect(j.penaltis !== null).toBe(j.nos === j.eles && j.fase !== "grupo");
    for (const j of empates) expect(j.resultado).toBe("empate");
    // Ser campeão com empate no caminho não é campanha perfeita.
    expect(rs.some((r) => r.campeao && !r.perfeita)).toBe(true);
  });

  it("recusa time incompleto ou com amigo repetido", () => {
    expect(() => simular(1, time().slice(1))).toThrow(RuleError);
    expect(() => simular(1, [carta(0), carta(0), carta(1), carta(2), carta(3)])).toThrow("Cada amigo entra uma vez só.");
  });
});

describe("pênaltis", () => {
  it("sempre tem vencedor, sem favorito, e para quando não dá mais para alcançar", () => {
    const rng = seeded(9);
    let nossos = 0;
    let subita = false;
    for (let i = 0; i < 4000; i++) {
      const p = baterPenaltis(rng, [4, 3, 2, 1, 0]);
      expect(p.nos).not.toBe(p.eles);
      if (p.nos > p.eles) nossos++;
      const de = (nosso: boolean) => p.cobrancas.filter((c) => c.nosso === nosso);
      expect(de(true).filter((c) => c.entrou)).toHaveLength(p.nos);
      expect(de(false).filter((c) => c.entrou)).toHaveLength(p.eles);
      if (p.cobrancas.length > 10) {
        subita = true;
        expect(de(true)).toHaveLength(de(false).length);
        expect(Math.abs(p.nos - p.eles)).toBe(1);
      }
      // Antes da última cobrança, ainda dava para os dois.
      const antes = p.cobrancas.slice(0, -1);
      if (p.cobrancas.length <= 10) {
        const gols = (nosso: boolean) => antes.filter((c) => c.nosso === nosso && c.entrou).length;
        const restam = (nosso: boolean) => 5 - antes.filter((c) => c.nosso === nosso).length;
        expect(gols(true)).toBeLessThanOrEqual(gols(false) + restam(false));
        expect(gols(false)).toBeLessThanOrEqual(gols(true) + restam(true));
      }
    }
    expect(subita).toBe(true);
    expect(nossos / 4000).toBeGreaterThan(0.46);
    expect(nossos / 4000).toBeLessThan(0.54);
  });
});

describe("a conta", () => {
  it("forças pelas fórmulas do jogo", () => {
    const z = { chute: 0, marcacao: 0, folego: 0 };
    const f = forcas([{ ...z, marcacao: 90 }, { ...z, marcacao: 70 }, { chute: 50, marcacao: 60, folego: 40 }, { chute: 30, marcacao: 20, folego: 80 }, { chute: 90, marcacao: 10, folego: 50 }]);
    expect(f.ataque).toBeCloseTo(0.5 * 82 + 0.25 * (46 + 50));
    expect(f.defesa).toBeCloseTo(0.35 * (72 + 56) + 0.15 * (52 + 44));
  });

  it("gols seguem a média, e mais força nunca tira gol com a mesma sorte", () => {
    const rng = seeded(1);
    const us = Array.from({ length: 20_000 }, rng);
    for (const m of [0.3, 1.8, 4]) expect(us.reduce((t, u) => t + golsPor(u, m), 0) / us.length).toBeCloseTo(m, 1);
    for (const u of us.slice(0, 500)) expect(golsPor(u, 1.2)).toBeGreaterThanOrEqual(golsPor(u, 1));
  });
});

describe("poderes", () => {
  const com = (p: PoderId, vaga: number) => varias(time([0, 1, 2, 3, 4].map((i) => (i === vaga ? p : null))));

  it("chega atrasado: não faz nada antes dos 15", () => {
    const rs = com("atrasado", 4);
    expect(lancesDe(rs, "chegou")).toHaveLength(jogosDe(rs).length);
    expect(jogosDe(rs).flatMap((j) => j.lances).some((l) => l.tipo === "gol" && l.quem === 4 && l.min <= 15)).toBe(false);
  });

  it("some no segundo tempo: rende menos, e só depois do intervalo", () => {
    const rs = com("some", 4);
    const normais = varias(time());
    const golsEm = (r: Resultado[], de: number, ate: number) => r.map((x) => x.jogos[0]!.lances.filter((l) => l.tipo === "gol" && l.min >= de && l.min <= ate).length).reduce((a, b) => a + b, 0);
    expect(golsEm(rs, 1, 45)).toBe(golsEm(normais, 1, 45));
    expect(golsEm(rs, 46, 90)).toBeLessThan(golsEm(normais, 46, 90));
  });

  it("aparece na final: os seis primeiros jogos não mudam", () => {
    const forte = [0, 1, 2, 3, 4].map((i) => carta(i, null, 85));
    const comFinal = forte.map((c, i) => (i === 4 ? { ...c, poder: "final" as const } : c));
    const pares = Array.from({ length: 400 }, (_, s) => [simular(s, forte), simular(s, comFinal)] as const);
    for (const [a, b] of pares) expect(b.jogos.slice(0, 6)).toEqual(a.jogos.slice(0, 6));
    expect(pares.some(([a, b]) => a.jogos[6] && b.jogos[6]!.nos > a.jogos[6].nos)).toBe(true);
  });

  it("cai na área: ou cava pênalti ou é expulso", () => {
    const rs = com("area", 4);
    for (const tipo of ["penalti-gol", "penalti-perdido", "expulso"] as const) expect(lancesDe(rs, tipo).length).toBeGreaterThan(0);
  });

  it("discute com o juiz: moral ou expulsão, e o expulso não joga mais nem bate pênalti", () => {
    const rs = Array.from({ length: 3000 }, (_, s) => simular(s, time([null, null, null, null, "juiz"], 78)));
    expect(lancesDe(rs, "moral").length).toBeGreaterThan(0);
    let conferidos = 0;
    for (const j of jogosDe(rs)) {
      const cartao = j.lances.find((l) => l.tipo === "expulso");
      if (!cartao) continue;
      const fimDoPedaco = Math.ceil(cartao.min / 15) * 15;
      expect(j.lances.some((l) => l.quem === 4 && l.min > fimDoPedaco)).toBe(false);
      if (j.penaltis) {
        conferidos++;
        expect(j.penaltis.cobrancas.some((c) => c.quem === 4)).toBe(false);
      }
    }
    expect(conferidos).toBeGreaterThan(0);
  });

  it("nunca faltou: nenhum imprevisto, e o Fominha não atrapalha", () => {
    expect(lancesDe(com("nunca", 2), "imprevisto").some((l) => l.quem === 2)).toBe(false);
    expect(lancesDe(varias(time()), "imprevisto").some((l) => l.quem === 2)).toBe(true);
    const f = (outro: PoderId | null) => media(varias(time([outro, outro, outro, outro, "fominha"]), 1500));
    expect(f("nunca")).toBeGreaterThan(f(null));
  });

  it("caixa de som ajuda o time; fominha rende no ataque e atrapalha no gol", () => {
    const base = media(varias(time(), 1500));
    const com1 = (p: PoderId, v: number) => media(varias(time([0, 1, 2, 3, 4].map((i) => (i === v ? p : null))), 1500));
    expect(com1("caixa", 0)).toBeGreaterThan(base);
    expect(com1("fominha", 4)).toBeGreaterThan(base);
    expect(com1("fominha", 0)).toBeLessThan(base);
  });

  it("sem poderes: nenhum lance de poder aparece", () => {
    const rs = varias(time(["juiz", "area", "caixa", "some", "atrasado"]), 200, false);
    for (const tipo of ["expulso", "moral", "imprevisto", "chegou", "sumiu", "penalti-gol", "penalti-perdido"] as const) expect(lancesDe(rs, tipo)).toHaveLength(0);
  });
});
