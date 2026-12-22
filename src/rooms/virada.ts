/**
 * Virada do ano no telão: conta no relógio (e no fuso) do próprio aparelho.
 *  - "soon": plaquinha no canto, nas últimas horas do dia 31
 *  - "final": o último minuto toma a tela inteira
 *  - "party": comemoração logo depois da meia-noite
 */
export type Virada = { stage: "off" } | { stage: "soon" | "final" | "party"; left: number; year: number };

const SOON_S = 6 * 3600;
const FINAL_S = 60;
const PARTY_S = 180;

/** A meia-noite que interessa agora: a de hoje, se já é 1º de janeiro; senão, a próxima. */
export function viradaTarget(now: Date): Date {
  const today = now.getMonth() === 0 && now.getDate() === 1;
  return new Date(now.getFullYear() + (today ? 0 : 1), 0, 1);
}

export function viradaAt(now: number, target: number, year: number): Virada {
  const left = Math.ceil((target - now) / 1000);
  if (left > SOON_S || left <= -PARTY_S) return { stage: "off" };
  return { stage: left <= 0 ? "party" : left <= FINAL_S ? "final" : "soon", left: Math.max(0, left), year };
}

/** 3:05:09 ou 5:09. */
export function clockText(sec: number): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(sec / 3600);
  const m = Math.floor(sec / 60) % 60;
  return h > 0 ? `${h}:${p(m)}:${p(sec % 60)}` : `${m}:${p(sec % 60)}`;
}
