import { describe, expect, it } from "vitest";
import { TIMINHO_EXEMPLO } from "@/content/timinho-exemplo";
import { seeded } from "./core";
import { AVISO_VETO, VAGAS, type Vaga } from "./timinho";
import type { Baralho } from "./timinho-baralho";
import { classificar, diaDe, esquecerPessoa, fimDoDia, juntarComSala, novoTimTurma, reduceTimTurma, syncTimTurma, verTimTurma, type AcaoTurma, type Linha, type TimTurma } from "./timinho-turma";

const DIA = 24 * 60 * 60_000;
const T0 = Date.parse("2026-12-10T15:00:00Z");
const pessoas = TIMINHO_EXEMPLO.amigos.map((a) => ({ id: a.id, nickname: a.name, piece: a.piece }));
const [ana, bia, caio] = pessoas.map((p) => p.id) as [string, string, string];

function turma(b: Baralho = TIMINHO_EXEMPLO) {
  let now = T0;
  const rng = seeded(5);
  const lista = [...pessoas];
  const ctx = () => ({ now, rng, pessoas: lista, dono: false });
  let s: TimTurma = syncTimTurma({ ...novoTimTurma(now), baralho: b }, ctx());
  const t = {
    get s() { return s; }, set s(x) { s = x; },
    lista,
    vai: (ms: number) => { now += ms; s = syncTimTurma(s, ctx()); },
    faz: (me: string, a: AcaoTurma, dono = false) => (s = reduceTimTurma(s, me, a, { ...ctx(), dono })),
    ve: (me: string) => verTimTurma(s, me, lista),
    dia: () => diaDe(now),
    montar(me: string, escolha = 0, modo: "raca" | "olho" = "raca") {
      for (const vaga of VAGAS) {
        t.faz(me, { type: "montar", dia: t.dia(), modo, acao: { type: "dado" } });
        const o = t.ve(me).hoje!.minha!.sorteio!.opcoes;
        t.faz(me, { type: "montar", dia: t.dia(), modo, acao: { type: "escalar", carta: o[Math.min(escolha, o.length - 1)]!.id, vaga } });
      }
    },
    jogar(me: string, escolha = 0, modo: "raca" | "olho" = "raca") {
      t.montar(me, escolha, modo);
      t.faz(me, { type: "jogar", dia: t.dia() });
    },
  };
  return t;
}
const dado = (t: ReturnType<typeof turma>, me: string, modo: "raca" | "olho" = "raca") => t.faz(me, { type: "montar", dia: t.dia(), modo, acao: { type: "dado" } });
const mesa = (t: ReturnType<typeof turma>, me: string) => t.ve(me).hoje!.minha!.sorteio!;

describe("Rodada do Dia", () => {
  it("todos recebem os mesmos sorteios, e trocar um não mexe nos próximos", () => {
    const t = turma();
    dado(t, ana);
    dado(t, bia);
    expect(mesa(t, ana).opcoes.map((o) => o.id)).toEqual(mesa(t, bia).opcoes.map((o) => o.id));
    const carta = mesa(t, ana).opcoes[0]!.id;
    t.faz(bia, { type: "montar", dia: t.dia(), modo: "raca", acao: { type: "trocar" } });
    expect(mesa(t, bia).epoca).not.toBe(mesa(t, ana).epoca);
    for (const p of [ana, bia]) {
      t.faz(p, { type: "montar", dia: t.dia(), modo: "raca", acao: { type: "escalar", carta: p === ana ? carta : mesa(t, bia).opcoes[0]!.id, vaga: "gol" } });
      dado(t, p);
    }
    expect(mesa(t, ana).epoca).toBe(mesa(t, bia).epoca);
  });

  it("mesmas escolhas, mesmo resultado; uma tentativa por dia", () => {
    const t = turma();
    t.jogar(ana);
    t.jogar(bia);
    const [a, b] = [t.ve(ana).hoje!.jogada!, t.ve(bia).hoje!.jogada!];
    expect(a.resultado).toEqual(b.resultado);
    // A narração é de cada um, e a semente da rodada não vai para o celular.
    expect(a.semente).not.toBe(b.semente);
    expect(JSON.stringify(t.ve(ana))).not.toContain(String(t.s.rodada!.semente));
    expect(() => dado(t, ana)).toThrow(/já jogou/);
    expect(() => t.faz(ana, { type: "jogar", dia: t.dia() })).toThrow(/já jogou/);
    t.vai(DIA);
    expect(t.ve(ana).hoje!.minha).toBeNull();
    dado(t, ana);
  });

  it("o dia vira à meia-noite de Brasília", () => {
    expect(diaDe(Date.parse("2026-12-11T02:59:59Z"))).toBe("2026-12-10");
    expect(diaDe(Date.parse("2026-12-11T03:00:00Z"))).toBe("2026-12-11");
    expect(fimDoDia("2026-12-10")).toBe(Date.parse("2026-12-11T03:00:00Z"));
    const t = turma();
    dado(t, ana);
    const ontem = t.dia();
    t.vai(DIA);
    expect(() => t.faz(ana, { type: "montar", dia: ontem, modo: "raca", acao: { type: "trocar" } })).toThrow(/dia virou/);
  });

  it("só vê o time dos outros quem já jogou", () => {
    const t = turma();
    t.jogar(ana, 1);
    expect(t.ve(bia).hoje!.jogaram).toEqual([{ pessoa: ana, olho: false, fim: null }]);
    t.jogar(bia, 2);
    expect(t.ve(bia).hoje!.jogaram.find((x) => x.pessoa === ana)!.fim!.time).toHaveLength(5);
  });

  it("No olho não manda números enquanto a pessoa monta, nem pelo álbum", () => {
    const t = turma();
    dado(t, ana, "olho");
    const v = t.ve(ana);
    expect(v.hoje!.minha!.sorteio!.opcoes.every((o) => o.atributos === null && o.raridade === null && o.poder === null)).toBe(true);
    expect(v.baralho.cartas.every((o) => o.atributos === null && o.raridade === null && o.poder === null)).toBe(true);
    // O modo é o do começo: não dá para trocar no meio e espiar.
    t.faz(ana, { type: "montar", dia: t.dia(), modo: "raca", acao: { type: "trocar" } });
    expect(t.ve(ana).hoje!.minha!.modo).toBe("olho");
  });

  it("precisa de 15 figurinhas de 5 amigos", () => {
    const t = turma({ ...TIMINHO_EXEMPLO, figurinhas: TIMINHO_EXEMPLO.figurinhas.slice(0, 14) });
    expect(t.ve(ana).hoje).toBeNull();
    expect(() => dado(t, ana)).toThrow(/pequeno/);
  });
});

describe("veto na turma", () => {
  it("figurinha já usada na Rodada do Dia: some o texto, e o resultado de quem jogou fica", () => {
    const t = turma();
    t.jogar(ana);
    t.jogar(bia);
    const antes = t.ve(ana);
    const vaga = VAGAS.findIndex((v) => TIMINHO_EXEMPLO.figurinhas.find((f) => f.id === t.s.rodada!.tentativas[ana]!.time[v])!.amigo !== ana);
    const f = TIMINHO_EXEMPLO.figurinhas.find((x) => x.id === t.s.rodada!.tentativas[ana]!.time[VAGAS[vaga] as Vaga])!;
    expect(() => t.faz(ana, { type: "vetar", id: f.id })).toThrow(/Só quem aparece/);
    t.faz(f.amigo, { type: "vetar", id: f.id });
    const depois = t.ve(ana);
    expect(depois.hoje!.jogada).toEqual(antes.hoje!.jogada);
    expect(depois.ranking).toEqual(antes.ranking);
    expect(depois.hoje!.minha!.time[vaga]!.carta).toMatchObject({ vetada: true, nome: "", apelido: "", frase: "" });
    for (const texto of [f.apelido, f.frase]) {
      expect(JSON.stringify(t.s)).not.toContain(texto);
      expect(JSON.stringify(depois)).not.toContain(texto);
    }
    expect(depois.convocada?.carta.id).not.toBe(f.id);
  });

  it("para quem não jogou, entra a próxima da fila no lugar; as outras não mudam", () => {
    const t = turma();
    dado(t, ana);
    const antes = mesa(t, ana).opcoes.map((o) => o.id);
    const f = TIMINHO_EXEMPLO.figurinhas.find((x) => x.id === antes[1])!;
    t.faz(f.amigo, { type: "vetar", id: f.id });
    expect(() => t.faz(ana, { type: "montar", dia: t.dia(), modo: "raca", acao: { type: "escalar", carta: f.id, vaga: "gol" } })).toThrow(AVISO_VETO);
    const agora = mesa(t, ana).opcoes.map((o) => o.id);
    expect(agora).toHaveLength(3);
    expect(agora.filter((id) => antes.includes(id))).toEqual([antes[0], antes[2]]);
  });

  it("baralho abaixo do mínimo: quem começou termina, campanha nova espera", () => {
    const t = turma({ ...TIMINHO_EXEMPLO, figurinhas: TIMINHO_EXEMPLO.figurinhas.slice(0, 15) });
    dado(t, ana);
    const f = t.s.baralho.figurinhas[14]!;
    t.faz(f.amigo, { type: "vetar", id: f.id });
    expect(() => dado(t, bia)).toThrow(/pequeno/);
    t.faz(ana, { type: "montar", dia: t.dia(), modo: "raca", acao: { type: "trocar" } });
    t.vai(DIA);
    expect(t.s.rodada!.dia).not.toBe(t.dia());
  });

  it("quem saiu da turma leva as figurinhas, a tentativa e o lugar no ranking", () => {
    const t = turma();
    t.jogar(ana);
    t.jogar(bia);
    const dela = t.s.baralho.figurinhas.filter((f) => f.amigo === ana);
    t.lista.splice(0, 1);
    t.vai(1000);
    const tudo = JSON.stringify(t.s);
    for (const f of dela) expect(tudo).not.toContain(f.frase);
    expect(tudo).not.toContain(pessoas[0]!.nickname + '"');
    expect(t.ve(bia).ranking.map((l) => l.pessoa)).toEqual([bia]);
    expect(esquecerPessoa(t.s, ana).linhas).toEqual(t.s.linhas);
  });
});

describe("ranking do mês", () => {
  const linha = (vitorias: number, saldo: number, jogos = 3): Linha => ({ dias: 1, vitorias, saldo, estrelas: 0, melhor: { vitorias, saldo, jogos, campeao: false, perfeita: false } });
  it("vitórias, saldo e melhor campanha; o último ganha a Lanterninha de Ouro", () => {
    const r = classificar({ a: linha(3, 1), b: linha(5, 0), c: linha(3, 4), d: linha(3, 1, 5), e: linha(0, -9) });
    expect(r.map((l) => l.pessoa)).toEqual(["b", "c", "d", "a", "e"]);
    expect(r.filter((l) => l.lanterna).map((l) => l.pessoa)).toEqual(["e"]);
  });
  it("empate divide o lugar, e a lanterna só sai com três pessoas e alguém na frente", () => {
    expect(classificar({ a: linha(1, 1), b: linha(1, 1), c: linha(4, 1) }).map((l) => [l.lugar, l.lanterna])).toEqual([[1, false], [2, true], [2, true]]);
    expect(classificar({ a: linha(1, 1), b: linha(0, 0) }).some((l) => l.lanterna)).toBe(false);
    expect(classificar({ a: linha(1, 1), b: linha(1, 1), c: linha(1, 1) }).some((l) => l.lanterna)).toBe(false);
  });
  it("soma os dias, zera no mês novo e guarda o pódio", () => {
    const t = turma();
    for (const p of [ana, bia, caio]) t.jogar(p, pessoas.findIndex((x) => x.id === p));
    t.vai(DIA);
    t.jogar(ana);
    expect(t.s.linhas[ana]!.dias).toBe(2);
    expect(Object.values(t.s.convocadas).reduce((a, b) => a + b, 0)).toBe(20);
    expect(t.ve(ana).convocada!.vezes).toBeGreaterThan(1);
    t.vai(25 * DIA);
    expect(t.s.mes).toBe("2027-01");
    expect(t.s.linhas).toEqual({});
    expect(t.s.passado!.mes).toBe("2026-12");
    expect(t.s.passado!.primeiros.length).toBeGreaterThan(0);
  });
});

describe("sala e turma", () => {
  const daSala: Baralho = { ...TIMINHO_EXEMPLO, amigos: TIMINHO_EXEMPLO.amigos.map((a) => ({ ...a, id: `sala-${a.id}` })), figurinhas: TIMINHO_EXEMPLO.figurinhas.map((f) => ({ ...f, amigo: `sala-${f.amigo}` })) };
  it("os dois lados ficam com as mesmas figurinhas, cada um com os seus ids", () => {
    const r = juntarComSala(novoTimTurma(T0), daSala, { [`sala-${ana}`]: ana }, []);
    expect(r.turma.baralho.figurinhas).toHaveLength(24);
    expect(r.turma.baralho.figurinhas.some((f) => f.amigo === ana)).toBe(true);
    expect(r.sala.figurinhas.some((f) => f.amigo === ana)).toBe(false);
    expect(r.sala.figurinhas.filter((f) => f.amigo === `sala-${ana}`)).toHaveLength(3);
    // Mais alguém se identifica depois: nada se repete.
    const r2 = juntarComSala(r.turma, r.sala, { [`sala-${ana}`]: ana, [`sala-${bia}`]: bia }, r.sala.figurinhas.map((f) => f.id));
    expect(r2.turma.baralho.figurinhas).toHaveLength(24);
    expect(r2.turma.baralho.amigos.filter((a) => a.id === bia)).toHaveLength(1);
    expect(r2.turma.baralho.amigos.some((a) => a.id === `sala-${bia}`)).toBe(false);
  });
  it("o que foi apagado na turma não volta pela sala", () => {
    const r = juntarComSala(novoTimTurma(T0), daSala, { [`sala-${ana}`]: ana }, []);
    const f = r.turma.baralho.figurinhas.find((x) => x.amigo === ana)!;
    const menos = { ...r.turma, baralho: { ...r.turma.baralho, figurinhas: r.turma.baralho.figurinhas.filter((x) => x.id !== f.id) } };
    const r2 = juntarComSala(menos, r.sala, { [`sala-${ana}`]: ana }, r.sala.figurinhas.map((x) => x.id));
    expect(r2.sala.figurinhas).toHaveLength(23);
    expect(JSON.stringify(r2)).not.toContain(f.frase);
  });
  it("figurinha de quem ainda não tinha conta: quem cuida da turma diz de quem é", () => {
    const t = turma();
    t.s = juntarComSala(novoTimTurma(T0), daSala, {}, []).turma;
    expect(t.ve(ana).semConta).toHaveLength(8);
    expect(() => t.faz(ana, { type: "ligar", amigo: `sala-${ana}`, pessoa: ana })).toThrow();
    t.faz(ana, { type: "ligar", amigo: `sala-${ana}`, pessoa: ana }, true);
    expect(t.ve(ana).baralho.minhas).toHaveLength(3);
    const outra = t.s.baralho.figurinhas.find((f) => f.amigo === `sala-${bia}`)!;
    t.faz(ana, { type: "vetar", id: outra.id }, true);
    expect(t.s.baralho.figurinhas).toHaveLength(23);
  });
});
