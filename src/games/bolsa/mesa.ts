import { useCallback, useEffect, useRef, useState } from "react";
import { isClosed, type BolsaAction, type BolsaView, type PalpiteView } from "@/engine/bolsa";
import type { Accessory, PieceKind } from "@/engine/core";
import type { Rider } from "./Gangorra";

/**
 * O que o pregão precisa saber, venha da sala (Bolsa da Noite) ou da turma (Bolsa da Turma).
 * As telas desta pasta só conhecem a mesa; quem monta a mesa conhece a sala ou a turma.
 */
export interface Rosto {
  name: string;
  piece: PieceKind;
  accessory: Accessory | null;
}
export type Quem = (conta: string | null | undefined) => Rosto | undefined;
export interface Modelo {
  id: string;
  text: string;
  /** Prazo sugerido: o id de um dos `prazos`. */
  prazo: string;
}
export interface Prazo {
  id: string;
  label: string;
  at: (now: number) => number;
}
export interface MesaErro {
  code: string;
  message: string;
}
export interface MesaOpts {
  quiet?: boolean;
  /** O mesmo id para vários toques do mesmo pedido: o servidor aplica uma vez só. */
  id?: string;
  onError?: (e: MesaErro) => void;
}
export type MesaAcao = Exclude<BolsaAction, { type: "create" }>;

/** Como se cria um palpite aqui. */
export interface NovoPalpite {
  /** Por que não dá para criar agora. Nulo: pode. */
  blocked: string | null;
  alvos: { id: string; name: string; piece: PieceKind }[];
  /** Na sala dá para apostar sobre quem ainda não chegou. */
  absent: boolean;
  about: readonly Modelo[];
  general: readonly Modelo[];
  prazos: readonly Prazo[];
  /** Prazo que já vem marcado. */
  prazo: string;
  custom: { label: string; aria: string; type: "time" | "date"; min?: string; max?: string; at: (value: string, now: number) => number | null; missing: string };
  /** O que está errado com o prazo, ou nulo. */
  check: (at: number, now: number) => string | null;
  send: (p: { text: string; closesAt: number; alvo: { id: string } | { name: string } | null }, opts: MesaOpts) => Promise<boolean>;
}

export interface BolsaMesa {
  b: BolsaView & { me: string | null };
  who: Quem;
  serverNow: () => number;
  pending: boolean;
  error: string | null;
  act: (action: MesaAcao, opts?: MesaOpts) => Promise<boolean>;
  novo: NovoPalpite;
  /** Entre os encontros: ninguém está junto, e os relógios andam em horas. */
  slow: boolean;
}

/** Relógio do servidor, que anda uma vez por segundo. */
export function useNow(serverNow: () => number) {
  const clock = useRef(serverNow);
  clock.current = serverNow;
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock.current()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** Quem é cada peça da gangorra: só a minha ou, depois do resultado, todas. */
export function ridersOf(p: PalpiteView, b: BolsaMesa["b"], who: Quem): Rider[] {
  return p.trades.map((t) => {
    if (!t.conta) return { ...t, real: null };
    const w = who(t.conta);
    const name = w?.name ?? b.ranking.find((r) => r.conta === t.conta)?.name ?? "Quem saiu";
    return { n: t.n, side: t.side, piece: t.piece, amount: t.amount, real: { name, piece: w?.piece ?? t.piece, accessory: w?.accessory ?? null, me: t.conta === b.me } };
  });
}

/* ---------- resultados que esta pessoa ainda não viu ---------- */

/** Ganho ou perda desta pessoa, somando os palpites da mesma partida. Nulo: não apostou. */
export const netOf = (group: PalpiteView[], me: string | null) => {
  const mine = group.flatMap((p) => (me !== null && me in p.nets ? [p.nets[me]!] : []));
  return mine.length > 0 ? mine.reduce((t, v) => t + v, 0) : null;
};
export const markOf = (p: PalpiteView) => `${p.id}:${p.closedAt}`;

/** `where`: a sala ou a turma, na memória deste aparelho. `since`: o que acabou antes disso não é novidade. */
export function useUnseen(where: string, palpites: readonly PalpiteView[], since = 0) {
  const [seen, setSeen] = useState<string[] | null>(null);
  const key = `deresenha:bolsa:${where}`;
  useEffect(() => {
    try {
      setSeen(JSON.parse(localStorage.getItem(key) ?? "[]") as string[]);
    } catch {
      setSeen([]);
    }
  }, [key]);
  const markSeen = useCallback(
    (marks: string[]) =>
      setSeen((s) => {
        const next = [...(s ?? []), ...marks].slice(-60);
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {}
        return next;
      }),
    [key],
  );
  const unseen = seen ? palpites.filter((p) => isClosed(p) && (p.closedAt ?? 0) >= since && !seen.includes(markOf(p))) : [];
  // `ready`: antes de ler o que já foi visto, a tela não pode mostrar saldo novo.
  return { unseen, markSeen, ready: seen !== null };
}
export type Novidades = ReturnType<typeof useUnseen>;

/** Palpite parado esperando esta pessoa dizer o que aconteceu. */
export const waitsForMe = (p: PalpiteView) => !p.aboutMe && (p.phase === "votacao" ? !p.myVote : (p.phase === "apuracao" || p.phase === "aviso") && !p.myConfirm);
