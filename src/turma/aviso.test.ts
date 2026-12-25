import { describe, expect, it } from "vitest";
import { chanceOf } from "@/engine/bolsa-preco";
import { seeded } from "@/engine/core";
import { createTurma, joinTurma, reduceTurma, syncTurma, viewTurma, type TurmaAction, type TurmaState } from "@/engine/turma";
import { dayOf, newsSince, noticeText } from "./aviso";
import { resumoText, whatsappUrl } from "./resumo";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const at = (text: string) => Date.parse(`${text}-03:00`);
/** Quinta-feira, dia 7 de janeiro de 2027. */
const T = at("2027-01-07T12:00:00");
const ctx = (now: number) => ({ now, rng: seeded(now), micos: ["m1", "m2", "m3"] });
const person = (id: string, nickname: string) => ({ id, nickname, piece: "pino" as const, accessory: null });
const base = () => [["b", "Beto"], ["c", "Caio"], ["d", "Duda"]].reduce((s, [id, n], i) => joinTurma(s, person(id!, n!), T + i + 1), createTurma("Os de sempre", person("a", "Ana"), T));
const play = (s: TurmaState, who: string, action: Extract<TurmaAction, { type: "bolsa" }>["action"], now: number) => reduceTurma(s, who, { type: "bolsa", action }, ctx(now));
const NOW = T + HOUR;
const add = (s: TurmaState, text = "Vai furar o rolê?", now = NOW) => play(s, "a", { type: "create", text, closesAt: now + 2 * DAY, target: { conta: "d" } }, now);
const last = (s: TurmaState) => s.bolsa.palpites.at(-1)!;
const bet = (s: TurmaState, who: string, side: "vai" | "nao", now = NOW) => play(s, who, { type: "bet", p: last(s).id, side, amount: 100, seen: chanceOf(last(s).d, side) }, now);
const confirm = (s: TurmaState, who: string, now: number) => play(s, who, { type: "confirm", p: last(s).id, result: "vai" }, now);
const notice = (s: TurmaState, me: string, since: number, now = NOW + 1) => noticeText(viewTurma(syncTurma(s, ctx(now)), me, now), since);

describe("aviso do dia", () => {
  it("o dia e o começo das novidades seguem Brasília", () => {
    expect(dayOf(at("2026-12-31T23:30:00"))).toBe("2026-12-31");
    const seen = at("2027-01-07T12:00:00");
    expect(newsSince(seen, null)).toBe(seen);
    expect(newsSince(seen, "2027-01-06")).toBe(seen);
    expect(newsSince(seen, "2027-01-07")).toBe(at("2027-01-07T19:00:00"));
  });

  it("sem novidade ninguém é avisado", () => {
    expect(notice(base(), "b", T)).toBeNull();
    const s = add(base());
    expect(notice(s, "b", T)).toBe("Tem 1 palpite novo.");
    expect(notice(s, "b", NOW)).toBeNull();
    // Quem criou já sabe, e o alvo não é avisado de palpite sobre ele.
    expect(notice(s, "a", T)).toBeNull();
    expect(notice(s, "d", T)).toBeNull();
  });

  it("chama quem falta responder e conta o resultado, nunca para o alvo", () => {
    const open = bet(bet(add(base()), "a", "vai"), "b", "nao");
    const late = NOW + 2 * DAY + HOUR;
    expect(notice(open, "b", NOW, late)).toBe("1 palpite espera você dizer o que aconteceu.");
    expect(notice(open, "d", NOW, late)).toBeNull();
    const one = confirm(open, "a", late);
    expect(notice(one, "a", NOW, late + 1)).toBeNull();
    const done = confirm(one, "b", late + 1);
    expect(last(done).phase).toBe("resolvido");
    expect(notice(done, "c", NOW, late + 2)).toBe("Saiu 1 resultado.");
    expect(notice(done, "c", late + 1, late + 2)).toBeNull();
    expect(notice(done, "d", NOW, late + 2)).toBeNull();
  });

  it("a virada do mês avisa do pódio, sem dizer quem ganhou", () => {
    const late = NOW + 2 * DAY + HOUR;
    const done = confirm(confirm(bet(bet(add(base()), "a", "vai"), "b", "nao"), "a", late), "b", late + 1);
    const feb = at("2027-02-01T19:10:00");
    expect(notice(done, "c", late + 2, feb)).toBe("Acabou janeiro. Veja quem levou a coroa.");
  });

  it("nunca mostra nome, pergunta nem cotação", () => {
    const s = bet(bet(add(base()), "a", "vai"), "b", "nao");
    for (const now of [NOW + 1, NOW + 2 * DAY + HOUR, NOW + 5 * DAY, at("2027-02-01T19:00:00")])
      for (const me of ["a", "b", "c", "d"]) expect(notice(s, me, T, now) ?? "").not.toMatch(/%|rolê|Ana|Beto|Caio|Duda|resenhas/);
  });
});

describe("resumo para o grupo", () => {
  const url = "https://exemplo.test/turma/convite/ABC";
  it("turma sem apostas manda só o que existe", () => {
    expect(resumoText(viewTurma(base(), "a", NOW), NOW, url)).toBe(`*Os de sempre*, temporada de janeiro\n\n${url}`);
  });

  it("mostra placar, resultados e palpites abertos, sem cotação nem valor apostado", () => {
    const late = NOW + 2 * DAY + HOUR;
    let s = confirm(confirm(bet(bet(add(base()), "a", "vai"), "b", "nao"), "a", late), "b", late + 1);
    for (const t of ["Vai chover no rolê?", "O bar vai lotar?", "O jogo vai atrasar?", "A pizza vai queimar?"]) s = play(s, t[0] === "A" ? "b" : "a", { type: "create", text: t, closesAt: late + 2 * DAY, target: null }, late + 2);
    const text = resumoText(viewTurma(s, "a", late + 3), late + 3, url);
    expect(text).toContain("1º Ana,");
    expect(text).toContain("Vai furar o rolê? Aconteceu.");
    expect(text).toContain("e mais 1");
    expect(text.endsWith(url)).toBe(true);
    expect(text).not.toMatch(/%|chance|apostad/i);
    expect(whatsappUrl("a & b")).toBe("https://wa.me/?text=a%20%26%20b");
  });
});
