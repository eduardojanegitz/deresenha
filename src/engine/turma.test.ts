import { describe, expect, it } from "vitest";
import { TURMA_MICOS } from "@/content/bolsa-turma";
import { balanceOf, isClosed, type BolsaAction } from "./bolsa";
import { chanceOf } from "./bolsa-preco";
import { seeded } from "./core";
import { createTurma, GONE, joinTurma, MESADA, nextMonday, reduceTurma, seasonAt, syncTurma, turmaDueAt, TURMA_MAX, viewTurma, type TurmaAction, type TurmaCtx, type TurmaState } from "./turma";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** Data e hora de Brasília. */
const at = (text: string) => Date.parse(`${text}-03:00`);
const ctx = (now: number): TurmaCtx => ({ now, rng: seeded(now), micos: ["m1", "m2", "m3"] });
const person = (id: string, nickname: string) => ({ id, nickname, piece: "pino" as const, accessory: null });
/** Quinta-feira, dia 7 de janeiro de 2027. */
const T = at("2027-01-07T12:00:00");
const NAMES: Record<string, string> = { a: "Ana", b: "Beto", c: "Caio", d: "Duda", e: "Eva" };
const turma = (ids = ["a", "b", "c", "d"], now = T) => ids.slice(1).reduce((s, id, i) => joinTurma(s, person(id, NAMES[id]!), now + i + 1), createTurma("Os de sempre", person(ids[0]!, NAMES[ids[0]!]!), now));
const act = (s: TurmaState, who: string, a: TurmaAction, now = T) => reduceTurma(s, who, a, ctx(now));
const play = (s: TurmaState, who: string, action: Extract<TurmaAction, { type: "bolsa" }>["action"], now = T) => act(s, who, { type: "bolsa", action }, now);
const add = (s: TurmaState, target: string | null = "d", by = "a", now = T, closesAt = now + 2 * DAY, text = "Vai furar o rolê?") => play(s, by, { type: "create", text, closesAt, target: target ? { conta: target } : null }, now);
const last = (s: TurmaState) => s.bolsa.palpites.at(-1)!;
const bet = (s: TurmaState, who: string, side: "vai" | "nao", amount: number, now = T) => play(s, who, { type: "bet", p: last(s).id, side, amount, seen: chanceOf(last(s).d, side) }, now);
const confirm = (s: TurmaState, who: string, result: "vai" | "nao", now: number) => play(s, who, { type: "confirm", p: last(s).id, result }, now);
const money = (s: TurmaState) => Object.fromEntries(Object.keys(s.bolsa.contas).map((c) => [c, balanceOf(s.bolsa, c)]));

describe("calendário", () => {
  it("a temporada é o mês de Brasília, e o último dia é só para fechar as contas", () => {
    const s = seasonAt(at("2027-01-31T23:59:59"));
    expect(s).toEqual({ key: "2027-01", start: at("2027-01-01T00:00:00"), betsEnd: at("2027-01-31T00:00:00"), end: at("2027-02-01T00:00:00") });
    // Em Londres já é fevereiro; aqui ainda não.
    expect(new Date(at("2027-01-31T23:59:59")).getUTCMonth()).toBe(1);
    expect(seasonAt(at("2027-02-01T00:00:00")).key).toBe("2027-02");
  });

  it("vira o ano e acerta fevereiro de ano bissexto", () => {
    expect(seasonAt(at("2026-12-31T22:00:00"))).toMatchObject({ key: "2026-12", end: at("2027-01-01T00:00:00") });
    expect(seasonAt(at("2028-02-10T10:00:00")).betsEnd).toBe(at("2028-02-29T00:00:00"));
  });

  it("turma que nasce a menos de 10 dias do fim emenda o mês seguinte, até na virada do ano", () => {
    expect(seasonAt(at("2027-01-21T10:00:00"), true)).toMatchObject({ key: "2027-01", start: at("2027-01-21T10:00:00") });
    expect(seasonAt(at("2026-12-25T10:00:00"), true)).toMatchObject({ key: "2027-01", start: at("2026-12-25T10:00:00"), end: at("2027-02-01T00:00:00") });
  });

  it("a próxima segunda é sempre depois, mesmo numa segunda", () => {
    expect(nextMonday(at("2027-01-07T12:00:00"))).toBe(at("2027-01-11T00:00:00"));
    expect(nextMonday(at("2027-01-10T23:59:59"))).toBe(at("2027-01-11T00:00:00"));
    expect(nextMonday(at("2027-01-11T00:00:00"))).toBe(at("2027-01-18T00:00:00"));
  });
});

describe("mesada", () => {
  it("cai toda segunda, uma vez só, igual para todos", () => {
    let s = turma();
    expect(syncTurma(s, ctx(at("2027-01-10T23:59:59")))).toBe(s);
    s = syncTurma(s, ctx(at("2027-01-11T00:00:00")));
    expect(money(s)).toEqual({ a: 1200, b: 1200, c: 1200, d: 1200 });
    expect(syncTurma(s, ctx(at("2027-01-17T12:00:00")))).toBe(s);
    // Duas semanas sem ninguém abrir: chegam as duas, cada uma com a sua data no extrato.
    s = syncTurma(s, ctx(at("2027-01-26T12:00:00")));
    expect(money(s).a).toBe(1000 + 3 * MESADA);
    expect(s.bolsa.ledger.filter((m) => m.conta === "a" && m.kind === "mesada").map((m) => m.at)).toEqual([at("2027-01-11T00:00:00"), at("2027-01-18T00:00:00"), at("2027-01-25T00:00:00")]);
  });

  it("quem entra no meio recebe as que já saíram", () => {
    const now = at("2027-01-19T12:00:00");
    const s = joinTurma(syncTurma(turma(), ctx(now)), person("e", "Eva"), now);
    expect(money(s).e).toBe(1400);
    expect(viewTurma(s, "e", now).start).toBe(1400);
  });

  it("tira quem quebrou da plateia: a pessoa já pode apostar de novo", () => {
    let s = turma();
    s = { ...s, bolsa: { ...s.bolsa, ledger: [...s.bolsa.ledger, { n: 999, at: T, conta: "b", v: -990, kind: "aposta" }] } };
    s = play(s, "b", { type: "vale-ask" });
    s = syncTurma(s, ctx(T + DAY));
    s = play(s, "b", { type: "vale-answer", ok: false }, T + DAY);
    const monday = at("2027-01-11T09:00:00");
    expect(() => bet(add(s, "d", "a", T + DAY), "b", "vai", 10, T + DAY)).toThrow(/só assistindo/);
    expect(money(bet(add(s, "d", "a", monday), "b", "vai", 50, monday)).b).toBe(160);
  });
});

describe("palpites da turma", () => {
  it("precisa de 3 pessoas, e o prazo vai de 1 hora até o começo do último dia", () => {
    expect(() => add(turma(["a", "b"]), "b")).toThrow(/pelo menos 3/);
    expect(() => add(turma(), "d", "a", T, T + 30 * 60_000)).toThrow(/1 hora/);
    expect(() => add(turma(), "d", "a", T, at("2027-01-31T00:00:01"))).toThrow(/penúltimo dia/);
    expect(last(add(turma(), "d", "a", T, at("2027-01-31T00:00:00"))).phase).toBe("aberto");
    expect(() => add(turma(), "d", "a", at("2027-01-31T10:00:00"))).toThrow(/fechando as contas/);
  });

  it("no último dia não se aposta, mas ainda se confirma", () => {
    const now = at("2027-01-31T10:00:00");
    let s = bet(add(turma(), "d", "a", T, at("2027-01-31T00:00:00")), "b", "vai", 100);
    expect(() => bet(s, "c", "vai", 50, now)).toThrow(/fechadas/);
    s = confirm(confirm(s, "a", "vai", now), "c", "vai", now);
    expect(last(s)).toMatchObject({ phase: "resolvido", result: "vai" });
    expect(viewTurma(s, "a", now).closing).toBe(true);
  });

  it("os relógios são lentos: aviso 24 h, confirmação 48 h, votação 24 h", () => {
    const end = T + 2 * DAY;
    const open = bet(add(turma()), "b", "vai", 100);
    const warned = confirm(open, "c", "vai", T + HOUR);
    expect(last(syncTurma(warned, ctx(T + 24 * HOUR))).phase).toBe("aviso");
    expect(last(syncTurma(warned, ctx(T + 25 * HOUR))).phase).toBe("aberto");
    const fight = confirm(confirm(open, "a", "vai", end), "c", "nao", end + 40 * HOUR);
    expect(last(fight)).toMatchObject({ phase: "votacao", until: end + 64 * HOUR });
    const judged = syncTurma(open, ctx(end));
    expect(last(syncTurma(judged, ctx(end + 47 * HOUR))).phase).toBe("apuracao");
    expect(last(syncTurma(judged, ctx(end + 48 * HOUR))).phase).toBe("anulado");
  });

  it("a turma parada além do prazo ainda ganha as 48 h para responder", () => {
    const s = syncTurma(bet(add(turma()), "b", "vai", 100), ctx(T + 10 * DAY));
    expect(last(s)).toMatchObject({ phase: "apuracao", until: T + 12 * DAY });
  });
});

describe("virada da temporada", () => {
  const FEB = at("2027-02-01T00:00:00");
  const won = () => {
    const end = T + 2 * DAY;
    const s = bet(bet(add(turma()), "b", "vai", 100), "c", "nao", 100);
    return confirm(confirm(s, "a", "nao", end), "c", "nao", end);
  };

  it("coroa o mais rico, guarda na galeria e zera todo mundo", () => {
    const s = syncTurma(won(), ctx(FEB));
    expect(s.gallery).toHaveLength(1);
    expect(s.gallery[0]).toMatchObject({ key: "2027-01", winners: [{ conta: "c", name: "Caio", piece: "pino" }], zebra: { name: "Caio" } });
    expect(s.last!.rows[0]).toMatchObject({ conta: "c" });
    expect(s.last!.blunder).toMatchObject({ name: "Beto", lost: 100 });
    expect(s.season.key).toBe("2027-02");
    expect(money(s)).toEqual({ a: 1000, b: 1000, c: 1000, d: 1000 });
    expect(syncTurma(s, ctx(FEB + HOUR))).toBe(s);
  });

  it("o campeão usa a coroa só na temporada seguinte, e mês em branco não coroa ninguém", () => {
    expect(viewTurma(won(), "a", T + 3 * DAY)).toMatchObject({ crowned: [], first: true });
    let s = syncTurma(won(), ctx(FEB));
    expect(viewTurma(s, "a", FEB)).toMatchObject({ crowned: ["c"], first: false });
    // Saiu da turma: a coroa vai junto.
    expect(viewTurma(act(s, "c", { type: "leave" }, FEB + HOUR), "a", FEB + HOUR).crowned).toEqual([]);
    // Fevereiro sem nenhuma aposta: a galeria fica igual e ninguém segue de coroa.
    const MAR = at("2027-03-01T00:00:00");
    s = syncTurma(s, ctx(MAR));
    expect(s.gallery).toHaveLength(1);
    expect(viewTurma(s, "a", MAR).crowned).toEqual([]);
  });

  it("o que ficou sem resposta é devolvido antes de contar quem ganhou", () => {
    const s = bet(add(turma(), "d", "a", T, at("2027-01-31T00:00:00")), "b", "vai", 300);
    const next = syncTurma(s, ctx(FEB));
    expect(next.gallery).toEqual([]);
    expect(next.last).toBeNull();
  });

  it("votação que venceu no último dia ainda conta, mesmo que ninguém abra antes da virada", () => {
    let s = bet(add(turma(), "d", "a", T, at("2027-01-30T00:00:00")), "b", "vai", 100);
    s = confirm(confirm(s, "a", "nao", at("2027-01-30T01:00:00")), "b", "vai", at("2027-01-30T02:00:00"));
    s = play(play(s, "c", { type: "vote", p: last(s).id, side: "vai" }, at("2027-01-30T03:00:00")), "b", { type: "vote", p: last(s).id, side: "vai" }, at("2027-01-30T03:00:00"));
    expect(syncTurma(s, ctx(FEB + 5 * DAY)).gallery[0]!.winners.map((w) => w.name)).toEqual(["Beto"]);
  });

  it("turma parada por meses acerta tudo numa visita só", () => {
    const now = at("2027-04-14T12:00:00");
    const s = syncTurma(won(), ctx(now));
    expect(s.gallery.map((c) => c.key)).toEqual(["2027-01"]);
    expect(s.season.key).toBe("2027-04");
    // Segundas de abril até o dia 14: 5 e 12.
    expect(money(s)).toEqual({ a: 1400, b: 1400, c: 1400, d: 1400 });
    expect(syncTurma(s, ctx(now))).toBe(s);
  });

  it("empate no primeiro lugar coroa os dois", () => {
    let s = turma();
    s = { ...s, bolsa: { ...s.bolsa, ledger: [...s.bolsa.ledger, ...["a", "b"].map((conta, i) => ({ n: 900 + i, at: T, conta, v: 50, kind: "vale" as const }))] } };
    expect(syncTurma(s, ctx(FEB)).gallery[0]!.winners.map((w) => w.name)).toEqual(["Ana", "Beto"]);
  });

  it("a hora marcada é sempre a do próximo acontecimento", () => {
    const s = turma();
    expect(turmaDueAt(s)).toBe(at("2027-01-11T00:00:00"));
    expect(turmaDueAt(add(s))).toBe(T + 2 * DAY);
    expect(turmaDueAt(syncTurma(s, ctx(at("2027-01-26T12:00:00"))))).toBe(FEB);
    // Antes dela, nada muda; nela, muda.
    for (const x of [s, add(s), won()]) {
      expect(syncTurma(x, ctx(turmaDueAt(x) - 1))).toBe(x);
      expect(syncTurma(x, ctx(turmaDueAt(x)))).not.toBe(x);
    }
  });
});

describe("quem é da turma", () => {
  it("apelido não se repete e a turma tem limite", () => {
    expect(() => joinTurma(turma(), person("x", " ana "), T)).toThrow(/Já tem alguém chamado Ana/);
    let s = createTurma("Lotada", person("p0", "P0"), T);
    for (let i = 1; i < TURMA_MAX; i++) s = joinTurma(s, person(`p${i}`, `P${i}`), T);
    expect(() => joinTurma(s, person("x", "Sobrou"), T)).toThrow(/cheia/);
  });

  it("só quem cuida muda o nome, tira gente e refaz o link dos outros; a turma fica sabendo", () => {
    const s = turma();
    for (const a of [{ type: "rename", name: "Outra" }, { type: "remove", person: "c" }, { type: "link-made", person: "c" }, { type: "invite-made" }] as TurmaAction[]) expect(() => act(s, "b", a)).toThrow(/Só quem cuida/);
    expect(act(s, "a", { type: "link-made", person: "c" }).log.at(-1)).toMatchObject({ kind: "link", person: "c" });
    // Refazer o próprio link não é notícia.
    expect(act(s, "b", { type: "link-made", person: "b" }).log).toEqual(s.log);
    expect(act(s, "a", { type: "remove", person: "c" }).people.map((p) => p.id)).toEqual(["a", "b", "d"]);
    expect(() => act(act(s, "a", { type: "remove", person: "c" }), "c", { type: "leave" })).toThrow(/não está mais/);
  });

  it("se quem cuida sai, passa para quem está há mais tempo", () => {
    const s = act(turma(), "a", { type: "leave" });
    expect(s.owner).toBe("b");
    expect(s.log.at(-1)).toMatchObject({ kind: "dono", person: "b" });
    expect(act(createTurma("Só eu", person("a", "Ana"), T), "a", { type: "leave" }).people).toEqual([]);
  });

  it("trocar o apelido não deixa pegar o de outra pessoa", () => {
    expect(() => act(turma(), "a", { type: "profile", nickname: "BETO", piece: "pino", accessory: null })).toThrow(/Já tem alguém/);
    const s = act(turma(), "a", { type: "profile", nickname: "Aninha", piece: "estrela", accessory: "laco" });
    expect(s.people[0]).toMatchObject({ nickname: "Aninha", piece: "estrela" });
    expect(viewTurma(s, "b", T).bolsa.ranking.map((r) => r.name)).toContain("Aninha");
  });
});

describe("sair apaga tudo", () => {
  it("quem é o assunto: o palpite some e todos recebem de volta", () => {
    const s = act(bet(bet(add(turma()), "b", "vai", 100), "c", "nao", 200), "d", { type: "leave" });
    expect(s.bolsa.palpites).toEqual([]);
    expect(money(s)).toEqual({ a: 1000, b: 1000, c: 1000 });
  });

  it("quem apostou: a aposta sai, a dos outros continua e a cotação não pula", () => {
    const before = bet(bet(add(turma(["a", "b", "c", "d", "e"])), "b", "vai", 100), "c", "nao", 50);
    const s = act(before, "b", { type: "leave" });
    expect(last(s).d).toBe(last(before).d);
    expect(Object.keys(last(s).pos)).toEqual(["c"]);
    expect(viewTurma(s, "c", T).bolsa.palpites[0]!.trades).toHaveLength(1);
  });

  it("aviso que era só dela reabre as apostas", () => {
    expect(last(act(confirm(add(turma()), "b", "vai", T), "b", { type: "leave" }))).toMatchObject({ phase: "aberto", until: null, noticed: [] });
  });

  it("não sobra nome, conta nem frase sobre a pessoa, nem na galeria", () => {
    const end = T + 2 * DAY;
    let s = bet(bet(add(turma(), "d", "c", T, end, "O Caio vai atrasar?"), "b", "vai", 100), "a", "nao", 100);
    s = confirm(confirm(s, "a", "nao", end), "b", "nao", end);
    s = add(s, "b", "c", end, end + DAY, "Vai mudar o corte de cabelo?");
    s = bet(s, "c", "vai", 400, end);
    s = confirm(confirm(s, "a", "vai", end + DAY), "d", "vai", end + DAY);
    s = syncTurma(s, ctx(at("2027-02-02T00:00:00")));
    expect(s.gallery[0]!.winners[0]!.name).toBe("Caio");
    s = act(add(s, "a", "c", at("2027-02-03T00:00:00")), "c", { type: "leave" }, at("2027-02-03T01:00:00"));
    const all = JSON.stringify(s);
    expect(all).not.toMatch(/Caio/i);
    expect(all).not.toContain('"c"');
    expect(s.gallery[0]!.winners[0]!.name).toBe(GONE);
  });
});

describe("segredo", () => {
  it("ninguém descobre quem apostou, e o alvo não vê a cotação", () => {
    const s = bet(add(turma()), "b", "vai", 200);
    const seen = viewTurma(s, "c", T);
    expect(seen.bolsa.palpites[0]!.trades[0]!.conta).toBeNull();
    expect(seen.bolsa.ranking.every((r) => r.balance === 1000)).toBe(true);
    // A mesada no meio do caminho também não entrega.
    const monday = at("2027-01-11T09:00:00");
    const long = bet(add(turma(), "d", "a", T, T + 9 * DAY), "b", "vai", 200);
    expect(viewTurma(syncTurma(long, ctx(monday)), "c", monday).bolsa.ranking.every((r) => r.balance === 1200)).toBe(true);
    const target = viewTurma(s, "d", T);
    expect(target.bolsa.palpites[0]).toMatchObject({ aboutMe: true, chance: null, trades: [], total: 200 });
    expect(JSON.stringify(target)).not.toContain('"aposta"');
  });
});

describe("temporadas sorteadas", () => {
  it("em meses de bagunça, saldo e extrato batem, ninguém fica devendo e a turma não trava", () => {
    let champions = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const rng = seeded(seed);
      const some = <X,>(list: readonly X[]) => list[Math.floor(rng() * list.length)]!;
      let s = turma(["a", "b", "c", "d", "e"]);
      let now = T;
      let extra = 0;
      for (let i = 0; i < 500; i++) {
        now += rng() * 9 * HOUR;
        const who = some(s.people).id;
        const live = s.bolsa.palpites.filter((x) => !isClosed(x));
        const p = live.length ? some(live) : null;
        const side = some(["vai", "nao"] as const);
        const bolsa: BolsaAction[] = p
          ? [
              { type: "bet", p: p.id, side, amount: 10 + Math.floor(rng() * 400), seen: 100 },
              { type: "sell", p: p.id, seen: 0 },
              { type: "confirm", p: p.id, result: side },
              { type: "confirm", p: p.id, result: "vai" },
              { type: "bet", p: p.id, side: "nao", amount: 50, seen: 100 },
              { type: "vote", p: p.id, side },
              { type: "withdraw", p: p.id },
              { type: "vale-ask" },
            ]
          : [];
        const roll = rng();
        const a: TurmaAction =
          roll < 0.2 || bolsa.length === 0
            ? { type: "bolsa", action: { type: "create", text: `Vai dar certo o número ${i}?`, closesAt: now + (1 + rng() * 6) * DAY, target: rng() < 0.6 ? { conta: some(s.people).id } : null } }
            : roll < 0.97
              ? { type: "bolsa", action: some(bolsa) as Exclude<BolsaAction, { type: "create" }> }
              : { type: "leave" };
        try {
          s = act(s, who, a, now);
        } catch (e) {
          if ((e as Error).name !== "RuleError") throw e;
          s = syncTurma(s, ctx(now));
        }
        if (s.people.length < 4) s = joinTurma(s, person(`x${++extra}`, `Extra ${extra}`), now);
        expect(Object.keys(s.bolsa.contas).sort()).toEqual(s.people.map((x) => x.id).sort());
        expect(s.people.some((x) => x.id === s.owner)).toBe(true);
        expect(now < s.season.end && turmaDueAt(s) > now).toBe(true);
        for (const x of s.people) {
          const v = viewTurma(s, x.id, now);
          expect(v.bolsa.balance).toBeGreaterThanOrEqual(0);
          expect(Number.isInteger(v.bolsa.balance)).toBe(true);
        }
        for (const x of s.bolsa.palpites) if (isClosed(x)) expect(x.until).toBeNull();
      }
      champions += s.gallery.length;
    }
    // O sorteio precisa mesmo chegar a ter campeões, senão não testa a virada.
    expect(champions).toBeGreaterThan(10);
  });
});

describe("conteúdo", () => {
  it("os micos dão para pagar de longe e não falam de dinheiro", () => {
    expect(new Set(TURMA_MICOS).size).toBe(TURMA_MICOS.length);
    expect(TURMA_MICOS.length).toBeGreaterThanOrEqual(12);
    for (const m of TURMA_MICOS) expect(m).not.toMatch(/r\$|pix|pagar|comprar|beber|dose/i);
  });
});
