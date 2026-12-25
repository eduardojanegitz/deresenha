import { describe, expect, it } from "vitest";
import { seasonAt } from "@/engine/turma";
import { closesText, leftText, whenText } from "@/games/bolsa/util";
import { scrub } from "@/usage/errors";
import { checkPrazo, dateLimits, dateToPrazo, prazosDaTurma, seasonText } from "./prazos";

const at = (m: number, d: number, h = 12, min = 0) => new Date(2027, m - 1, d, h, min).getTime();
/** Fim das apostas no relógio de quem roda o teste, para não depender do fuso da máquina. */
const betsEnd = at(1, 31, 0);
const ids = (now: number) => prazosDaTurma(now, betsEnd).map((p) => p.id);

describe("prazos da turma", () => {
  it("meio do mês: hoje, amanhã, domingo e uma semana", () => {
    expect(ids(at(1, 13))).toEqual(["hoje", "amanha", "domingo", "semana"]);
    expect(ids(at(1, 16)), "sábado: domingo já é amanhã").toEqual(["hoje", "amanha", "semana"]);
  });
  it("tarde da noite, hoje não cabe mais", () => {
    expect(ids(at(1, 13, 23, 30))[0]).toBe("amanha");
  });
  it("perto do fim, só o que cabe na temporada", () => {
    expect(ids(at(1, 28))).toEqual(["hoje", "amanha", "fim"]);
    expect(ids(at(1, 30, 22, 0)), "sem repetir o mesmo minuto").toEqual(["hoje"]);
    expect(ids(at(1, 31, 10))).toEqual([]);
  });
  it("todo prazo oferecido passa na conferência, em qualquer hora do mês", () => {
    for (let now = at(1, 1, 0); now < betsEnd; now += 47 * 60_000) for (const p of prazosDaTurma(now, betsEnd)) expect(checkPrazo(p.at(now), now, betsEnd)).toBeNull();
  });
  it("escolher o dia", () => {
    expect(dateToPrazo("2027-01-20", betsEnd)).toBe(at(1, 20, 23, 59));
    expect(dateToPrazo("", betsEnd)).toBeNull();
    expect(dateLimits(at(1, 13), betsEnd)).toEqual({ min: "2027-01-13", max: "2027-01-30" });
    expect(checkPrazo(dateToPrazo("2027-01-31", betsEnd)!, at(1, 13), betsEnd)).toContain("30 de janeiro");
    expect(checkPrazo(dateToPrazo("2027-01-12", betsEnd)!, at(1, 13), betsEnd)).toContain("em cima");
  });
  it("o texto da temporada", () => {
    const s = seasonAt(Date.UTC(2027, 0, 13, 15));
    expect(seasonText(s, Date.UTC(2027, 0, 13, 15))).toBe("Temporada de janeiro, faltam 19 dias");
    expect(seasonText(s, s.betsEnd)).toBe("Último dia da temporada de janeiro");
  });
});

describe("datas na tela", () => {
  const now = at(1, 13, 12); // quarta-feira
  it("dizem o dia só quando não é hoje", () => {
    expect(closesText(now + 40_000, now)).toBe("fecha em 40 s");
    expect(closesText(at(1, 13, 23, 59), now)).toBe("fecha às 23:59");
    expect(closesText(at(1, 14, 23, 59), now)).toBe("fecha amanhã às 23:59");
    expect(closesText(at(1, 17, 23, 59), now)).toBe("fecha domingo às 23:59");
    expect(whenText(at(1, 18, 9), now)).toBe("segunda às 09:00");
    expect(whenText(at(1, 30, 23, 59), now)).toBe("30 de janeiro às 23:59");
  });
  it("e quanto falta, na medida certa", () => {
    expect([30_000, 12 * 60_000, 23.4 * 3_600_000, -5].map(leftText)).toEqual(["30 s", "12 min", "23 h", "0 s"]);
  });
});

it("o convite e a turma nunca vão para o registro de erros", () => {
  expect(scrub("/turma/convite/ABCDE23456", 120)).toBe("/turma/convite/[código]");
  expect(scrub("GET /api/turmas/convite/ABCDE23456 500", 120)).not.toContain("ABCDE");
  expect(scrub("/turma/7b0c1c1e-7d0c-4a51-9a59-1f0f7f0f1a11/conta", 120)).toBe("/turma/[chave]/conta");
});
