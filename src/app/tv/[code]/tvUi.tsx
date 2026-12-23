"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Piece, type Mood } from "@/brand/Piece";
import type { Accessory, PieceKind } from "@/engine/core";
import { useSound } from "@/ui/sound";

/**
 * No telão tudo é medido em `em`: a letra base acompanha o tamanho da tela (TvScreen), então
 * a mesma tela serve de um notebook a uma TV 4K.
 */
export function TvPiece({ kind, size, mood = "neutral", accessory, dim = false }: { kind: PieceKind; size: number; mood?: Mood; accessory?: Accessory | null; dim?: boolean }) {
  return (
    <span className={`block shrink-0 [&>svg]:size-full ${dim ? "opacity-40" : ""}`} style={{ width: `${size}em`, height: `${size}em` }}>
      <Piece kind={kind} mood={mood} accessory={accessory} alive />
    </span>
  );
}

/** Relógio grande: fica vermelho e faz tique-taque nos cinco segundos finais. */
export function TvClock({ end, total, serverNow }: { end: number; total: number; serverNow: () => number }) {
  const { play } = useSound();
  const reduce = useReducedMotion();
  const [left, setLeft] = useState(total);
  const last = useRef(-1);
  useEffect(() => {
    const tick = () => {
      const sec = Math.min(total, Math.max(0, Math.ceil((end - serverNow()) / 1000)));
      setLeft(sec);
      if (sec !== last.current && sec > 0 && sec <= 5) play("tick");
      last.current = sec;
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [end, total, serverNow, play]);
  const low = left <= 5;
  return (
    <motion.b key={low ? left : "ok"} initial={low && !reduce ? { scale: 1.3 } : false} animate={{ scale: 1 }} className={`num grid size-[1.9em] place-items-center rounded-full text-[4em] ${low ? "bg-[var(--color-erro)] text-white" : "bg-[var(--card)]"}`} role="timer">
      {left}
    </motion.b>
  );
}

/** Ainda não deu a hora? Redesenha sozinho quando ela chega, mesmo sem novidade na sala. */
export function useBefore(at: number, serverNow: () => number) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const left = at - serverNow();
    if (left <= 0) return;
    const id = window.setTimeout(() => redraw((n) => n + 1), left + 30);
    return () => window.clearTimeout(id);
  }, [at, serverNow]);
  return serverNow() < at;
}
