import { describe, expect, it } from "vitest";
import { BOLSA_ABOUT, BOLSA_GENERAL, filler, fillTemplate, headline, liveHeadline, TURMA_ABOUT, TURMA_GENERAL } from "@/content/bolsa";
import { balanceOf, createBolsa, finishBolsa, isClosed, JUDGE_MS, lockNext, NOTICE_MS, openConta, openNext, publicBalance, reduceBolsa, settleNext, syncBolsa, viewBolsa, VOTE_MS, type BolsaAction, type BolsaCtx, type BolsaState } from "./bolsa";
import { chanceOf } from "./bolsa-preco";
import { seeded } from "./core";

const T = 1_000_000;
const END = T + 10 * 60_000;
const NAMES: Record<string, string> = { a: "Ana", b: "Beto", c: "Caio", d: "Duda", e: "Eva" };
const ctx = (now = T, present = ["a", "b", "c", "d"]): BolsaCtx => ({ now, rng: seeded(now), present, micos: ["m1", "m2", "m3", "m4", "m5"] });
it("no meio de um jogo, o letreiro avisa que saiu resultado sem contar qual foi", () => {
  const p = { text: "Vai chover?", who: null, d: 0 };
  const at = (side: "vai" | "nao", playing: boolean) => liveHeadline({ n: 1, at: T, kind: "resultado", p: 1, side }, p, null, playing);
  expect(at("vai", true)).toBe(at("nao", true));
  expect(at("vai", false)).not.toBe(at("nao", false));
});
/** Como na sala: o relógio roda antes da ação. */
const act = (s: BolsaState, who: string, a: BolsaAction, now = T, present?: string[]) => reduceBolsa(syncBolsa(s, ctx(now, present)), who, a, ctx(now, present));
const room = (ids = ["a", "b", "c", "d"]) => ids.reduce((s, id) => openConta(s, id, NAMES[id]!, T), createBolsa());
const add = (s: BolsaState, target: { conta?: string; name?: string } | null = { conta: "d" }, by = "a", text = "Vai chegar atrasado?") => act(s, by, { type: "create", text, closesAt: END, target });
const last = (s: BolsaState) => s.palpites.at(-1)!;
const bet = (s: BolsaState, who: string, side: "vai" | "nao", amount: number, now = T, present?: string[]) => act(s, who, { type: "bet", p: last(s).id, side, amount, seen: chanceOf(last(s).d, side) }, now, present);
const confirm = (s: BolsaState, who: string, result: "vai" | "nao", now = END, present?: string[]) => act(s, who, { type: "confirm", p: last(s).id, result }, now, present);
const money = (s: BolsaState) => Object.fromEntries(Object.keys(s.contas).map((c) => [c, balanceOf(s, c)]));

describe("apostar", () => {
  it("tira do saldo, mexe na cotação e mostra o prêmio só para quem apostou", () => {
    const s = bet(add(room()), "b", "vai", 100);
    expect(money(s)).toEqual({ a: 1000, b: 900, c: 1000, d: 1000 });
    const mine = viewBolsa(s, "b").palpites[0]!;
    expect(mine.mine).toMatchObject({ side: "vai", paid: 100, prize: 174 });
    expect(mine.chance).toBeCloseTo(64.2, 1);
    expect(viewBolsa(s, "c").palpites[0]!.mine).toBeNull();
  });

  it("vai de 10 até metade do saldo, somando o que já está no palpite", () => {
    const s = add(room());
    expect(() => bet(s, "b", "vai", 9)).toThrow(/menor aposta/);
    expect(() => bet(s, "b", "vai", 501)).toThrow(/máximo mais 500/);
    const half = bet(s, "b", "vai", 300);
    expect(viewBolsa(half, "b").palpites[0]!.max).toBe(200);
    expect(() => bet(bet(half, "b", "vai", 200), "b", "vai", 10)).toThrow(/já pôs o máximo/);
  });

  it("não deixa ficar nos dois lados", () => {
    expect(() => bet(bet(add(room()), "b", "vai", 50), "b", "nao", 50)).toThrow(/já está no Vai/);
  });

  it("pede confirmação se a cotação piorou mais de 5 pontos, e segue direto se melhorou", () => {
    const s = bet(add(room()), "b", "vai", 100);
    const p = last(s).id;
    expect(() => act(s, "c", { type: "bet", p, side: "vai", amount: 50, seen: 50 })).toThrow(expect.objectContaining({ code: "price-moved" }));
    expect(balanceOf(act(s, "c", { type: "bet", p, side: "nao", amount: 50, seen: 50 }), "c")).toBe(950);
    expect(() => act(s, "b", { type: "sell", p, seen: 75 })).toThrow(expect.objectContaining({ code: "price-moved" }));
  });

  it("recusa aposta que não rende nada", () => {
    let s = openConta(room(), "e", "Eva", T);
    s = { ...s, ledger: [...s.ledger, { n: 999, at: T, conta: "e", v: 99_000, kind: "vale" }] };
    s = bet(add(s), "e", "vai", 9000);
    expect(() => bet(s, "b", "vai", 10)).toThrow(/tão certo/);
  });
});

describe("pular fora", () => {
  it("vende pelo valor do momento: sozinho não lucra, e com a turma do seu lado lucra", () => {
    const one = bet(add(room()), "b", "vai", 100);
    const sell = (s: BolsaState) => act(s, "b", { type: "sell", p: last(s).id, seen: chanceOf(last(s).d) });
    expect(balanceOf(sell(one), "b")).toBeLessThanOrEqual(1000);
    expect(balanceOf(sell(one), "b")).toBeGreaterThanOrEqual(998);
    const up = sell(bet(one, "c", "vai", 300));
    expect(balanceOf(up, "b")).toBeGreaterThan(1000);
    expect(last(up).trades.map((t) => t.conta)).toEqual(["c"]);
    expect(() => sell(up)).toThrow(/não apostou/);
  });
});

describe("resolver", () => {
  const ready = () => bet(bet(add(room()), "b", "vai", 100), "c", "nao", 100);

  it("precisa de duas confirmações iguais: quem criou não decide sozinho", () => {
    let s = confirm(ready(), "a", "vai");
    expect(last(s).phase).toBe("apuracao");
    s = confirm(confirm(s, "a", "vai"), "a", "vai");
    expect(last(s).phase).toBe("apuracao");
    s = confirm(s, "b", "vai");
    expect(last(s)).toMatchObject({ phase: "resolvido", result: "vai" });
    expect(money(s)).toEqual({ a: 1000, b: 1074, c: 900, d: 1000 });
    expect(last(s).nets).toEqual({ b: 74, c: -100 });
    expect(() => confirm(s, "c", "nao")).toThrow(/já acabou/);
  });

  it("com 3 pessoas, basta uma além de quem criou", () => {
    const three = ["a", "b", "d"];
    const s = bet(add(room(three)), "b", "vai", 100, T, three);
    expect(last(confirm(s, "a", "vai", END, three)).phase).toBe("apuracao");
    expect(last(confirm(s, "b", "vai", END, three)).phase).toBe("resolvido");
  });

  it("não aceita aposta depois do prazo, mesmo sem ninguém ter avisado o servidor", () => {
    expect(() => bet(add(room()), "b", "vai", 50, END)).toThrow(/fechadas/);
  });

  it("discordância abre 30 segundos de votação; a maioria decide", () => {
    let s = confirm(confirm(ready(), "b", "vai"), "c", "nao");
    expect(last(s)).toMatchObject({ phase: "votacao", until: END + VOTE_MS });
    const vote = (who: string, side: "vai" | "nao", now = END) => act(s, who, { type: "vote", p: last(s).id, side }, now);
    expect(() => vote("d", "vai")).toThrow(/sobre você/);
    s = vote("a", "nao");
    s = vote("b", "vai");
    expect(last(s).phase).toBe("votacao");
    s = vote("c", "nao");
    expect(last(s)).toMatchObject({ phase: "resolvido", result: "nao" });
  });

  it("empate ou ninguém votar: anula e devolve", () => {
    const s = confirm(confirm(ready(), "b", "vai"), "c", "nao");
    const none = syncBolsa(s, ctx(END + VOTE_MS));
    expect(last(none).phase).toBe("anulado");
    expect(Object.values(money(none))).toEqual([1000, 1000, 1000, 1000]);
    const p = last(s).id;
    const tie = act(act(s, "b", { type: "vote", p, side: "vai" }, END), "c", { type: "vote", p, side: "nao" }, END);
    expect(last(syncBolsa(tie, ctx(END + VOTE_MS))).phase).toBe("anulado");
  });
});

describe("ninguém confirma", () => {
  const late = END + JUDGE_MS;
  const base = () => syncBolsa(bet(add(room()), "b", "vai", 100), ctx(END));
  it("em 30 minutos, devolve tudo", () => {
    const s = syncBolsa(base(), ctx(late));
    expect(last(s).phase).toBe("anulado");
    expect(balanceOf(s, "b")).toBe(1000);
  });
  it("com uma confirmação só, vai a votação; e quem criou não decide sozinho nem ali", () => {
    const vote = (s: BolsaState, who: string) => syncBolsa(act(s, who, { type: "vote", p: last(s).id, side: "vai" }, late), ctx(late + VOTE_MS));
    const s = syncBolsa(confirm(base(), "a", "vai"), ctx(late));
    expect(last(s).phase).toBe("votacao");
    expect(last(vote(s, "a")).phase).toBe("anulado");
    expect(last(vote(s, "c")).phase).toBe("resolvido");
  });
});

describe("já aconteceu", () => {
  const warned = (now = T) => confirm(bet(add(room()), "b", "vai", 100), "b", "vai", now);

  it("fecha as apostas na hora e resolve com a segunda confirmação", () => {
    const s = warned();
    expect(last(s).phase).toBe("aviso");
    expect(() => bet(s, "c", "nao", 50)).toThrow(/fechadas/);
    expect(() => act(s, "b", { type: "sell", p: last(s).id, seen: 60 })).toThrow(/não dá mais/);
    expect(last(confirm(s, "c", "vai", T + 1)).phase).toBe("resolvido");
  });

  it("antes do prazo, uma pessoa só nunca resolve, nem em sala de 3", () => {
    const three = ["a", "b", "d"];
    const s = confirm(bet(add(room(three)), "b", "vai", 100, T, three), "b", "vai", T, three);
    expect(last(s).phase).toBe("aviso");
  });

  it("negado, reabre; e cada um só avisa uma vez", () => {
    const s = act(warned(), "c", { type: "deny", p: last(warned()).id });
    expect(last(s).phase).toBe("aberto");
    expect(() => confirm(s, "b", "vai", T)).toThrow(/já avisou/);
    expect(balanceOf(bet(s, "c", "nao", 50), "c")).toBe(950);
  });

  it("sem resposta em 3 minutos, reabre; no fim do prazo, vira uma das confirmações", () => {
    expect(last(syncBolsa(warned(), ctx(T + NOTICE_MS))).phase).toBe("aberto");
    const late = syncBolsa(warned(END - 1000), ctx(END));
    expect(last(late)).toMatchObject({ phase: "apuracao", confirms: { b: "vai" } });
    expect(last(confirm(late, "c", "vai", END)).phase).toBe("resolvido");
  });
});

describe("o alvo", () => {
  it("não aposta nem confirma, e vê só o texto, o prazo e o total", () => {
    const s = bet(bet(add(room()), "b", "vai", 200), "c", "nao", 50);
    expect(() => bet(s, "d", "nao", 50)).toThrow(/sobre você/);
    expect(() => confirm(s, "d", "nao")).toThrow(/sobre você/);
    const v = viewBolsa(s, "d");
    expect(v.palpites[0]).toMatchObject({ aboutMe: true, total: 250, chance: null, d: null, trades: [], max: 0 });
    expect(v.feed.map((e) => e.kind)).toEqual(["novo"]);
  });

  it("tira do ar com um toque: todos recebem de volta e nada diz quem foi", () => {
    const s = bet(bet(add(room()), "b", "vai", 200), "c", "nao", 50);
    expect(() => act(s, "b", { type: "withdraw", p: last(s).id })).toThrow(/Só quem é o assunto/);
    const off = act(s, "d", { type: "withdraw", p: last(s).id });
    expect(Object.values(money(off))).toEqual([1000, 1000, 1000, 1000]);
    // O acontecimento é igual ao de uma votação empatada.
    expect(Object.keys(off.feed.at(-1)!).sort()).toEqual(["at", "kind", "n", "p"]);
  });

  it("vale para quem é só citado na frase", () => {
    const s = add(room(), null, "a", "O Beto vai dormir no sofá?");
    expect(last(s).target).toEqual({ conta: "b", name: "Beto" });
  });

  it("que ainda não chegou vira alvo quando entra com o mesmo nome", () => {
    let s = bet(add(room(), { name: "eva" }), "b", "nao", 100);
    expect(last(s).target).toEqual({ conta: null, name: "eva" });
    s = openConta(s, "e", "Eva", T);
    expect(balanceOf(s, "e")).toBe(1000);
    expect(() => bet(s, "e", "vai", 50)).toThrow(/sobre você/);
    expect(balanceOf(act(s, "e", { type: "withdraw", p: last(s).id }), "b")).toBe(1000);
  });
});

describe("criar palpite", () => {
  it("confere texto, prazo, dinheiro de verdade e quantidade", () => {
    const s = room();
    const make = (text: string, closesAt = END, st = s) => act(st, "a", { type: "create", text, closesAt, target: null });
    expect(() => make("oi")).toThrow(/5 a 90/);
    expect(() => make("Vai valer R$ 10?")).toThrow(/dinheiro/);
    expect(() => make("Vai rolar um pix?")).toThrow(/dinheiro/);
    expect(() => make("Vai chover hoje?", T + 1000)).toThrow(/prazo/);
    const three = make("Terceiro palpite", END, make("Segundo palpite", END, make("Primeiro palpite")));
    expect(() => make("Quarto palpite", END, three)).toThrow(/Você já tem 3/);
    expect(() => act(three, "b", { type: "create", text: "primeiro PALPITE", closesAt: END, target: null })).toThrow(/já está no ar/);
  });
});

describe("quebrar e o Vale-Resenha", () => {
  const broke = () => {
    const s = room();
    return { ...s, ledger: [...s.ledger, { n: 999, at: T, conta: "b", v: -970, kind: "aposta" as const }] };
  };

  it("a turma escolhe o mico, a pessoa paga e outra confirma", () => {
    let s = broke();
    expect(viewBolsa(s, "b").broke).toBe(true);
    expect(() => act(s, "a", { type: "vale-ask" })).toThrow(/menos de 50/);
    s = act(s, "b", { type: "vale-ask" });
    const { options } = viewBolsa(s, "a").vales[0]!;
    expect(new Set(options).size).toBe(3);
    expect(() => act(s, "b", { type: "vale-vote", conta: "b", i: 0 })).toThrow(/a turma/);
    s = act(act(act(s, "a", { type: "vale-vote", conta: "b", i: 2 }), "c", { type: "vale-vote", conta: "b", i: 2 }), "d", { type: "vale-vote", conta: "b", i: 0 });
    expect(viewBolsa(s, "b").vales[0]).toMatchObject({ phase: "decide", mico: options[2] });
    s = act(s, "b", { type: "vale-answer", ok: true });
    expect(() => act(s, "b", { type: "vale-paid", conta: "b" })).toThrow(/Outra pessoa/);
    s = act(s, "a", { type: "vale-paid", conta: "b" });
    expect(balanceOf(s, "b")).toBe(230);
    expect(() => act(s, "c", { type: "vale-paid", conta: "b" })).toThrow(/já foi resolvido/);
  });

  it("quem recusa fica só assistindo, e pode pedir de novo", () => {
    let s = syncBolsa(act(broke(), "b", { type: "vale-ask" }), ctx(T + VOTE_MS));
    s = act(s, "b", { type: "vale-answer", ok: false });
    expect(() => bet(add(s), "b", "vai", 10)).toThrow(/só assistindo/);
    expect(act(s, "b", { type: "vale-ask" }).vales.b!.phase).toBe("voto");
  });

  it("quem tem aposta no ar ainda não quebrou", () => {
    const s = bet(add(broke()), "b", "vai", 15);
    expect(() => act(s, "b", { type: "vale-ask" })).toThrow(/nada apostado/);
  });
});

describe("segredo", () => {
  it("durante o pregão, ninguém consegue saber quem apostou", () => {
    const s = bet(bet(add(room()), "b", "vai", 200), "c", "nao", 70);
    const v = viewBolsa(s, "a");
    expect(v.palpites[0]!.trades.map((t) => t.conta)).toEqual([null, null]);
    expect(v.ranking.every((r) => r.balance === 1000)).toBe(true);
    expect(v.extrato.every((m) => m.conta === "a")).toBe(true);
    expect(v.feed.filter((e) => e.kind === "aposta")).toEqual([expect.not.objectContaining({ conta: expect.anything() }), expect.not.objectContaining({ conta: expect.anything() })]);
    // Trocar quem apostou não muda nada do que a Ana recebe.
    const swapped = bet(bet(add(room()), "c", "vai", 200), "b", "nao", 70);
    expect(JSON.stringify(viewBolsa(swapped, "a"))).toBe(JSON.stringify(v));
    expect(viewBolsa(s, "b").palpites[0]!.trades.map((t) => t.conta)).toEqual(["b", null]);
  });

  it("depois do resultado, as máscaras caem", () => {
    const s = confirm(confirm(bet(bet(add(room()), "b", "vai", 200), "c", "nao", 70), "a", "vai"), "b", "vai");
    const v = viewBolsa(s, "d");
    expect(v.palpites[0]!.trades.map((t) => t.conta)).toEqual(["b", "c"]);
    expect(v.ranking[0]).toMatchObject({ conta: "b" });
  });
});

describe("extrato e fim", () => {
  it("o pódio traz mais rico, zebra e quem errou com convicção; o que está no ar é devolvido", () => {
    let s = bet(bet(add(room()), "b", "vai", 400), "c", "nao", 60);
    s = confirm(confirm(s, "a", "nao"), "c", "nao");
    s = act(s, "a", { type: "create", text: "Vai chover hoje?", closesAt: END * 2, target: null }, END);
    s = bet(s, "a", "vai", 500, END);
    const r = finishBolsa(s, END);
    expect(r.rows[0]).toMatchObject({ name: "Caio" });
    expect(r.rows.find((x) => x.conta === "a")!.balance).toBe(1000);
    expect(r.zebra).toMatchObject({ name: "Caio" });
    expect(r.zebra!.chance).toBeLessThan(20);
    expect(r.blunder).toMatchObject({ name: "Beto", lost: 400 });
  });

  it("em noites sorteadas, o saldo bate com o extrato, nunca fica negativo e sobrevive ao resumo", () => {
    let folded = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const rng = seeded(seed);
      let s = room();
      let now = T;
      const shadow: Record<string, number> = { a: 1000, b: 1000, c: 1000, d: 1000 };
      const seen = new Set(s.ledger.map((m) => m.n));
      const run = (f: () => BolsaState) => {
        try {
          s = f();
        } catch {
          return; // regra recusou: faz parte
        }
        for (const m of s.ledger) {
          if (seen.has(m.n)) continue;
          seen.add(m.n);
          if (m.kind === "subtotal") folded++;
          else shadow[m.conta]! += m.v;
        }
        // Nenhuma linha se perde, nem quando o extrato é resumido.
        expect(money(s)).toEqual(shadow);
        for (const c of "abcd") expect(balanceOf(s, c)).toBeGreaterThanOrEqual(0);
      };
      for (let i = 0; i < 4000; i++) {
        now += Math.floor(rng() * 20_000);
        const who = "abcd"[Math.floor(rng() * 4)]!;
        const open = s.palpites.filter((p) => !isClosed(p));
        const p = open[Math.floor(rng() * open.length)];
        const side = rng() < 0.5 ? "vai" : "nao";
        run(() => syncBolsa(s, ctx(now)));
        const k = rng();
        if (!p || k < 0.08) run(() => act(s, who, { type: "create", text: `Palpite número ${i}`, closesAt: now + 70_000 + Math.floor(rng() * 400_000), target: rng() < 0.4 ? { conta: "abcd"[Math.floor(rng() * 4)]! } : null }, now));
        else if (k < 0.68) run(() => act(s, who, { type: "bet", p: p.id, side, amount: 10 + Math.floor(rng() * 60), seen: 100 }, now));
        else if (k < 0.78) run(() => act(s, who, { type: "sell", p: p.id, seen: 0 }, now));
        else if (k < 0.92) run(() => act(s, who, { type: "confirm", p: p.id, result: side }, now));
        else if (k < 0.96) run(() => act(s, who, { type: "vote", p: p.id, side }, now));
        else if (k < 0.98) run(() => act(s, who, { type: "withdraw", p: p.id }, now));
        else run(() => act(s, who, { type: "vale-ask" }, now));
      }
      expect(s.ledger.length).toBeLessThan(900);
      expect(JSON.stringify(s).length).toBeLessThan(150_000);
      expect(Object.values(s.contas).length).toBe(4);
      expect(publicBalance(s, "a")).toBeTypeOf("number");
    }
    expect(folded).toBeGreaterThan(0);
  });
});

describe("conteúdo", () => {
  const all = [...BOLSA_ABOUT, ...BOLSA_GENERAL, ...TURMA_ABOUT, ...TURMA_GENERAL];
  it("os modelos cabem, não se repetem e fogem dos assuntos proibidos", () => {
    expect(all.length).toBeGreaterThanOrEqual(80);
    expect(new Set(all.map((x) => x.text)).size).toBe(all.length);
    expect(new Set(all.map((x) => x.id)).size).toBe(all.length);
    for (const x of all) {
      expect(fillTemplate(x.text, "N".repeat(24)).length, x.text).toBeLessThanOrEqual(90);
      expect(x.text, x.text).not.toMatch(/R\$|pix|dinheiro|dívida|salário|gord|magr|peso|corpo|doen|remédio|médic|trai|chifre|sexo|transar|beij|pegar algu|nude/i);
    }
    expect([...BOLSA_ABOUT, ...TURMA_ABOUT].every((x) => x.text.includes("[Nome]"))).toBe(true);
  });

  it("toda manchete tem texto e nenhuma fala em dinheiro ou jargão", () => {
    const p = { text: "O Léo vai atrasar?", who: "Léo", d: 0 };
    const kinds = ["novo", "aposta", "fora", "virada", "aviso", "reabriu", "apuracao", "votacao", "resultado", "anulado", "vale-pedido", "vale-pago"] as const;
    for (let n = 0; n < 24; n++) {
      const lines = [...kinds.map((kind) => headline({ n, at: 0, kind, p: 1, side: "nao", amount: n * 20 }, p, "Ana")), filler(p, n), filler(null, n)];
      for (const l of lines) {
        expect(l.length).toBeGreaterThan(5);
        expect(l).not.toMatch(/R\$|LMSR|cotas?\b|liquidez|undefined|\[Nome\]/i);
      }
    }
  });
});

describe("quem ganha a próxima?", () => {
  const all = ["a", "b", "c", "d"];
  const of = (s: BolsaState, conta: string) => s.palpites.findLast((p) => p.auto !== undefined && p.target!.conta === conta)!;
  const on = (s: BolsaState, who: string, about: string, side: "vai" | "nao", amount: number, now = T) => act(s, who, { type: "bet", p: of(s, about).id, side, amount, seen: 100 }, now);
  const open = (contas = all) => openNext(room(), "a", contas, T);

  it("abre um palpite por pessoa, uma vez só, e aceita quem chega depois", () => {
    const s = open(["a", "b", "c"]);
    expect(s.palpites.map((p) => p.text)).toEqual(["Ana ganha a próxima?", "Beto ganha a próxima?", "Caio ganha a próxima?"]);
    expect(openNext(s, "b", ["a", "b", "c"], T)).toBe(s);
    expect(openNext(s, "b", all, T).palpites).toHaveLength(4);
    expect(s.feed.map((e) => e.kind)).toEqual(["proxima"]);
  });

  it("ninguém aposta em si mesmo, nem decide no lugar do placar", () => {
    const s = open();
    expect(() => on(s, "a", "a", "vai", 50)).toThrow(/sobre você/);
    expect(() => act(s, "b", { type: "confirm", p: of(s, "a").id, result: "vai" })).toThrow(/pelo placar/);
    expect(viewBolsa(s, "a").palpites.find((p) => p.aboutMe)!.chance).toBeNull();
  });

  it("não conta no limite de palpites abertos", () => {
    let s = openNext([..."efghij"].reduce((r, id) => openConta(r, id, `Nome ${id}`, T), room()), "a", [...all, ..."efghij"], T);
    s = add(s, null, "a", "Vai chover hoje?");
    expect(s.palpites).toHaveLength(11);
  });

  it("tranca quando a partida começa e paga pelo placar; empate vale para os dois", () => {
    let s = on(on(on(open(), "c", "a", "vai", 100), "d", "b", "vai", 100), "a", "c", "vai", 100);
    s = lockNext(s, all, T);
    expect(() => on(s, "c", "a", "vai", 10)).toThrow(/fechadas/);
    expect(() => act(s, "c", { type: "sell", p: of(s, "a").id, seen: 0 })).toThrow(/pular fora/);
    s = settleNext(s, ["a", "b"], all, T);
    expect(money(s)).toEqual({ a: 900, b: 1000, c: 1074, d: 1074 });
    expect(s.palpites.map((p) => p.target!.name)).toEqual(["Ana", "Beto", "Caio"]);
    expect(s.feed.at(-1)!.kind).toBe("placar");
  });

  it("partida abandonada devolve tudo, até de quem pulou fora perdendo", () => {
    let s = on(on(open(), "c", "a", "vai", 100), "d", "a", "nao", 200);
    s = act(s, "c", { type: "sell", p: of(s, "a").id, seen: 0 });
    s = settleNext(lockNext(s, all, T), [], all, T);
    expect(money(s)).toEqual({ a: 1000, b: 1000, c: 1000, d: 1000 });
    expect(s.feed.at(-1)!.kind).toBe("anulado");
  });

  it("quem ficou na plateia ou saiu no meio tem o palpite devolvido", () => {
    let s = on(on(on(open(), "c", "a", "vai", 100), "c", "b", "vai", 100), "a", "d", "nao", 100);
    s = lockNext(s, ["a", "b", "c"], T);
    expect(money(s).a).toBe(1000);
    s = settleNext(s, ["a"], ["a", "c"], T);
    expect(money(s).c).toBe(1074);
  });

  it("não acumula grupos antigos, e o saldo segue batendo com o extrato", () => {
    let s = room();
    for (let i = 0; i < 30; i++) {
      s = on(openNext(s, "a", all, T + i), "b", "a", "nao", 10, T + i);
      s = settleNext(lockNext(s, all, T + i), [i % 2 ? "a" : "c"], all, T + i);
    }
    expect(s.palpites.length).toBeLessThanOrEqual(2);
    expect(money(s).b).toBe(s.ledger.filter((m) => m.conta === "b").reduce((t, m) => t + m.v, 0));
  });
});
