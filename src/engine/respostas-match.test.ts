import { describe, expect, it } from "vitest";
import { RSP_CARDS, RSP_THEMES } from "@/content/respostas";
import { contentTokens, judgeGuess, splitAnswer } from "./respostas-match";

const planeta = { question: "Qual é o maior planeta do Sistema Solar?", answer: "Júpiter é o maior planeta do Sistema Solar.", alts: [] };
const ok = (card: { question: string; answer: string; alts: readonly string[] }, t: string) => judgeGuess(card, t).ok;

describe("juiz de palpites", () => {
  it("aceita jeitos diferentes de fazer a mesma pergunta", () => {
    for (const t of [
      "Qual é o maior planeta do Sistema Solar?",
      "Qual o maior planeta do Sistema Solar?",
      "qual é o maior planeta que existe no sistema solar",
      "Que planeta é o maior do Sistema Solar?",
      "QUAL O MAIOR PLANETA DO SISTEMA SOLAR",
      "Qual o maoir planeta do sistma solar?",
      "maior planeta do sistema solar",
    ])
      expect(ok(planeta, t), t).toBe(true);
  });

  it("recusa perguntas diferentes com palavras parecidas", () => {
    for (const t of ["Qual é o menor planeta do Sistema Solar?", "Qual é o maior planeta?", "Qual é o maior satélite do Sistema Solar?", "Qual planeta não é o maior do Sistema Solar?", "Onde fica o maior planeta do Sistema Solar?", "Quantos planetas tem o Sistema Solar?"])
      expect(ok(planeta, t), t).toBe(false);
  });

  it("palpite com a resposta dentro não vale e diz o motivo", () => {
    expect(judgeGuess(planeta, "Júpiter é o maior planeta do Sistema Solar")).toEqual({ ok: false, why: "answer" });
    expect(judgeGuess(planeta, "Júpiter")).toEqual({ ok: false, why: "answer" });
    expect(judgeGuess(planeta, "Qual o menor planeta?")).toEqual({ ok: false, why: "miss" });
  });

  it("onde, quando e quanto mudam a pergunta", () => {
    const c = { question: "Em que ano o Brasil ficou independente?", answer: "Em 1822, Dom Pedro gritou independência ou morte às margens do Ipiranga.", alts: ["Quando foi a Independência do Brasil?"] };
    expect(ok(c, "Quando o Brasil ficou independente?")).toBe(true);
    expect(ok(c, "Qual o ano da independência do Brasil")).toBe(true);
    expect(ok(c, "Onde o Brasil ficou independente?")).toBe(false);
    expect(ok(c, "Quem fez a independência do Brasil?")).toBe(false);
  });

  it("palavras com hífen valem juntas ou separadas", () => {
    const c = RSP_CARDS.find((x) => x.question.includes("Homem-Aranha"))!;
    expect(ok(c, "quem é o homem aranha")).toBe(true);
    expect(ok(c, "quem é o homemaranha")).toBe(true);
  });

  it("aceita o jeito que a turma digita no celular", () => {
    const card = (start: string) => RSP_CARDS.find((c) => c.question.startsWith(start))!;
    const cases: [string, string][] = [
      ["Quem canta Evidências", "quem canta evidencias"],
      ["Qual foi o placar de Brasil e Alemanha", "qual o placar de brasil x alemanha em 2014"],
      ["Quem descobriu o Brasil", "quem descobriu o brasil"],
      ["Quantos corações tem um polvo", "quantos coracoes um polvo tem"],
      ["Por que o céu é azul", "pq o ceu e azul"],
      ["Qual seleção ganhou mais Copas", "qual time tem mais copas"],
      ["Em que ano caiu o Muro de Berlim", "quando caiu o muro de berlim"],
      ["Quem pintou a Mona Lisa", "quem pintou a monalisa"],
      ["Quem é o Rei do Futebol", "quem e o rei do futebol"],
      ["Qual é a capital da Austrália", "capital da australia"],
      ["Em que país nasceu o judô", "onde o judo foi criado"],
      ["Quantos anos tem o Chaves", "qual a idade do chaves"],
    ];
    for (const [start, t] of cases) expect(ok(card(start), t), t).toBe(true);
  });

  it("separa a resposta em blocos sem perder a pontuação", () => {
    const w = splitAnswer("Sete a um. Até hoje — ninguém gosta, né?");
    expect(w.map((x) => x.core)).toEqual(["Sete", "a", "um", "Até", "hoje", "ninguém", "gosta", "né"]);
    expect(w[2]!.post).toBe(".");
    expect(w[4]!.post).toBe(" —");
    expect(w[7]!.post).toBe("?");
    expect(splitAnswer("Mandar F é prestar homenagem")[1]!.core).toBe("F");
    expect(splitAnswer('"Ao infinito e além!"')[0]!.pre).toBe('"');
  });
});

describe("banco de perguntas", () => {
  it("tem pelo menos 150 cartas, em todas as categorias, com ids únicos", () => {
    expect(RSP_CARDS.length).toBeGreaterThanOrEqual(150);
    expect(new Set(RSP_CARDS.map((c) => c.id)).size).toBe(RSP_CARDS.length);
    for (const t of RSP_THEMES) expect(RSP_CARDS.filter((c) => c.theme === t.id).length, t.id).toBeGreaterThanOrEqual(10);
    expect(new Set(RSP_CARDS.map((c) => c.question.toLowerCase())).size).toBe(RSP_CARDS.length);
  });

  it("toda resposta tem tamanho de jogo e toda pergunta vira palavras de conteúdo", () => {
    for (const c of RSP_CARDS) {
      const n = splitAnswer(c.answer).length;
      expect(n, c.answer).toBeGreaterThanOrEqual(3);
      expect(n, c.answer).toBeLessThanOrEqual(20);
      expect(contentTokens(c.question).length, c.question).toBeGreaterThan(0);
      expect(c.question.trim().endsWith("?"), c.question).toBe(true);
    }
  });

  it("cada carta aceita a própria pergunta e as alternativas", () => {
    for (const c of RSP_CARDS) for (const q of [c.question, ...c.alts]) expect(ok(c, q), `${c.id}: ${q}`).toBe(true);
  });

  it("nenhuma carta aceita a pergunta de outra", () => {
    const clashes: string[] = [];
    for (const a of RSP_CARDS) for (const b of RSP_CARDS) if (a !== b && ok(a, b.question)) clashes.push(`${a.id} aceita "${b.question}"`);
    expect(clashes).toEqual([]);
  }, 30_000);
});
