import { describe, expect, it } from "vitest";
import { ADVERSARIOS, PODER_IDS } from "@/content/timinho";
import { TIMINHO_EXEMPLO } from "@/content/timinho-exemplo";
import { MANCHETES, NARRACAO } from "@/content/timinho-narracao";
import { pick, seeded } from "./core";
import { completo, fotografar, novaCampanha, reduceCampanha, sorteioDe, timeDe, VAGAS, verCarta, type CartaVista } from "./timinho";
import { DURACAO, ehGol, jornalDe, narrar } from "./timinho-narracao";
import { simular } from "./timinho-partida";

const FOTO = fotografar(TIMINHO_EXEMPLO);
function campanha(seed: number) {
  const rng = seeded(seed);
  let c = novaCampanha(FOTO, seed, "raca");
  while (!completo(c)) {
    c = reduceCampanha(c, { type: "dado" });
    c = reduceCampanha(c, { type: "escalar", carta: pick(rng, sorteioDe(c)!.opcoes).id, vaga: VAGAS.find((v) => !c.time[v])! });
  }
  const cartas = timeDe(c);
  const time = cartas.map((x) => verCarta(c, x, true));
  const r = simular(seed, cartas);
  return { seed, time, r, roteiros: narrar(seed, time, r) };
}
const MUITAS = Array.from({ length: 400 }, (_, i) => campanha(i + 1));
const textos = (x: { roteiros: ReturnType<typeof narrar> }) => x.roteiros.flatMap((r) => [...r.cenas.map((c) => c.texto), ...r.cobrancas.map((c) => c.texto), r.veredito]).filter((t): t is string => !!t);

describe("Timinho: frases", () => {
  const todas = Object.values(NARRACAO).flat() as string[];
  it("mais de 120, sem repetir, e só com espaços que existem", () => {
    expect(todas.length).toBeGreaterThanOrEqual(120);
    expect(new Set(todas).size).toBe(todas.length);
    for (const t of todas) for (const [, k] of t.matchAll(/\{(\w+)\}/g)) expect(["nome", "quem", "epoca", "frase", "adv", "cap", "placar"], t).toContain(k);
    for (const t of Object.values(MANCHETES).flat()) for (const [, k] of t.matchAll(/\{(\w+)\}/g)) expect(["timinho", "culpado", "craque", "adv", "fase"], t).toContain(k);
  });
  it("não dizem se o amigo é ele ou ela", () => {
    // "o Léo", "a Bia" e particípios colados no nome denunciam.
    for (const t of todas) expect(t).not.toMatch(/(^|[\s“(])(o|a|do|da|no|na|ao|à|pelo|pela|um|uma) \{(nome|quem)\}/i);
    for (const t of todas) expect(t).not.toMatch(/\{(nome|quem)\} (está|ficou|saiu|foi) (sozinh|cansad|perdid|convocad|substituíd|expuls)/i);
  });
});

describe("Timinho: roteiro", () => {
  it("nenhuma frase repete na mesma campanha, nem sobra espaço vazio", () => {
    for (const c of MUITAS) {
      const t = textos(c);
      expect(new Set(t).size, `semente ${c.seed}`).toBe(t.length);
      for (const x of t) expect(x).not.toMatch(/\{\w+\}|undefined/);
    }
  });
  it("cada jogo dura de 12 a 18 segundos, e a final de 22 a 28", () => {
    for (const c of MUITAS)
      c.roteiros.forEach((r, g) => {
        const { min, max } = DURACAO[c.r.jogos[g]!.fase === "final" ? "final" : "jogo"];
        const soma = r.cenas.reduce((t, x) => t + x.dur, 0);
        expect(soma).toBeGreaterThan(min - 0.1);
        expect(soma).toBeLessThan(max + 0.1);
      });
  });
  it("mostra todos os gols, na ordem, e termina no placar do jogo", () => {
    for (const c of MUITAS)
      c.roteiros.forEach((r, g) => {
        const j = c.r.jogos[g]!;
        expect(r.cenas.filter((x) => ehGol(x.tipo))).toHaveLength(j.nos + j.eles);
        expect(r.cenas.at(-1)).toMatchObject({ tipo: "apito", nos: j.nos, eles: j.eles });
        const minutos = r.cenas.map((x) => x.min);
        expect(minutos).toEqual([...minutos].sort((a, b) => a - b));
        let antes = { nos: 0, eles: 0 };
        for (const x of r.cenas) {
          expect(x.nos + x.eles - antes.nos - antes.eles).toBe(ehGol(x.tipo) ? 1 : 0);
          antes = x;
        }
        if (j.penaltis) expect(r.cobrancas.at(-1)).toMatchObject({ nos: j.penaltis.nos, eles: j.penaltis.eles });
      });
  });
  it("a mesma semente dá o mesmo roteiro", () => {
    const a = campanha(77);
    expect(narrar(77, a.time, a.r)).toEqual(a.roteiros);
  });
  it("figurinha apagada no meio: os lances ficam e o texto some", () => {
    const a = MUITAS.find((c) => textos(c).filter((t) => t.includes(c.time[4]!.nome)).length > 3)!;
    const time = a.time.map((x, i): CartaVista => (i === 4 ? { ...x, vetada: true, nome: "", apelido: "", frase: "", piece: null, cor: null } : x));
    const novo = narrar(a.seed, time, a.r);
    expect(novo.map((r) => r.cenas.map((c) => [c.tipo, c.min, c.quem]))).toEqual(a.roteiros.map((r) => r.cenas.map((c) => [c.tipo, c.min, c.quem])));
    const jornal = jornalDe(a.seed, time, a.r, novo);
    for (const t of [...textos({ roteiros: novo }), jornal.manchete, jornal.pior]) {
      expect(t).not.toContain(a.time[4]!.nome);
      expect(t).not.toContain(a.time[4]!.frase);
    }
  });
  it("chaves escritas pela turma saem como texto", () => {
    const a = MUITAS[0]!;
    const time = a.time.map((x): CartaVista => ({ ...x, frase: "escreveu {nome} e <b>oi</b>" }));
    const t = narrar(a.seed, time, a.r).flatMap((r) => r.cenas.map((c) => c.texto ?? ""));
    for (const x of t.filter((y) => y.includes("escreveu"))) expect(x).toContain("{nome} e <b>oi</b>");
  });
});

describe("Timinho: jornal", () => {
  it("sempre tem manchete, culpado e pior jogada", () => {
    for (const c of MUITAS) {
      const j = jornalDe(c.seed, c.time, c.r, c.roteiros);
      expect(j.manchete).not.toMatch(/[{}]|undefined| {2}/);
      expect(j.manchete.length).toBeLessThan(110);
      expect(j.pior.length).toBeGreaterThan(10);
      expect(c.time[j.culpado]).toBeTruthy();
      expect(c.time[j.craque]).toBeTruthy();
    }
  });
  it("pênalti perdido na decisão conta como a pior jogada", () => {
    const caiu = MUITAS.filter((c) => c.r.jogos.at(-1)!.penaltis?.cobrancas.some((x) => x.nosso && !x.entrou));
    expect(caiu.length).toBeGreaterThan(0);
    for (const c of caiu) expect(jornalDe(c.seed, c.time, c.r, c.roteiros).pior).not.toContain("Nenhuma");
  });
  it("conhece todos os adversários e poderes", () => {
    expect(ADVERSARIOS).toHaveLength(7);
    expect(PODER_IDS.every((p) => MUITAS.some((c) => c.time.some((x) => x.poder === p)))).toBe(true);
  });
});
