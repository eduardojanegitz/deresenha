"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Piece } from "@/brand/Piece";
import type { BolsaEventKind } from "@/engine/bolsa";
import { Coin } from "@/games/bolsa/Moedas";
import type { BolsaPick } from "@/games/bolsa/Pregao";
import { hottest, plain } from "@/games/bolsa/util";
import type { RoomView } from "@/rooms/room";
import type { Room } from "./RoomScreen";

/**
 * A Bolsa no meio dos outros jogos: o botão pequeno do topo, o convite "Quem ganha a próxima?" e a
 * fileira de quem pode ganhar. O pregão em si fica em ./Bolsa e mora na sala, não no lobby.
 */
type Bolsa = NonNullable<RoomView["bolsa"]>;

export interface BolsaDoor {
  open: (pick?: BolsaPick) => void;
  /** Resultados que esta pessoa ainda não viu. */
  results: number;
  /** Tem palpite esperando ela dizer o que aconteceu. */
  waiting: boolean;
}
export const BolsaDoorContext = createContext<BolsaDoor>({ open: () => {}, results: 0, waiting: false });
export const useBolsaDoor = () => useContext(BolsaDoorContext);

/* ---------- convite ---------- */

/** "Quem ganha a próxima?": aparece quando o próximo jogo tem placar. Um toque abre e já leva para apostar. */
export function NextBet({ view, room, className = "btn btn-ghost" }: { view: RoomView; room: Room; className?: string }) {
  const { open } = useBolsaDoor();
  const [busy, setBusy] = useState(false);
  const b = view.bolsa;
  if (!b?.next || !b.me) return null;
  const group = b.palpites.filter((p) => p.auto !== null && p.phase === "aberto");
  const mine = group.reduce((t, p) => t + (p.mine?.paid ?? 0), 0);
  const go = async () => {
    if (group.length === 0) {
      setBusy(true);
      const ok = await room.act({ type: "bolsa", action: { type: "next" } }, { quiet: true });
      setBusy(false);
      if (!ok) return;
    }
    open("next");
  };
  return (
    <button className={className} disabled={busy} onClick={() => void go()}>
      <span className="flex items-center justify-center gap-2">
        <Coin className="size-6 shrink-0" />
        <span className="grid leading-tight">
          Quem ganha a próxima?
          {mine > 0 && <span className="text-[13px] font-semibold">Você já pôs {plain(mine)}</span>}
        </span>
      </span>
    </button>
  );
}

/* ---------- botão no topo ---------- */

/** Só o que pede a atenção de quem está jogando. Aposta dos outros não avisa: seria toda hora. */
const NEWS: Partial<Record<BolsaEventKind, string>> = {
  novo: "Palpite novo na Bolsa",
  aviso: "Bolsa: já aconteceu mesmo?",
  apuracao: "Bolsa: e aí, aconteceu?",
  votacao: "Bolsa: a turma está votando",
  resultado: "Saiu resultado na Bolsa",
  proxima: "Quem ganha a próxima?",
  placar: "A Bolsa pagou a partida",
};

function useNews(b: Bolsa): string | null {
  const seen = useRef<number | null>(null);
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    const from = seen.current;
    seen.current = Math.max(from ?? 0, ...b.feed.map((e) => e.n));
    if (from === null) return;
    const fresh = b.feed.findLast((e) => {
      const p = b.palpites.find((x) => x.id === e.p);
      return e.n > from && NEWS[e.kind] && !(e.kind === "novo" && p?.by === b.me) && !(p?.aboutMe && e.kind !== "resultado" && e.kind !== "novo");
    });
    if (fresh) setText(NEWS[fresh.kind]!);
  }, [b]);
  useEffect(() => {
    if (!text) return;
    const id = window.setTimeout(() => setText(null), 4500);
    return () => window.clearTimeout(id);
  }, [text]);
  return text;
}

/**
 * A cotação mais quente na barra do topo, fora da área do jogo: nunca cobre nada. O aviso curto
 * passa por cima da própria barra. Na janelinha, que não tem barra, vira uma linha acima do jogo.
 */
export function BolsaButton({ b, embed }: { b: Bolsa; embed: boolean }) {
  const door = useBolsaDoor();
  const reduce = useReducedMotion();
  const news = useNews(b);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById("bolsa-topo")), []);
  const hot = hottest(b.palpites);
  const chance = hot ? `${Math.round(hot.chance ?? 50)}%` : null;
  const dot = door.results > 0 || door.waiting;
  const label = `Bolsa da Resenha${hot ? `: ${hot.text} ${chance} acham que vai` : ""}${dot ? ". Tem novidade" : ""}`;
  const open = () => door.open();

  if (embed)
    return (
      <button className="mx-auto mt-2 flex min-h-11 w-[calc(100%-32px)] max-w-[528px] items-center gap-2.5 rounded-2xl bg-[var(--card)] px-3 text-left" aria-label={label} onClick={open}>
        <Coin className="size-6 shrink-0" />
        {chance && !news && <b className="num text-[17px]">{chance}</b>}
        <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{news ?? hot?.text ?? "Bolsa da Resenha"}</span>
        {dot && <span className="size-2.5 shrink-0 rounded-full bg-[var(--color-chiclete)]" />}
      </button>
    );
  if (!slot) return null;
  return createPortal(
    <>
      <button className="relative flex h-11 items-center gap-1.5 rounded-2xl px-2 hover:bg-black/5" aria-label={label} onClick={open}>
        <Coin className="size-6" />
        <b className="num text-[17px]">{chance ?? "Bolsa"}</b>
        {dot && <span className="absolute top-1.5 left-6 size-3 rounded-full border-2 border-[var(--bg)] bg-[var(--color-chiclete)]" />}
      </button>
      <AnimatePresence>
        {news && (
          <motion.button
            key={news}
            className="absolute inset-y-1.5 right-4 left-[130px] z-10 flex items-center justify-center gap-2 rounded-2xl bg-[var(--color-gema)] px-3 text-[15px] leading-tight font-bold text-[var(--color-tinta)]"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={open}
          >
            <Coin className="size-5 shrink-0" />
            {news}
          </motion.button>
        )}
      </AnimatePresence>
      <span className="sr-only" role="status">
        {news ?? ""}
      </span>
    </>,
    slot,
  );
}

/* ---------- o jogo andou ---------- */

/** O que diz se a partida mudou de momento, ou de vez, sem contar segredo nenhum. */
function momentOf(view: RoomView): string {
  const s = (view.match?.state ?? {}) as Record<string, unknown>;
  return [view.status, view.match?.game, ...["phase", "round", "hintRound", "turn", "turnId", "playerId", "describerId", "drawerId", "tellerId", "dj"].map((k) => (typeof s[k] === "object" ? "" : s[k]))].join("|");
}

/** Com o pregão aberto no meio de uma partida, avisa quando o jogo anda. */
export function GameMoved({ view, onBack }: { view: RoomView; onBack: () => void }) {
  const moment = momentOf(view);
  const [start] = useState(moment);
  if (view.status === "lobby" || moment === start) return null;
  return (
    <button className="sticky top-2 z-10 mt-1 flex min-h-12 w-full shrink-0 items-center justify-between gap-3 rounded-2xl bg-[var(--color-gema)] px-4 font-bold text-[var(--color-tinta)] shadow-[0_4px_0_var(--color-gema-d)]" role="status" onClick={onBack}>
      O jogo andou
      <span className="underline underline-offset-4">Voltar ao jogo</span>
    </button>
  );
}
