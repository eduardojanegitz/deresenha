import type { PalpiteView } from "@/engine/bolsa";
import type { Side } from "@/engine/bolsa-preco";

/** Cor de cada lado. Nunca vai sozinha: sempre tem o nome e a posição junto. */
export const SIDE_UI: Record<Side, { label: string; c: string; d: string; t: string }> = {
  vai: { label: "Vai", c: "var(--color-gema)", d: "var(--color-gema-d)", t: "var(--color-gema-t)" },
  nao: { label: "Não vai", c: "var(--color-ceu)", d: "var(--color-ceu-d)", t: "var(--color-ceu-t)" },
};

export const onAir = (p: Pick<PalpiteView, "phase">) => p.phase !== "resolvido" && p.phase !== "anulado";

/** O palpite mais quente que esta pessoa pode ver: primeiro os que aceitam aposta, depois mais resenhas em jogo e o que fecha antes. */
export function hottest(list: readonly PalpiteView[]): PalpiteView | null {
  return [...list].filter((p) => onAir(p) && p.chance !== null).sort((a, b) => Number(a.phase === "rolando") - Number(b.phase === "rolando") || b.total - a.total || a.closesAt - b.closesAt)[0] ?? null;
}

/** "Quem ganha a próxima?" tem um palpite por pessoa, mas uma gangorra só cai: a do vencedor, ou a mais apostada. */
export const featured = (group: readonly PalpiteView[]): PalpiteView | null =>
  [...group].sort((a, b) => Number(b.result === "vai") - Number(a.result === "vai") || b.total - a.total)[0] ?? null;

/**
 * Entre os encontros podem sair vários resultados de uma vez. Só uma gangorra cai: a que mais mexeu
 * com esta pessoa, e, se ela não apostou em nada, a que tinha mais resenhas.
 */
export const mostMoved = (list: readonly PalpiteView[], me: string | null): PalpiteView | null => {
  const mine = (p: PalpiteView) => (me !== null && me in p.nets ? Math.abs(p.nets[me]!) : -1);
  const pot = (p: PalpiteView) => p.trades.reduce((t, x) => t + x.amount, 0);
  return [...list].sort((a, b) => mine(b) - mine(a) || pot(b) - pot(a) || (b.closedAt ?? 0) - (a.closedAt ?? 0))[0] ?? null;
};

/** Quantos assuntos estão no ar: o grupo da partida conta como um. */
export const countLive = (list: readonly PalpiteView[]) => new Set(list.filter(onAir).map((p) => (p.auto !== null ? "auto" : p.id))).size;

export const resenhas = (n: number) => `${n.toLocaleString("pt-BR")} ${Math.abs(n) === 1 ? "resenha" : "resenhas"}`;
export const plain = (n: number) => n.toLocaleString("pt-BR");

const clockText = (at: number) => new Date(at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const dayOf = (at: number) => new Date(at).setHours(12, 0, 0, 0);
/** "às 23:59", "amanhã às 23:59", "domingo às 23:59", "3 de janeiro às 23:59". No relógio de quem lê. */
export function whenText(at: number, now: number): string {
  const days = Math.round((dayOf(at) - dayOf(now)) / 86_400_000);
  const day = days <= 0 ? "" : days === 1 ? "amanhã " : days < 7 ? `${new Date(at).toLocaleDateString("pt-BR", { weekday: "long" }).replace("-feira", "")} ` : `${new Date(at).toLocaleDateString("pt-BR", { day: "numeric", month: "long" })} `;
  return `${day}às ${clockText(at)}`;
}

/** Quanto falta, sem passar vergonha: "40 s", "12 min", "5 h". */
export function leftText(ms: number): string {
  if (ms < 90_000) return `${Math.max(0, Math.ceil(ms / 1000))} s`;
  if (ms < 89.5 * 60_000) return `${Math.round(ms / 60_000)} min`;
  return `${Math.round(ms / 3_600_000)} h`;
}
export const missingText = (ms: number) => `Faltam ${leftText(ms)}`;

/** "fecha em 40 s", "fecha em 12 min", "fecha às 23:59", "fecha amanhã às 23:59". */
export function closesText(closesAt: number, now: number): string {
  const left = closesAt - now;
  if (left <= 0) return "fechando…";
  if (left < 90_000) return `fecha em ${Math.ceil(left / 1000)} s`;
  if (left < 59.5 * 60_000) return `fecha em ${Math.round(left / 60_000)} min`;
  return `fecha ${whenText(closesAt, now)}`;
}
