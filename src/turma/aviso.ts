import type { TurmaView } from "@/engine/turma";
import { monthName } from "./prazos";

/**
 * O aviso do dia: uma linha com o que esta pessoa ainda não viu. Aparece na tela bloqueada, então
 * só tem números: nada de cotação, de nomes, nem de palpite sobre a própria pessoa.
 */
const HOUR = 60 * 60_000;
const OFFSET = -3 * HOUR;

/** Dia de Brasília, "2026-12-28". */
export const dayOf = (now: number) => new Date(now + OFFSET).toISOString().slice(0, 10);

/**
 * De quando para cá algo é novidade: desde a última visita ou o último aviso, o que for mais
 * recente. Do aviso só fica guardado o dia, e ele sai a partir das 19h.
 */
export const newsSince = (lastSeen: number, notifiedOn: string | null) => Math.max(lastSeen, notifiedOn ? Date.parse(`${notifiedOn}T19:00:00-03:00`) : 0);

const some = (n: number, one: string, many: string) => (n === 0 ? null : n === 1 ? one : many.replace("#", String(n)));

/** Nulo: nada de novo, e ninguém é incomodado. */
export function noticeText(view: TurmaView, since: number): string | null {
  const me = view.people.find((p) => p.id === view.me);
  if (!me) return null;
  const from = Math.max(since, me.joinedAt);
  const others = view.bolsa.palpites.filter((p) => !p.aboutMe);
  const born = new Set(view.bolsa.feed.filter((e) => e.kind === "novo" && e.at > from).map((e) => e.p));

  const podium = view.last && view.last.at > from ? `Acabou ${monthName(view.last.key)}. Veja quem levou a coroa.` : null;
  const waiting = others.filter((p) => (p.phase === "votacao" ? !p.myVote : (p.phase === "apuracao" || p.phase === "aviso") && !p.myConfirm)).length;
  const results = others.filter((p) => p.phase === "resolvido" && (p.closedAt ?? 0) > from).length;
  const fresh = view.closing ? 0 : others.filter((p) => p.phase === "aberto" && p.by !== view.me && born.has(p.id)).length;

  const parts = [
    podium,
    some(waiting, "1 palpite espera você dizer o que aconteceu.", "# palpites esperam você dizer o que aconteceu."),
    some(results, "Saiu 1 resultado.", "Saíram # resultados."),
    some(fresh, "Tem 1 palpite novo.", "Tem # palpites novos."),
  ].filter((x) => x !== null);
  return parts.length > 0 ? parts.slice(0, 2).join(" ") : null;
}
