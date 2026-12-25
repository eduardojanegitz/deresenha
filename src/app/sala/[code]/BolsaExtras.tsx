"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Piece } from "@/brand/Piece";
import { BOLSA_START } from "@/engine/bolsa";
import { FullScreen } from "@/games/bolsa/FullScreen";
import { countLive, plain } from "@/games/bolsa/util";
import type { RoomBolsaResult, RoomView } from "@/rooms/room";
import { ErrorNote, Podium, Sheet } from "@/ui/play";
import { useSound } from "@/ui/sound";
import type { Room } from "./RoomScreen";

type Bolsa = NonNullable<RoomView["bolsa"]>;

/* ---------- fechar e pódio ---------- */

/** Quem comanda fecha o pregão. O aviso conta o que ainda está sem resultado. */
export function CloseBolsa({ b, room }: { b: Bolsa; room: Room }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const left = countLive(b.palpites);
  return (
    <>
      <button className="min-h-11 justify-self-center text-[15px] font-semibold underline underline-offset-4" onClick={() => setOpen(true)}>
        Fechar a Bolsa
      </button>
      {createPortal(
        <Sheet open={open} onClose={close} title="Fechar a Bolsa?" piece={<Piece kind="estrela" mood="wow" size={44} />}>
          <p>
            {left > 0 ? `${left === 1 ? "1 palpite ainda está sem resultado. Ele sai" : `${left} palpites ainda estão sem resultado. Eles saem`} do ar e todo mundo recebe de volta. ` : ""}
            Depois vem o pódio: quem terminou mais rico ganha medalhas no placar da noite.
          </p>
          <ErrorNote message={room.actionError} />
          <button className="btn btn-gema" disabled={room.pending} onClick={() => void room.act({ type: "bolsa", action: { type: "stop" } })}>
            Fechar e ver o pódio
          </button>
          <button className="btn btn-ghost" onClick={close}>
            Deixar aberta
          </button>
        </Sheet>,
        document.body,
      )}
    </>
  );
}

const pieceOf = (view: RoomView, id: string | null | undefined) => view.players.find((p) => p.id === id);
/** As contas do pódio com a peça de quem ainda está na sala. */
export function podiumRows(r: RoomBolsaResult, view: RoomView) {
  return r.rows.map((x) => {
    const p = pieceOf(view, r.people[x.conta]);
    return { id: x.conta, name: x.name, piece: p?.piece ?? ("bolota" as const), accessory: p?.accessory ?? null, score: x.balance };
  });
}
/** Ninguém ganhou nem perdeu nada: não tem pódio para mostrar. */
export const flat = (r: RoomBolsaResult) => r.rows.every((x) => x.balance === BOLSA_START);
/** As duas menções da noite. Servem para o celular e para o telão. */
export function mentions(r: RoomBolsaResult) {
  return [
    r.zebra && { id: "zebra", piece: "capsula" as const, mood: "wow" as const, conta: r.zebra.conta, title: `Maior zebra: ${r.zebra.name}`, text: `Acertou “${r.zebra.text}” quando só ${Math.max(1, Math.round(r.zebra.chance))}% acreditavam.` },
    r.blunder && { id: "tombo", piece: "tijolo" as const, mood: "broke" as const, conta: r.blunder.conta, title: `Errou com convicção: ${r.blunder.name}`, text: `Perdeu ${plain(r.blunder.lost)} em “${r.blunder.text}”` },
  ].filter((x) => x !== null);
}

export function BolsaPodium({ r, view }: { r: RoomBolsaResult; view: RoomView }) {
  const rows = podiumRows(r, view);
  const pos = (score: number) => rows.filter((x) => x.score > score).length + 1;
  const rest = rows.filter((x) => pos(x.score) > 3);
  if (flat(r)) return <p className="py-4 text-center">Todo mundo saiu com o que entrou. Nenhum palpite valeu.</p>;
  return (
    <div className="grid gap-5">
      <Podium entries={rows} unit="resenhas" />
      {rest.length > 0 && (
        <ol className="grid gap-1.5">
          {rest.map((x) => (
            <li key={x.id} className="flex items-center gap-2.5">
              <span className="num w-5 text-center text-[var(--fg-2)]">{pos(x.score)}</span>
              <Piece kind={x.piece} accessory={x.accessory} size={30} />
              <b className="min-w-0 flex-1 truncate">{x.name}</b>
              <span className="num">{plain(x.score)}</span>
            </li>
          ))}
        </ol>
      )}
      <ul className="grid gap-3">
        {mentions(r).map((m) => (
          <li key={m.id} className="flex items-center gap-3">
            <Piece kind={pieceOf(view, r.people[m.conta])?.piece ?? m.piece} mood={m.mood} size={44} />
            <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
              <b className="block">{m.title}</b>
              <span className="text-[15px] text-[var(--fg-2)]">{m.text}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const RECENT = 120_000;
const podiumKey = (code: string) => `deresenha:bolsa-podio:${code}`;
/** O pódio abre sozinho uma vez para quem está no lobby quando a Bolsa fecha; depois fica no cartão. */
export function BolsaResultCard({ view, room }: { view: RoomView; room: Room }) {
  const r = view.bolsaResult!;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { play } = useSound();
  const clock = useRef(room.serverNow);
  clock.current = room.serverNow;
  useEffect(() => {
    try {
      if (localStorage.getItem(podiumKey(view.code)) === String(r.at)) return;
      localStorage.setItem(podiumKey(view.code), String(r.at));
    } catch {}
    if (clock.current() - r.at > RECENT) return;
    setOpen(true);
    play("win");
  }, [r.at, view.code, play]);
  return (
    <>
      <section data-tone="noite" className="grid gap-4 rounded-[28px] bg-[var(--bg)] px-5 pt-5 pb-5 text-[var(--fg)]" aria-label="Pódio da Bolsa">
        <h2>Fim do pregão</h2>
        <BolsaPodium r={r} view={view} />
        {view.me === view.hostId && (
          <button className="btn btn-ghost" disabled={room.pending} onClick={() => room.act({ type: "bolsa", action: { type: "start" } })}>
            Abrir a Bolsa de novo
          </button>
        )}
      </section>
      {open && (
        <FullScreen label="Pódio da Bolsa" onClose={close}>
          <div className="my-auto grid gap-6 py-6">
            <h1 className="text-center">Fim do pregão</h1>
            <BolsaPodium r={r} view={view} />
            {!flat(r) && <p className="text-center text-[15px] text-[var(--fg-2)]">Terminou com mais de {plain(BOLSA_START)}? 3 medalhas para o primeiro, 2 para o segundo e 1 para o terceiro.</p>}
            <button className="btn btn-gema" onClick={close}>
              Voltar à sala
            </button>
          </div>
        </FullScreen>
      )}
    </>
  );
}
