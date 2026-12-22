"use client";

import { animate, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Piece, PIECES } from "@/brand/Piece";
import { PIECE_KINDS, type PieceKind } from "@/engine/core";
import { useSound } from "@/ui/sound";

let landedThisSession = false;

/**
 * A mesa de feltro (a mesma do lobby) com as peças sentadas na borda. Na primeira visita, elas pulam para a mesa logo
 * depois da assinatura. Tocar numa peça faz ela pular e falar.
 */
export function GamePieceTable({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const row = useRef<HTMLDivElement>(null);
  // A entrada é decidida só no navegador (o servidor sempre desenha as peças no lugar),
  // antes da primeira pintura, para não haver diferença de hidratação nem piscada.
  useLayoutEffect(() => {
    if (landedThisSession || reduce || !row.current) return;
    const buttons = Array.from(row.current.children) as HTMLElement[];
    const anims = buttons.map((el, i) => {
      el.style.opacity = "0";
      const delay = 0.75 + i * 0.09;
      return animate(el, { y: [-90, 0], scaleY: [1.25, 1], opacity: [0, 1] }, { y: { type: "spring", stiffness: 520, damping: 15, mass: 0.9, delay }, scaleY: { type: "spring", stiffness: 520, damping: 15, delay }, opacity: { duration: 0.15, delay } });
    });
    Promise.all(anims).then(() => (landedThisSession = true));
    return () => {
      anims.forEach((a) => a.stop());
      buttons.forEach((el) => {
        el.style.opacity = "";
        el.style.transform = "";
      });
    };
  }, [reduce]);
  const [said, setSaid] = useState<{ k: PieceKind; n: number } | null>(null);
  useEffect(() => {
    if (!said) return;
    const id = window.setTimeout(() => setSaid(null), 3200);
    return () => window.clearTimeout(id);
  }, [said]);
  const [hopping, setHopping] = useState<PieceKind | null>(null);
  const { play } = useSound();
  return (
    <div>
      <div className="relative mt-1.5">
        <div ref={row} className="relative z-[1] flex items-end justify-around px-1.5">
          {PIECE_KINDS.map((k, i) => (
            <button
              key={k}
              style={{ transformOrigin: "50% 100%" }}
              aria-label={`${PIECES[k].name}: ${PIECES[k].role}`}
              className="rounded-2xl"
              onClick={() => {
                setHopping(null);
                requestAnimationFrame(() => setHopping(k));
                setSaid((s) => ({ k, n: (s?.n ?? 0) + 1 }));
                play("tap");
              }}
            >
              <Piece kind={k} size={68} alive blinkDelay={i * 1.3} className={`h-auto w-[min(68px,13.5vw)] ${hopping === k ? "hop" : ""}`} />
            </button>
          ))}
        </div>
        <div data-tone="noite" className="-mt-1.5 rounded-[32px] bg-[var(--color-noite-2)] px-4 pt-7 pb-5 text-[var(--fg)] shadow-[0_7px_0_var(--color-noite-3)]">
          {children}
        </div>
        {/* A fala aparece por cima, sem empurrar a página, e some sozinha. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-full z-10 mb-2 text-center" aria-live="polite">
          <AnimatePresence mode="wait">
            {said && (
              <motion.span
                key={said.n}
                className="font-display inline-block rounded-2xl bg-white px-3.5 py-2.5 text-[17px] leading-snug font-extrabold text-[var(--color-tinta)] shadow-[0_4px_0_var(--color-linha),0_10px_30px_rgba(20,36,30,.18)]"
                initial={{ opacity: 0, scale: 0.7, y: 6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
              >
                {PIECES[said.k].line}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
