import { describe, expect, it } from "vitest";
import { RuleError, seeded, type Player } from "./core";
import { basePoints, createRsp, hiddenOf, reduceRsp, rspAwards, RSP_LIMITS, RSP_TIMING, viewRspFor, type RspAction, type RspCard, type RspConfig, type RspEnv, type RspState } from "./respostas";

const card = (id: string, question: string, answer: string, alts: string[] = []): RspCard => ({ id, question, answer, alts, theme: "conhecimentos-gerais", difficulty: "facil", lang: "pt-BR", status: "published" });
const POOL = [
  card("c1", "Qual é o maior planeta do Sistema Solar?", "Júpiter é o maior planeta do Sistema Solar."),
  card("c2", "Quantas patas tem uma aranha?", "Toda aranha tem oito patas, e por isso não é inseto."),
  card("c3", "Qual é a capital da Austrália?", "Canberra é a capital da Austrália, e não Sydney."),
  card("c4", "Qual é o menor país do mundo?", "O Vaticano é o menor país do mundo."),
];
const QUESTION: Record<string, string> = Object.fromEntries(POOL.map((c) => [c.id, c.question]));

const players: Player[] = ["ana", "bia", "caio", "duda"].map((id) => ({ id, name: id.toUpperCase(), piece: "bolota" }));
const ids = players.map((p) => p.id);
const env = (now: number, over: Partial<{ online: string[]; absent: string[] }> = {}): RspEnv => ({ now, online: new Set(over.online ?? ids), absent: new Set(over.absent ?? []) });
const cfg = (over: Partial<RspConfig> = {}): RspConfig => ({ rounds: 3, seconds: 20, mode: "classico", level: "misto", offTurn: false, ...over });

function setup(over: Partial<RspConfig> = {}, n = 4) {
  const rng = seeded(11);
  let now = 1_000_000;
  let s = createRsp(cfg(over), players.slice(0, n), POOL, rng, env(now));
  const run = (a: RspAction, e: Partial<{ online: string[]; absent: string[] }> = {}, dt = 0) => {
    now += dt;
    s = reduceRsp(s, a, POOL, rng, env(now, e));
    return s;
  };
  const timeUp = (e: Partial<{ online: string[]; absent: string[] }> = {}) => {
    now = Math.max(now, s.deadline);
    return run({ type: "time-up" }, e);
  };
  return {
    get s() {
      return s;
    },
    set s(v: RspState) {
      s = v;
    },
    get now() {
      return now;
    },
    run,
    timeUp,
  };
}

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

describe("Respostas Sem Perguntas: Clássico", () => {
  it("rodada completa com duas pessoas: revela, erra, passa a vez, acerta", () => {
    const g = setup({}, 2);
    expect(g.s.phase).toBe("intro");
    g.timeUp();
    expect(g.s.phase).toBe("pick");
    const first = g.s.turnId!;
    const other = ids.slice(0, 2).find((x) => x !== first)!;
    fails(() => g.run({ type: "pick", playerId: other, index: 0, turn: g.s.turn }), "turn");
    fails(() => g.run({ type: "guess", playerId: first, text: "qualquer coisa" }), "order");
    g.run({ type: "pick", playerId: first, index: 0, turn: g.s.turn });
    expect(g.s.phase).toBe("guess");
    expect(g.s.revealed).toEqual([0]);
    g.run({ type: "guess", playerId: first, text: "Qual é a cor do céu?" });
    expect(g.s.turnId).toBe(other);
    expect(g.s.phase).toBe("pick");
    fails(() => g.run({ type: "pick", playerId: other, index: 0, turn: g.s.turn }), "revealed");
    g.run({ type: "pick", playerId: other, index: 1, turn: g.s.turn });
    const q = QUESTION[g.s.card.id]!;
    g.run({ type: "guess", playerId: other, text: q });
    expect(g.s.phase).toBe("reveal");
    expect(g.s.solves[0]!.id).toBe(other);
    expect(g.s.scores[other]).toBe(basePoints(2, g.s.words.length));
  });

  it("pontua pela proporção de palavras à mostra", () => {
    expect(basePoints(1, 10)).toBe(1000);
    expect(basePoints(2, 10)).toBe(1000);
    expect(basePoints(3, 10)).toBe(800);
    expect(basePoints(6, 10)).toBe(600);
    expect(basePoints(8, 10)).toBe(400);
    expect(basePoints(9, 10)).toBe(200);
    expect(basePoints(3, 3)).toBe(200);
  });

  it("ação de uma vez que já passou é recusada (eventos fora de ordem)", () => {
    const g = setup();
    g.timeUp();
    const old = g.s.turn;
    const who = g.s.turnId!;
    g.timeUp(); // ninguém escolheu: o servidor revela e passa a vez
    fails(() => g.run({ type: "pick", playerId: who, index: hiddenOf(g.s)[0]!, turn: old }), "stale");
  });

  it("quem não age perde a vez: o servidor revela uma palavra sozinho e encurta a vez de quem some", () => {
    const g = setup();
    g.timeUp();
    const who = g.s.turnId!;
    g.timeUp();
    expect(g.s.revealed.length).toBe(1);
    expect(g.s.revealedBy[0]).toBeNull();
    expect(g.s.turnId).not.toBe(who);
    expect(g.s.idle[who]).toBe(1);
    // Quem já estourou o tempo duas vezes seguidas ganha uma vez mais curta.
    g.s = { ...g.s, idle: { ...g.s.idle, [who]: 2 } };
    while (g.s.turnId !== who) g.timeUp();
    expect(g.s.deadline - g.now).toBeLessThanOrEqual(RSP_TIMING.idleTurnMs);
    // Agir zera a contagem.
    g.run({ type: "pick", playerId: who, index: hiddenOf(g.s)[0]!, turn: g.s.turn });
    expect(g.s.idle[who]).toBe(0);
  });

  it("revelou e não chutou: a vez acaba no tempo", () => {
    const g = setup();
    g.timeUp();
    const who = g.s.turnId!;
    g.run({ type: "pick", playerId: who, index: 0, turn: g.s.turn });
    g.timeUp();
    expect(g.s.phase).toBe("pick");
    expect(g.s.turnId).not.toBe(who);
  });

  it("passar a vez não tira ponto", () => {
    const g = setup();
    g.timeUp();
    const who = g.s.turnId!;
    g.run({ type: "pick", playerId: who, index: 0, turn: g.s.turn });
    g.run({ type: "pass", playerId: who, turn: g.s.turn });
    expect(g.s.scores[who]).toBe(0);
    expect(g.s.turnId).not.toBe(who);
  });

  it("chute fora da vez só com a opção ligada, um por vez", () => {
    const off = setup();
    off.timeUp();
    const waiting = ids.find((x) => x !== off.s.turnId)!;
    fails(() => off.run({ type: "guess", playerId: waiting, text: "Qual a cor do céu?" }), "turn");
    const on = setup({ offTurn: true });
    on.timeUp();
    const w2 = ids.find((x) => x !== on.s.turnId)!;
    on.run({ type: "guess", playerId: w2, text: "Qual a cor do céu?" });
    fails(() => on.run({ type: "guess", playerId: w2, text: "Qual a cor do mar?" }), "done");
  });

  it("palpite repetido é barrado sem gastar a vez", () => {
    const g = setup({ offTurn: true });
    g.timeUp();
    const w = ids.find((x) => x !== g.s.turnId)!;
    g.run({ type: "guess", playerId: w, text: "Qual a cor do céu?" });
    g.run({ type: "pick", playerId: g.s.turnId!, index: 0, turn: g.s.turn });
    g.run({ type: "pass", playerId: g.s.turnId!, turn: g.s.turn });
    fails(() => g.run({ type: "guess", playerId: w, text: "qual a cor do ceu" }), "dup");
  });

  it("ninguém acerta: todas as palavras aparecem, cada um tem um último chute e a rodada acaba", () => {
    const g = setup();
    g.timeUp();
    while (g.s.phase === "pick" || g.s.phase === "guess") g.timeUp();
    expect(g.s.phase).toBe("final");
    expect(hiddenOf(g.s)).toEqual([]);
    for (const id of ids) g.run({ type: "guess", playerId: id, text: `Qual o nome do bicho de ${id}?` });
    expect(g.s.phase).toBe("reveal");
    expect(g.s.solves).toEqual([]);
    expect(g.s.events.some((e) => e.kind === "nobody")).toBe(true);
    expect(Object.values(g.s.scores).every((v) => v === 0)).toBe(true);
  });

  it("a ordem muda entre as rodadas e a partida acaba sozinha", () => {
    const g = setup({ rounds: 3 });
    const starters: string[] = [];
    const cards = new Set<string>();
    while (g.s.phase !== "end") {
      if (g.s.phase === "intro") {
        starters.push(g.s.order[0]!);
        cards.add(g.s.card.id);
      }
      g.timeUp();
    }
    expect(new Set(starters).size).toBe(3);
    expect(cards.size).toBe(3);
    expect(g.s.ended).toBe("normal");
  });
});

describe("Respostas Sem Perguntas: Caos e Relâmpago", () => {
  it("Caos: qualquer um chuta, com intervalo e limite por rodada", () => {
    const g = setup({ mode: "caos" });
    g.timeUp();
    const w = ids.find((x) => x !== g.s.turnId)!;
    g.run({ type: "guess", playerId: w, text: "Qual a cor do céu?" });
    fails(() => g.run({ type: "guess", playerId: w, text: "Qual a cor do mar?" }), "cooldown");
    const lim = RSP_LIMITS.caos;
    for (let i = 1; i < lim.perRound; i++) g.run({ type: "guess", playerId: w, text: `Qual a cor número ${i}?` }, {}, lim.cooldownMs);
    fails(() => g.run({ type: "guess", playerId: w, text: "Qual a cor do sol?" }, {}, lim.cooldownMs), "limit");
  });

  it("dois acertos quase juntos: vale a ordem de chegada no servidor", () => {
    const g = setup({ mode: "caos" });
    g.timeUp();
    const q = QUESTION[g.s.card.id]!;
    g.run({ type: "guess", playerId: "caio", text: q });
    expect(g.s.phase).toBe("rush");
    g.run({ type: "guess", playerId: "ana", text: q.toLowerCase() });
    expect(g.s.solves.map((x) => x.id)).toEqual(["caio", "ana"]);
    expect(g.s.solves[1]!.pts).toBe(g.s.solves[0]!.pts / 2);
    g.timeUp();
    expect(g.s.phase).toBe("reveal");
  });

  it("Relâmpago: revela sozinho e dá bônus para quem chuta logo depois da revelação", () => {
    const g = setup({ mode: "relampago" });
    g.timeUp();
    expect(g.s.phase).toBe("flash");
    g.timeUp();
    expect(g.s.revealed.length).toBe(1);
    g.run({ type: "guess", playerId: "bia", text: QUESTION[g.s.card.id]! });
    expect(g.s.solves[0]!.speed).toBeGreaterThan(0);
    expect(g.s.phase).toBe("rush");
  });

  it("Relâmpago termina a frase e vai para a rodada final", () => {
    const g = setup({ mode: "relampago" });
    g.timeUp();
    while (g.s.phase === "flash") g.timeUp();
    expect(g.s.phase).toBe("final");
  });
});

describe("Respostas Sem Perguntas: ninguém trava a partida", () => {
  it("quem saiu da sala na própria vez perde a vez na hora", () => {
    const g = setup();
    g.timeUp();
    const who = g.s.turnId!;
    g.run({ type: "auto" }, { absent: [who] });
    expect(g.s.turnId).not.toBe(who);
    expect(g.s.phase).toBe("pick");
  });

  it("vez de quem está sem sinal pode ser pulada por qualquer um, mas só se a pessoa sumiu mesmo", () => {
    const g = setup();
    g.timeUp();
    const who = g.s.turnId!;
    const before = g.s.turn;
    g.run({ type: "skip-idle", turn: before });
    expect(g.s.turn).toBe(before);
    g.run({ type: "skip-idle", turn: before }, { online: ids.filter((x) => x !== who) });
    expect(g.s.turnId).not.toBe(who);
    // Pedido repetido (mesma vez) não pula a próxima pessoa.
    const now = g.s.turn;
    g.run({ type: "skip-idle", turn: before }, { online: ids.filter((x) => x !== who) });
    expect(g.s.turn).toBe(now);
  });

  it("vez de quem está sem sinal é curta", () => {
    const g2 = setup();
    const firstStarter = g2.s.turnId!;
    g2.timeUp({ online: ids.filter((x) => x !== firstStarter) });
    expect(g2.s.deadline - g2.now).toBeLessThanOrEqual(RSP_TIMING.offlineTurnMs);
  });

  it("só uma pessoa conectada: a partida espera, volta se alguém reconectar e acaba com o placar se ninguém voltar", () => {
    const g = setup({ mode: "caos" });
    g.timeUp();
    g.run({ type: "guess", playerId: "ana", text: QUESTION[g.s.card.id]! });
    g.run({ type: "auto" }, { online: ["ana"] });
    expect(g.s.phase).toBe("paused");
    g.run({ type: "auto" }, { online: ["ana", "bia"] });
    expect(g.s.phase).toBe("rush");
    g.run({ type: "auto" }, { online: ["ana"] });
    expect(g.s.phase).toBe("paused");
    const score = g.s.scores.ana;
    g.timeUp({ online: ["ana"] });
    expect(g.s.phase).toBe("end");
    expect(g.s.ended).toBe("abandoned");
    expect(g.s.scores.ana).toBe(score);
  });
});

describe("Respostas Sem Perguntas: segredos e fim", () => {
  it("o celular nunca recebe a pergunta, a resposta escondida nem os chutes dos outros antes da revelação", () => {
    const g = setup({ offTurn: true });
    g.timeUp();
    const w = ids.find((x) => x !== g.s.turnId)!;
    g.run({ type: "guess", playerId: w, text: "Palpite secretíssimo?" });
    g.run({ type: "pick", playerId: g.s.turnId!, index: 1, turn: g.s.turn });
    for (const viewer of ids) {
      const v = viewRspFor(g.s, viewer);
      const json = JSON.stringify(v);
      expect(json).not.toContain(g.s.card.question);
      expect(json).not.toContain(g.s.card.id);
      g.s.words.forEach((word, i) => {
        if (!g.s.revealed.includes(i) && word.core.length > 3) expect(json, word.core).not.toContain(word.core);
      });
      if (viewer !== w) expect(json).not.toContain("secretíssimo");
      expect(v.words[1]!.text).toBe(g.s.words[1]!.core);
      expect(v.words[0]!.text).toBeNull();
      expect(v.words[0]!.len).toBe([...g.s.words[0]!.core].length);
    }
    expect(JSON.stringify(viewRspFor(g.s, w))).toContain("secretíssimo");
  });

  it("na revelação tudo aparece e os prêmios usam critérios reais", () => {
    const g = setup({ mode: "caos", rounds: 1 });
    g.timeUp();
    g.run({ type: "guess", playerId: "bia", text: "Qual a cor do céu?" });
    g.run({ type: "guess", playerId: "duda", text: QUESTION[g.s.card.id]! }, {}, 1500);
    g.timeUp();
    const v = viewRspFor(g.s, "ana");
    expect(v.question).toBe(g.s.card.question);
    expect(v.allGuesses!.map((x) => x.text)).toContain("Qual a cor do céu?");
    expect(v.words.every((w) => w.text !== null)).toBe(true);
    g.timeUp();
    expect(g.s.phase).toBe("end");
    const awards = rspAwards(g.s);
    expect(awards.find((a) => a.id === "mestre")!.who).toEqual(["duda"]);
    expect(awards.find((a) => a.id === "detetive")!.who).toEqual(["duda"]);
    expect(awards.find((a) => a.id === "vidente")!.value).toBe(1500);
  });

  it("sequência de vitórias rende bônus", () => {
    const g = setup({ mode: "caos", rounds: 3 });
    for (let r = 0; r < 2; r++) {
      g.timeUp();
      g.run({ type: "guess", playerId: "ana", text: QUESTION[g.s.card.id]! });
      g.run({ type: "auto" });
      g.timeUp(); // rush
      g.timeUp(); // reveal
    }
    g.timeUp();
    g.run({ type: "guess", playerId: "ana", text: QUESTION[g.s.card.id]! });
    expect(g.s.solves[0]!.streak).toBe(200);
  });
});
