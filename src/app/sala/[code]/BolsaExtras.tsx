"use client";

import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Piece } from "@/brand/Piece";
import { BOLSA_START, VALE_AMOUNT } from "@/engine/bolsa";
import { onAir, plain } from "@/games/bolsa/util";
import type { BolsaRoomAction, RoomBolsaResult, RoomView } from "@/rooms/room";
import { ErrorNote, Podium, Sheet } from "@/ui/play";
import { useSound } from "@/ui/sound";
import type { Room } from "./RoomScreen";

type Bolsa = NonNullable<RoomView["bolsa"]>;

/** Tela cheia no tom escuro: o pregão e o pódio dele. `busy`: tem uma folha aberta por cima, que cuida do Esc. */
export function FullScreen({ label, busy = false, onClose, children }: { label: string; busy?: boolean; onClose: () => void; children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus();
    return () => {
      document.body.style.overflow = scroll;
      prev?.focus?.();
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);
  return createPortal(
    <motion.div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      data-tone="noite"
      className="fixed inset-0 z-[52] overflow-x-hidden overflow-y-auto overscroll-contain bg-[var(--bg)] text-[var(--fg)] outline-none"
      initial={reduce ? { opacity: 0 } : { y: "100%" }}
      animate={reduce ? { opacity: 1 } : { y: 0 }}
      exit={reduce ? { opacity: 0 } : { y: "100%" }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="mx-auto flex min-h-full max-w-[560px] flex-col px-4 pt-[calc(8px+env(safe-area-inset-top))] pb-[calc(12px+env(safe-area-inset-bottom))]">{children}</div>
    </motion.div>,
    document.body,
  );
}

/* ---------- Vale-Resenha ---------- */

const nameOf = (b: Bolsa, conta: string) => b.ranking.find((r) => r.conta === conta)?.name ?? "Alguém";
const pieceOf = (view: RoomView, id: string | null | undefined) => view.players.find((p) => p.id === id);

/** O vale que pede alguma coisa desta pessoa agora, do mais urgente para o menos. */
export function valeFor(b: Bolsa): { conta: string; label: string } | null {
  const mine = b.vales.find((v) => v.conta === b.me);
  if (mine?.phase === "decide") return { conta: mine.conta, label: "Seu mico saiu. Topa?" };
  const vote = b.vales.find((v) => v.conta !== b.me && v.phase === "voto" && v.myVote === null);
  if (vote) return { conta: vote.conta, label: `${nameOf(b, vote.conta)} quebrou! Escolha o mico` };
  if (mine?.phase === "pagando") return { conta: mine.conta, label: "Pague o mico e volte ao jogo" };
  const paying = b.vales.find((v) => v.conta !== b.me && v.phase === "pagando");
  if (paying) return { conta: paying.conta, label: `${nameOf(b, paying.conta)} pagou o mico?` };
  if (mine?.phase === "voto") return { conta: mine.conta, label: "A turma está escolhendo seu mico" };
  if (b.broke && b.me) return { conta: b.me, label: mine ? "Mudou de ideia? Peça o Vale-Resenha" : "Você quebrou. Peça o Vale-Resenha" };
  return null;
}

/** Faixa no alto do pregão. A explicação e os botões ficam na folha, para não empurrar a gangorra. */
export function ValeBar({ view, b, room, now, onSheet }: { view: RoomView; b: Bolsa; room: Room; now: number; onSheet: (open: boolean) => void }) {
  const [conta, setConta] = useState<string | null>(null);
  const close = useCallback(() => setConta(null), []);
  useEffect(() => onSheet(conta !== null), [conta, onSheet]);
  const call = valeFor(b);
  const v = b.vales.find((x) => x.conta === conta);
  const mine = conta === b.me;
  // O vale dos outros some quando se resolve: a folha não fica aberta falando sozinha.
  const over = conta !== null && !mine && !v;
  useEffect(() => {
    if (over) setConta(null);
  }, [over]);

  const who = conta ? nameOf(b, conta) : "";
  const person = conta ? pieceOf(view, b.people[conta]) : undefined;
  const send = (action: BolsaRoomAction, then?: () => void) => void room.act({ type: "bolsa", action }).then((ok) => ok && then?.());
  const left = v?.until ? Math.max(0, Math.ceil((v.until - now) / 1000)) : null;

  return (
    <>
      {call && (
        <button className="mt-1 flex min-h-12 shrink-0 items-center gap-2.5 rounded-2xl bg-[var(--color-lilas)] px-3 text-left font-bold text-[var(--color-tinta)] shadow-[0_4px_0_var(--color-lilas-d)]" aria-haspopup="dialog" onClick={() => setConta(call.conta)}>
          <Piece kind={pieceOf(view, b.people[call.conta])?.piece ?? "bolota"} mood="broke" size={32} />
          <span className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">{call.label}</span>
        </button>
      )}
      {createPortal(
        <Sheet open={conta !== null} onClose={close} title={mine ? "Vale-Resenha" : `O mico de ${who}`} piece={<Piece kind={person?.piece ?? "bolota"} mood="broke" size={44} />}>
          {!v || v.phase === "assistindo" ? (
            mine && b.broke ? (
              <>
                <p>Bolso vazio acontece. A turma escolhe um mico, você paga e volta com {VALE_AMOUNT} resenhas.</p>
                <button className="btn btn-gema" disabled={room.pending} onClick={() => send({ type: "vale-ask" })}>
                  Pedir o Vale-Resenha
                </button>
                <button className="btn btn-ghost" onClick={close}>
                  Só quero assistir
                </button>
              </>
            ) : (
              <>
                <p>Mico pago. Você já pode apostar de novo.</p>
                <button className="btn btn-gema" onClick={close}>
                  Voltar ao pregão
                </button>
              </>
            )
          ) : v.phase === "voto" ? (
            mine ? (
              <p>A turma está escolhendo entre três micos. {left !== null && `Faltam ${left} s.`}</p>
            ) : (
              <>
                <p>
                  O mais votado ganha. {left !== null && `Faltam ${left} s.`}
                </p>
                {v.options.map((o, i) => (
                  <button key={o} className={`w-full rounded-2xl px-4 py-3.5 text-left leading-snug font-semibold ${v.myVote === i ? "bg-[var(--color-tinta)] text-white" : "bg-[var(--color-sup-2)]"}`} aria-pressed={v.myVote === i} disabled={room.pending} onClick={() => send({ type: "vale-vote", conta: v.conta, i })}>
                    {o}
                  </button>
                ))}
              </>
            )
          ) : (
            <>
              <p className="prompt-text">{v.mico}</p>
              {!mine ? (
                v.phase === "decide" ? (
                  <p className="text-[var(--color-tinta-2)]">{who} ainda está decidindo se topa.</p>
                ) : (
                  <button className="btn btn-gema" disabled={room.pending} onClick={() => send({ type: "vale-paid", conta: v.conta }, close)}>
                    Pagou! Pode dar as {VALE_AMOUNT}
                  </button>
                )
              ) : v.phase === "decide" ? (
                <>
                  <button className="btn btn-gema" disabled={room.pending} onClick={() => send({ type: "vale-answer", ok: true })}>
                    Topo
                  </button>
                  <button className="btn btn-ghost" disabled={room.pending} onClick={() => send({ type: "vale-answer", ok: false }, close)}>
                    Não topo, fico só assistindo
                  </button>
                </>
              ) : (
                <p className="text-[var(--color-tinta-2)]">Pague na frente da turma. Quando alguém confirmar, caem {VALE_AMOUNT} resenhas.</p>
              )}
            </>
          )}
          <ErrorNote message={room.actionError} />
        </Sheet>,
        document.body,
      )}
    </>
  );
}

/* ---------- fechar e pódio ---------- */

/** Quem comanda fecha o pregão. O aviso conta o que ainda está sem resultado. */
export function CloseBolsa({ b, room }: { b: Bolsa; room: Room }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const left = b.palpites.filter(onAir).length;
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
