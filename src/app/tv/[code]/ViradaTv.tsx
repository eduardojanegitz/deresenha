"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { clockText, viradaAt, viradaTarget, type Virada } from "@/rooms/virada";
import type { RoomView } from "@/rooms/room";
import { useSound } from "@/ui/sound";
import { TvPiece } from "./tvUi";

const OFF: Virada = { stage: "off" };

/** `rehearse`: segundos que faltam, para ensaiar a virada antes do dia. */
export function useVirada(rehearse: number | null): Virada {
  const [v, setV] = useState<Virada>(OFF);
  const { play } = useSound();
  const playRef = useRef(play);
  playRef.current = play;
  useEffect(() => {
    const fake = rehearse ? Date.now() + rehearse * 1000 : null;
    let prev: Virada = OFF;
    const tick = () => {
      const now = new Date();
      const target = viradaTarget(now);
      const next = viradaAt(now.getTime(), fake ?? target.getTime(), target.getFullYear());
      const same = next.stage === prev.stage && (next.stage === "off" || (prev.stage !== "off" && prev.left === next.left));
      if (same) return;
      if (next.stage === "final" && next.left <= 10) playRef.current("tick");
      if (next.stage === "party" && prev.stage === "final") playRef.current("win");
      prev = next;
      setV(next);
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [rehearse]);
  return v;
}

export function ViradaPill({ v }: { v: Virada }) {
  if (v.stage !== "soon") return null;
  return (
    <span className="inline-flex items-center gap-[.5em] rounded-full bg-[var(--color-gema)] px-[1em] py-[.35em] font-bold text-[var(--color-tinta)]" role="timer">
      {v.year} em <b className="num text-[1.25em]">{clockText(v.left)}</b>
    </span>
  );
}

/** Último minuto e comemoração: tomam o telão. A partida continua normal nos celulares. */
export function ViradaTakeover({ v, view }: { v: Virada; view: Pick<RoomView, "players"> | null }) {
  const reduce = useReducedMotion();
  if (v.stage !== "final" && v.stage !== "party") return null;
  const people = (view?.players ?? []).filter((p) => !p.left);
  return (
    <div className="absolute inset-0 z-10 grid place-items-center overflow-hidden bg-[var(--color-noite-3)] text-center text-white">
      {v.stage === "party" && !reduce && <Confetti />}
      <div className="relative grid justify-items-center gap-[1em]">
        {v.stage === "final" ? (
          <>
            <p className="font-display text-[2.4em] leading-none font-extrabold">{v.left === 1 ? "Falta" : "Faltam"}</p>
            <motion.b key={v.left} className="num text-[16em] leading-[.9] text-[var(--color-gema)]" initial={reduce ? false : { scale: 1.25 }} animate={{ scale: 1 }} transition={{ duration: 0.35 }} role="timer">
              {v.left}
            </motion.b>
            <p className="font-display text-[2.4em] leading-none font-extrabold">{v.left === 1 ? "segundo" : "segundos"} para {v.year}</p>
          </>
        ) : (
          <>
            <motion.h1 className="!text-[7em]" initial={reduce ? false : { scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 12 }}>
              Feliz {v.year}!
            </motion.h1>
            <p className="text-[1.8em]">Larga o celular e vai abraçar a turma.</p>
          </>
        )}
        <div className="mt-[1em] flex max-w-[70em] flex-wrap justify-center gap-[1em]">
          {people.map((p) => (
            <TvPiece key={p.id} kind={p.piece} size={v.stage === "party" ? 5.5 : 4} mood={v.stage === "party" ? "happy" : "wow"} accessory="chapeu" />
          ))}
        </div>
      </div>
    </div>
  );
}

const COLORS = ["var(--color-gema)", "var(--color-chiclete)", "var(--color-ceu)", "var(--color-menta)", "var(--color-lilas)"];
function Confetti() {
  return (
    <div className="absolute inset-0" aria-hidden="true">
      {Array.from({ length: 60 }, (_, i) => (
        <motion.i
          key={i}
          className="absolute block h-[.6em] w-[1.1em] rounded-[.2em]"
          style={{ left: `${(i * 37) % 100}%`, top: "-5%", background: COLORS[i % COLORS.length] }}
          animate={{ y: ["0vh", "115vh"], rotate: [0, i % 2 ? 540 : -540] }}
          transition={{ duration: 3.5 + (i % 7) * 0.5, delay: (i % 12) * 0.3, repeat: Infinity, ease: "linear" }}
        />
      ))}
    </div>
  );
}
