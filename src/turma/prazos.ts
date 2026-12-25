import { TURMA } from "@/engine/bolsa";
import type { Prazo } from "@/games/bolsa/mesa";

/** Os prazos da turma são dias, e fecham no fim deles. Tudo no relógio de quem cria. */
const DAY = 24 * 60 * 60_000;
export const endOfDay = (now: number, days: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() + days);
  return d.setHours(23, 59, 0, 0);
};
/** O último minuto em que a temporada aceita apostas. */
const lastMinute = (betsEnd: number) => betsEnd - 60_000;

export function prazosDaTurma(now: number, betsEnd: number): Prazo[] {
  const sunday = (7 - new Date(now).getDay()) % 7;
  const list: [string, string, number][] = [
    ["hoje", "Hoje à noite", endOfDay(now, 0)],
    ["amanha", "Amanhã", endOfDay(now, 1)],
    ...(sunday > 1 ? [["domingo", "Domingo", endOfDay(now, sunday)] as [string, string, number]] : []),
    ["semana", "1 semana", endOfDay(now, 7)],
  ];
  const last = lastMinute(betsEnd);
  // Perto do fim do mês os prazos longos não cabem: sobra ir até onde a temporada deixa.
  if (betsEnd - now < 8 * DAY) list.push(["fim", "Até a temporada fechar", last]);
  return list.filter(([, , at], i) => checkPrazo(at, now, betsEnd) === null && !list.slice(0, i).some((x) => x[2] === at)).map(([id, label, at]) => ({ id, label, at: () => at }));
}

/** O que está errado com o prazo, na língua de quem criou. */
export function checkPrazo(at: number, now: number, betsEnd: number): string | null {
  if (at - now < TURMA.deadlineMinMs) return "Está muito em cima. As apostas precisam de pelo menos 1 hora.";
  if (at > betsEnd) return `A temporada fecha antes disso. Escolha um dia até ${new Date(lastMinute(betsEnd)).toLocaleDateString("pt-BR", { day: "numeric", month: "long" })}.`;
  return null;
}

const iso = (at: number) => new Date(at).toLocaleDateString("sv-SE");
export const dateLimits = (now: number, betsEnd: number) => ({ min: iso(now), max: iso(lastMinute(betsEnd)) });
/** "2026-12-28" para o fim daquele dia. */
export function dateToPrazo(value: string, betsEnd: number): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const at = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59).getTime();
  // O penúltimo dia em outro fuso passa uns minutos do limite: vale até o limite.
  return at > lastMinute(betsEnd) && iso(at) === iso(lastMinute(betsEnd)) ? lastMinute(betsEnd) : at;
}

/** "dezembro", a partir de "2026-12". */
export const monthName = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1).toLocaleDateString("pt-BR", { month: "long" });
export const nextMonthName = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)), 1).toLocaleDateString("pt-BR", { month: "long" });

/** O que falta da temporada, em dias. */
export function seasonText(season: { key: string; betsEnd: number; end: number }, now: number): string {
  if (now >= season.betsEnd) return `Último dia da temporada de ${monthName(season.key)}`;
  const days = Math.ceil((season.end - now) / DAY);
  return `Temporada de ${monthName(season.key)}, faltam ${days} dias`;
}
