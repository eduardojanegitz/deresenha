"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { REACTIONS, type RoomGame, type RoomView } from "@/rooms/room";
import { Sheet, Toggle } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { Filme } from "./Filme";
import type { Room } from "./RoomScreen";

type Float = { key: number; e: string; name: string; x: number };

/**
 * Reações ao vivo: uma barrinha de emojis no canto. O emoji que alguém toca sobe na tela de
 * todo mundo, com o apelido de quem mandou. Some sozinho em poucos segundos.
 */
export function Reactions({ view, room }: { view: RoomView; room: Room }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [floats, setFloats] = useState<Float[]>([]);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const list = view.reactions;
    const last = list[list.length - 1]?.n ?? 0;
    // Na primeira carga, não repete as reações antigas.
    if (seen.current === null) {
      seen.current = last;
      return;
    }
    const fresh = list.filter((r) => r.n > (seen.current ?? 0));
    if (fresh.length === 0) return;
    seen.current = last;
    const add = fresh.map((r) => ({ key: r.n, e: r.e, name: r.by === view.me ? "você" : (view.players.find((p) => p.id === r.by)?.nickname ?? ""), x: 8 + Math.random() * 74 }));
    setFloats((f) => [...f, ...add].slice(-14));
    add.forEach((a) => window.setTimeout(() => setFloats((f) => f.filter((x) => x.key !== a.key)), 2600));
  }, [view.reactions, view.me, view.players]);

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden="true">
        <AnimatePresence>
          {floats.map((f) => (
            <motion.div
              key={f.key}
              className="absolute bottom-24 grid justify-items-center"
              style={{ left: `${f.x}%` }}
              initial={{ y: 0, opacity: 0, scale: 0.6 }}
              animate={reduce ? { opacity: [0, 1, 1, 0] } : { y: -320, opacity: [0, 1, 1, 0], scale: [0.6, 1.25, 1, 1], x: [0, -14, 12, -6] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 2.4, ease: "easeOut" }}
            >
              <span className="text-[42px] leading-none drop-shadow">{f.e}</span>
              <span className="rounded-full bg-[var(--color-tinta)]/80 px-2 text-[11px] font-bold text-white">{f.name}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <div className="fixed right-3 bottom-[calc(14px+env(safe-area-inset-bottom))] z-50 flex items-center gap-1.5">
        <AnimatePresence>
          {open && (
            <motion.div initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16 }} className="flex gap-0.5 rounded-full bg-[var(--card)] p-1 shadow-[0_6px_20px_rgba(0,0,0,.25)]" role="group" aria-label="Mandar reação">
              {REACTIONS.map((e) => (
                <button key={e} className="grid size-10 place-items-center rounded-full text-[24px] transition-transform active:scale-125" onClick={() => room.act({ type: "react", emoji: e }, { quiet: true })} aria-label={`Reagir com ${e}`}>
                  {e}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
        <button className="grid size-12 place-items-center rounded-full bg-[var(--color-gema)] text-[24px] shadow-[0_4px_0_var(--color-gema-d)] active:translate-y-0.5" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label={open ? "Fechar reações" : "Abrir reações"}>
          {open ? "✕" : "😂"}
        </button>
      </div>
    </>
  );
}

/** Prenda para quem ficou em último: aparece no fim da partida, para todo mundo. */
export function PenaltyCard({ view, room }: { view: RoomView; room: Room }) {
  const reduce = useReducedMotion();
  const { play } = useSound();
  const p = view.penalty;
  const amHost = view.me === view.hostId;
  const lastN = useRef(0);
  useEffect(() => {
    if (p && p.n !== lastN.current) {
      lastN.current = p.n;
      play("reveal");
    }
  }, [p, play]);
  if (!p) return null;
  const who = view.players.find((x) => x.id === p.playerId);
  if (!who) return null;
  return (
    <motion.section key={p.n} initial={reduce ? false : { y: 24, opacity: 0, rotate: -2 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.6 }} className="mt-6 grid gap-2 rounded-[26px] bg-[var(--color-chiclete)] p-5 text-[var(--color-tinta)] shadow-[0_6px_0_var(--color-chiclete-d)]" aria-live="polite">
      <div className="flex items-center gap-3">
        <Piece kind={who.piece} mood="sad" size={52} alive />
        <div className="grid">
          <span className="text-[14px] font-bold">Prenda para o último lugar</span>
          <b className="font-display text-[22px] leading-tight font-black">{who.id === view.me ? "Sobrou para você!" : `Sobrou para ${who.nickname}!`}</b>
        </div>
      </div>
      <p className="font-display text-[19px] leading-snug font-extrabold">{p.text}</p>
      {amHost && (
        <button className="justify-self-start text-[15px] font-semibold underline underline-offset-4" onClick={() => room.act({ type: "reroll-penalty" }, { quiet: true })}>
          Sortear outra prenda
        </button>
      )}
    </motion.section>
  );
}

/** Placar da noite no lobby, com o botão da retrospectiva. */
export function NightCard({ view, room, gameName }: { view: RoomView; room: Room; gameName: Record<RoomGame, string> }) {
  const [retro, setRetro] = useState(false);
  const [film, setFilm] = useState(false);
  const closeFilm = useCallback(() => setFilm(false), []);
  const [copied, setCopied] = useState(false);
  const amHost = view.me === view.hostId;
  const night = view.night;
  if (night.matches.length === 0) return null;
  const name = (id: string) => (id === view.me ? "Você" : (view.players.find((p) => p.id === id)?.nickname ?? "Alguém que saiu"));
  const ranked = Object.entries(night.scores)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  const top = ranked[0]?.[1] ?? 0;
  const champs = ranked.filter(([, v]) => v === top).map(([id]) => id);

  const shareText = [
    `🎲 Retrospectiva da noite no DeResenha`,
    champs.length ? `👑 Campeão da noite: ${champs.map(name).join(" e ")}` : "",
    `${night.matches.length} ${night.matches.length === 1 ? "partida" : "partidas"}:`,
    ...night.matches.map((m) => `• ${gameName[m.game]}${m.winners.length ? `: ${m.winners.map(name).join(" e ")} venceu` : ""}${m.line ? ` (${m.line})` : ""}`),
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <section className="card grid gap-3 rounded-[24px] p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl">Placar da noite</h2>
        <span className="text-[14px] text-[var(--fg-2)]">
          {night.matches.length} {night.matches.length === 1 ? "partida" : "partidas"}
        </span>
      </div>
      {ranked.length === 0 ? (
        <p className="muted text-[15px]">Ninguém ganhou medalha ainda. A próxima partida com placar vale!</p>
      ) : (
        <ol className="grid gap-1.5">
          {ranked.map(([id, v], i) => {
            const p = view.players.find((x) => x.id === id);
            return (
              <li key={id} className="flex items-center gap-2.5">
                <span className="num w-5 text-center text-[var(--fg-2)]">{i + 1}</span>
                {p ? <Piece kind={p.piece} size={30} mood={v === top ? "happy" : "neutral"} accessory={v === top ? "coroa" : p.accessory} /> : <span className="size-[30px]" />}
                <b className="flex-1">{name(id)}</b>
                <span className="font-display font-black">{v}</span>
              </li>
            );
          })}
        </ol>
      )}
      <p className="text-[13px] text-[var(--fg-2)]">Em cada partida com placar: 1º lugar vale 3 medalhas, 2º vale 2 e 3º vale 1.</p>
      <button className="btn btn-rosa" onClick={() => setFilm(true)}>
        Fazer o filme da noite
      </button>
      {film && <Filme view={view} room={room} gameName={gameName} onClose={closeFilm} />}
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-gema !py-2.5" onClick={() => setRetro(true)}>
          Retrospectiva
        </button>
        {amHost && (
          <button
            className="btn btn-ghost !py-2.5"
            onClick={() => {
              if (window.confirm("Zerar o placar da noite?")) void room.act({ type: "reset-night" });
            }}
          >
            Zerar placar
          </button>
        )}
      </div>

      <Sheet open={retro} onClose={() => setRetro(false)} title="Retrospectiva da noite" piece={<Piece kind="estrela" size={40} mood="happy" />}>
        <div className="grid gap-4">
          {champs.length > 0 && (
            <div className="grid justify-items-center gap-1 rounded-[22px] bg-[var(--color-gema)] p-5 text-center text-[var(--color-tinta)]">
              <div className="flex gap-1">
                {champs.map((id) => {
                  const p = view.players.find((x) => x.id === id);
                  return p ? <Piece key={id} kind={p.piece} size={64} mood="happy" accessory="coroa" alive /> : null;
                })}
              </div>
              <span className="text-[14px] font-bold">Campeão da noite</span>
              <b className="font-display text-[28px] leading-none font-black">{champs.map(name).join(" e ")}</b>
              <span className="text-[14px]">
                {top} {top === 1 ? "medalha" : "medalhas"}
              </span>
            </div>
          )}
          <ol className="grid gap-2">
            {night.matches.map((m, i) => (
              <li key={i} className="grid gap-0.5 rounded-[18px] bg-[var(--card)] px-4 py-3">
                <b>{gameName[m.game]}</b>
                <span className="text-[15px] text-[var(--fg-2)]">
                  {m.winners.length ? `${m.winners.map(name).join(" e ")} ${m.winners.length === 1 ? "venceu" : "venceram"}` : "Sem placar: só risada."}
                  {m.last ? ` · lanterna: ${name(m.last)}` : ""}
                </span>
                {m.line && <span className="text-[14px]">{m.line}</span>}
              </li>
            ))}
          </ol>
          <button
            className="btn btn-gema"
            onClick={async () => {
              try {
                if (navigator.share) await navigator.share({ text: shareText });
                else {
                  await navigator.clipboard.writeText(shareText);
                  setCopied(true);
                }
              } catch {}
            }}
          >
            {copied ? "Copiado! Cole no grupo" : "Compartilhar no grupo"}
          </button>
        </div>
      </Sheet>
    </section>
  );
}

/** Interruptor das prendas no lobby (só quem comanda). */
export function PenaltyToggle({ view, room }: { view: RoomView; room: Room }) {
  if (view.me !== view.hostId) return null;
  return (
    <Toggle checked={view.penaltiesOn} onChange={(on) => room.act({ type: "set-penalties", on }, { quiet: true })}>
      Prenda para o último lugar no fim de cada partida
    </Toggle>
  );
}
