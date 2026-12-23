"use client";

import type { ClientEvent } from "./events";
import { isNoise } from "./errors";

/** Envio de uso e de erros. Nunca atrapalha o jogo: se falhar, ninguém percebe. */
function send(url: string, body: unknown) {
  try {
    const text = JSON.stringify(body);
    if (!navigator.sendBeacon?.(url, text)) void fetch(url, { method: "POST", body: text, keepalive: true }).catch(() => {});
  } catch {}
}

/** Quem pediu ao navegador para não ser contado não é; robôs e o painel também não. */
function optedOut() {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === "1" || n.webdriver === true || location.pathname.startsWith("/admin");
}

export function countUse(e: ClientEvent) {
  if (typeof window === "undefined" || optedOut()) return;
  send("/api/uso", e);
}

const DAY = "deresenha:visita";
/** Uma vez por dia neste aparelho. O dia fica guardado só aqui; ao servidor vai apenas "mais um". */
export function countVisit() {
  if (optedOut()) return;
  try {
    const today = new Date().toLocaleDateString("sv-SE");
    const last = localStorage.getItem(DAY);
    if (last === today) return;
    localStorage.setItem(DAY, today);
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const small = Math.min(screen.width, screen.height);
    countUse({ event: "aparelho", detail: !touch ? "computador" : small >= 600 ? "tablet" : "celular" });
    countUse({ event: "visita", detail: last ? "voltou" : "primeira" });
  } catch {}
}

let game = "";
/** O jogo aberto na sala, para o erro dizer onde aconteceu. */
export const setErrorGame = (g: string | null | undefined) => {
  game = g ?? "";
};

const sent = new Set<string>();
export function reportError(error: unknown) {
  if (typeof window === "undefined") return;
  const e = error instanceof Error ? error : null;
  const message = e ? `${e.name}: ${e.message}` : typeof error === "string" ? error : "Erro sem descrição";
  // O mesmo erro uma vez por visita, e no máximo cinco: um laço quebrado não vira enxurrada.
  if (isNoise(message, e?.stack) || sent.has(message) || sent.size >= 5) return;
  sent.add(message);
  send("/api/erros", { message: message.slice(0, 2000), stack: e?.stack?.slice(0, 8000), place: `${location.pathname}${game ? ` · ${game}` : ""}`.slice(0, 200), version: process.env.NEXT_PUBLIC_VERSION });
}
