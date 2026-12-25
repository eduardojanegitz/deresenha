import { describe, expect, it } from "vitest";
import { TIMINHO_EXEMPLO } from "@/content/timinho-exemplo";
import { RuleError, seeded } from "./core";
import { cartasDe, divisao, falta, PONTOS, repartir, vetar, type Figurinha } from "./timinho-baralho";
import { AVISO_COMPLETOU, completo, fotografar, novaCampanha, reduceCampanha, sorteioDe, timeDe, VAGAS, verCampanha, vetarNaCampanha, verCarta, type Campanha, type Modo } from "./timinho";
import { simular } from "./timinho-partida";

const fails = (f: () => unknown, code: string) => {
  try {
    f();
  } catch (e) {
    expect(e).toBeInstanceOf(RuleError);
    expect((e as RuleError).code).toBe(code);
    return;
  }
  throw new Error(`deveria falhar com ${code}`);
};

const foto = fotografar(TIMINHO_EXEMPLO);
const nova = (seed = 7, modo: Modo = "raca") => novaCampanha(foto, seed, modo);
const dado = (c: Campanha) => reduceCampanha(c, { type: "dado" });
/** Escala a opção `i` na primeira vaga livre. */
const escala = (c: Campanha, i = 0) => reduceCampanha(c, { type: "escalar", carta: sorteioDe(c)!.opcoes[i]!.id, vaga: VAGAS.find((v) => !c.time[v])! });
const termina = (c: Campanha, i = 0) => {
  while (!completo(c)) c = escala(c.rolou ? c : dado(c), Math.min(i, sorteioDe(c.rolou ? c : dado(c))!.opcoes.length - 1));
  return c;
};
const ids = (c: Campanha) => sorteioDe(c)!.opcoes.map((o) => o.id);

const fig = (id: string, amigo: string, epoca = "x", nota = 5): Figurinha => ({ id, amigo, epoca, apelido: id, frase: "f", poder: null, acessorios: [], nota, controles: { chute: 5, marcacao: 5, folego: 5 } });

describe("baralho", () => {
  it("só libera o jogo com 15 figurinhas de 5 amigos, e diz o que falta", () => {
    const de = (n: number, amigos: number) => Array.from({ length: n }, (_, i) => fig(`f${i}`, `p${i % amigos}`));
    expect(falta(de(14, 5))).toEqual({ figurinhas: 1, amigos: 0, paraIdeal: 10, pronto: false });
    expect(falta(de(20, 4))).toMatchObject({ figurinhas: 0, amigos: 1, pronto: false });
    expect(falta(de(15, 5)).pronto).toBe(true);
    const monta = (n: number, a: number) => novaCampanha({ amigos: [], epocas: [{ id: "x", label: "X" }], cartas: cartasDe(de(n, a)) }, 1, "raca");
    fails(() => monta(14, 5), "deck");
    fails(() => monta(20, 4), "deck");
    expect(monta(15, 5).trocas).toBe(2);
  });

  it("a raridade vem da posição, mesmo com nota máxima para todo mundo", () => {
    expect(divisao(24)).toEqual({ lenda: 2, craque: 5, titular: 10, bagre: 7 });
    expect(divisao(15)).toEqual({ lenda: 1, craque: 3, titular: 6, bagre: 5 });
    for (let n = 1; n < 60; n++) {
      const d = divisao(n);
      expect(d.lenda).toBeGreaterThanOrEqual(1);
      expect(d.lenda + d.craque + d.titular + d.bagre).toBe(n);
      expect(Math.min(...Object.values(d))).toBeGreaterThanOrEqual(0);
    }
    const iguais = Array.from({ length: 24 }, (_, i) => fig(`f${i}`, `p${i % 8}`, "x", 10));
    const cartas = cartasDe(iguais);
    expect(cartas.filter((c) => c.raridade === "lenda")).toHaveLength(2);
    // A ordem em que a lista chega não muda nada.
    expect(cartasDe([...iguais].reverse())).toEqual(cartas);
  });

  it("figurinha nova refaz as raridades", () => {
    const antes = cartasDe(TIMINHO_EXEMPLO.figurinhas);
    const lenda = antes.find((c) => c.raridade === "lenda")!;
    const melhores = [fig("n1", "leo", "hoje", 10), fig("n2", "leo", "hoje", 10)];
    expect(cartasDe([...TIMINHO_EXEMPLO.figurinhas, ...melhores]).find((c) => c.id === lenda.id)!.raridade).toBe("craque");
  });

  it("reparte sempre o total exato, com cada atributo entre 10 e 95", () => {
    const rng = seeded(3);
    const extremos = [0, 0.1, 5, 10];
    const casos = [
      ...extremos.flatMap((chute) => extremos.flatMap((marcacao) => extremos.map((folego) => ({ chute, marcacao, folego })))),
      ...Array.from({ length: 300 }, () => ({ chute: rng() * 10, marcacao: rng() * 10, folego: rng() * 10 })),
    ];
    for (const total of Object.values(PONTOS)) {
      for (const c of casos) {
        const a = Object.values(repartir(total, c));
        expect(a.reduce((t, v) => t + v, 0)).toBe(total);
        expect(Math.min(...a)).toBeGreaterThanOrEqual(10);
        expect(Math.max(...a)).toBeLessThanOrEqual(95);
        expect(a.every(Number.isInteger)).toBe(true);
      }
    }
    expect(repartir(230, { chute: 10, marcacao: 0, folego: 0 })).toEqual({ chute: 95, marcacao: 68, folego: 67 });
    expect(repartir(165, { chute: 5, marcacao: 5, folego: 5 })).toEqual({ chute: 55, marcacao: 55, folego: 55 });
  });

  it("só quem aparece na figurinha apaga, e o texto some do baralho", () => {
    const alvo = TIMINHO_EXEMPLO.figurinhas[0]!;
    fails(() => vetar(TIMINHO_EXEMPLO, alvo.id, "bia"), "veto");
    const b = vetar(TIMINHO_EXEMPLO, alvo.id, alvo.amigo);
    expect(JSON.stringify(b)).not.toContain(alvo.frase);
    fails(() => vetar(b, alvo.id, alvo.amigo), "gone");
  });
});

describe("montagem", () => {
  it("cinco vagas, três opções por vez e nenhum amigo repetido", () => {
    for (let seed = 0; seed < 200; seed++) {
      let c = nova(seed);
      while (!completo(c)) {
        c = dado(c);
        const s = sorteioDe(c)!;
        const usados = VAGAS.flatMap((v) => (c.time[v] ? [c.cartas.find((x) => x.id === c.time[v])!.amigo] : []));
        expect(s.opcoes).toHaveLength(3);
        expect(s.opcoes.some((o) => usados.includes(o.amigo))).toBe(false);
        expect(s.completou).toBe(s.opcoes.some((o) => o.epoca !== s.epoca.id));
        c = escala(c, seed % 3);
      }
      expect(new Set(timeDe(c).map((x) => x.amigo)).size).toBe(5);
    }
  });

  it("recusa jogada fora de hora, vaga ocupada e carta de fora do sorteio", () => {
    let c = nova();
    expect(sorteioDe(c)).toBeNull();
    fails(() => reduceCampanha(c, { type: "trocar" }), "order");
    fails(() => reduceCampanha(c, { type: "escalar", carta: foto.cartas[0]!.id, vaga: "gol" }), "order");
    fails(() => timeDe(c), "team");
    c = dado(c);
    fails(() => dado(c), "rolled");
    const outra = foto.cartas.find((x) => !ids(c).includes(x.id))!;
    fails(() => reduceCampanha(c, { type: "escalar", carta: outra.id, vaga: "gol" }), "card");
    c = dado(reduceCampanha(c, { type: "escalar", carta: ids(c)[0]!, vaga: "gol" }));
    fails(() => reduceCampanha(c, { type: "escalar", carta: ids(c)[0]!, vaga: "gol" }), "slot");
    fails(() => dado(termina(c)), "full");
  });

  it("duas trocas por time, sempre com outra época", () => {
    let c = dado(nova());
    const vistas = [sorteioDe(c)!.epoca.id];
    for (let i = 0; i < 2; i++) {
      c = reduceCampanha(c, { type: "trocar" });
      vistas.push(sorteioDe(c)!.epoca.id);
    }
    expect(new Set(vistas).size).toBe(3);
    fails(() => reduceCampanha(c, { type: "trocar" }), "swaps");
    fails(() => reduceCampanha(dado(escala(c)), { type: "trocar" }), "swaps");
  });

  it("época vazia: completa com as outras e avisa", () => {
    const f = { ...foto, epocas: [{ id: "vazia", label: "Churrasco que ninguém foi" }] };
    const c = dado(novaCampanha(f, 1, "raca"));
    expect(sorteioDe(c)).toMatchObject({ completou: true, epoca: { id: "vazia" } });
    expect(sorteioDe(c)!.opcoes).toHaveLength(3);
    expect(verCampanha(c).sorteio!.aviso).toBe(AVISO_COMPLETOU);
  });

  it("Rodada do Dia: mesma semente, mesmos sorteios; trocar não muda a vaga seguinte", () => {
    expect(ids(dado(nova(99)))).toEqual(ids(dado(nova(99))));
    expect(Array.from({ length: 20 }, (_, i) => ids(dado(nova(i))).join()).some((x, _, l) => x !== l[0])).toBe(true);
    // Um troca e o outro não, mas os dois escalam a mesma pessoa: o próximo sorteio é igual.
    for (let seed = 0; seed < 300; seed++) {
      const a = dado(nova(seed));
      const b = reduceCampanha(a, { type: "trocar" });
      const comum = ids(a).find((id) => ids(b).includes(id));
      if (!comum) continue;
      const poe = (c: Campanha) => dado(reduceCampanha(c, { type: "escalar", carta: comum, vaga: "gol" }));
      expect(ids(poe(a))).toEqual(ids(poe(b)));
    }
    const a = dado(escala(dado(nova(5))));
    const b = dado(escala(reduceCampanha(dado(nova(5)), { type: "trocar" })));
    expect(sorteioDe(a)!.epoca).toEqual(sorteioDe(b)!.epoca);
  });
});

describe("veto de figurinha já usada na Rodada do Dia", () => {
  it("quem já jogou: o texto some, o resultado fica igual", () => {
    const c = termina(nova(12));
    const alvo = timeDe(c)[2]!;
    const nome = TIMINHO_EXEMPLO.amigos.find((a) => a.id === alvo.amigo)!.name;
    const depois = vetarNaCampanha(c, alvo.id);
    expect(simular(12, timeDe(depois))).toEqual(simular(12, timeDe(c)));
    const vista = verCampanha(depois, true);
    expect(vista.time[2]!.carta).toMatchObject({ vetada: true, nome: "", apelido: "", frase: "", piece: null, atributos: alvo.atributos });
    const texto = JSON.stringify(vista);
    expect(texto).not.toContain(alvo.frase);
    expect(texto).not.toContain(`"${nome}"`);
  });

  it("quem ainda não escolheu: entra a próxima da fila e as outras ficam", () => {
    const c = dado(nova(12));
    const [some, ...ficam] = ids(c);
    const depois = vetarNaCampanha(c, some!);
    expect(ids(depois)).toHaveLength(3);
    expect(ids(depois)).toEqual(expect.arrayContaining(ficam));
    expect(ids(depois)).not.toContain(some);
    fails(() => reduceCampanha(depois, { type: "escalar", carta: some!, vaga: "gol" }), "veto");
  });

  it("muitos vetos: quem começou termina, e campanha nova espera", () => {
    let c = escala(dado(nova(3)));
    for (const x of foto.cartas) c = vetarNaCampanha(c, x.id);
    const fim = termina(c);
    expect(new Set(timeDe(fim).map((x) => x.amigo)).size).toBe(5);
    expect(simular(3, timeDe(fim)).jogos.length).toBeGreaterThanOrEqual(3);
    expect(verCampanha(fim).time[1]!.carta!.nome).toBe("Gandula");
    fails(() => novaCampanha(c, 3, "raca"), "deck");
  });
});

describe("o que o celular recebe", () => {
  it("a cor do amigo vai na carta, e some junto quando ela é vetada", () => {
    const foto = fotografar(TIMINHO_EXEMPLO);
    const amigo = foto.amigos.find((x) => x.cor)!;
    const carta = foto.cartas.find((x) => x.amigo === amigo.id)!;
    expect(verCarta(foto, carta, true)).toMatchObject({ piece: amigo.piece, cor: amigo.cor });
    expect(verCarta(foto, { ...carta, vetada: true }, true)).toMatchObject({ nome: "", piece: null, cor: null });
  });

  it("No olho não entrega número, raridade nem poder, e mostra tudo no fim", () => {
    const c = dado(escala(dado(nova(4, "olho"))));
    const v = verCampanha(c);
    for (const x of [...v.sorteio!.opcoes, v.time[0]!.carta!]) expect(x).toMatchObject({ raridade: null, atributos: null, poder: null });
    for (const segredo of ["nota", "controles", "seed", "lenda", "bagre", '"chute"']) expect(JSON.stringify(v)).not.toContain(segredo);
    expect(v.estrela).toBe(true);
    expect(verCampanha(c, true).time[0]!.carta!.atributos).not.toBeNull();
  });

  it("Na raça mostra os números, mas não a semente nem as notas da turma", () => {
    const v = verCampanha(dado(nova(4)));
    expect(v.sorteio!.opcoes[0]!.atributos).not.toBeNull();
    for (const segredo of ["nota", "controles", "seed"]) expect(JSON.stringify(v)).not.toContain(segredo);
  });
});
