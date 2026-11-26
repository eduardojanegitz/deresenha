"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Piece, PIECES } from "@/brand/Piece";
import { PIECE_KINDS, type PieceKind } from "@/engine/core";

/**
 * Escolha da peça: cada uma é um personagem com nome e jeito próprio. Ao tocar, a peça pula
 * de alegria e fala a frase dela num balão, para a escolha parecer que tem alguém do outro lado.
 */
export function PiecePicker({ value, onChange, taken = [] }: { value: PieceKind; onChange: (p: PieceKind) => void; taken?: PieceKind[] }) {
  const reduce = useReducedMotion();
  // Muda a cada toque, para a peça pular de novo mesmo se for a mesma.
  const [hops, setHops] = useState(0);
  const picked = PIECES[value];

  return (
    <div className="grid gap-3">
      <span className="label" id="avatar-l">
        Sua peça
      </span>
      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-labelledby="avatar-l">
        {PIECE_KINDS.map((k) => {
          const on = value === k;
          const p = PIECES[k];
          const busy = taken.includes(k) && !on;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={`${p.name}${busy ? ", já escolhida por alguém" : ""}`}
              onClick={() => {
                onChange(k);
                setHops((n) => n + 1);
              }}
              className={`relative grid place-items-center gap-1 rounded-[20px] border-[2.5px] px-1 pt-3 pb-2 transition-[transform,background-color,border-color] duration-200 active:scale-95 ${busy ? "opacity-45" : ""}`}
              style={{
                background: on ? p.t : "var(--card)",
                borderColor: on ? p.d : "var(--line)",
                boxShadow: on ? `0 4px 0 ${p.d}` : "none",
              }}
            >
              <span key={on ? `on-${hops}` : "off"} className={on && !reduce ? "hop" : ""}>
                <Piece kind={k} mood={on ? "happy" : busy ? "sleep" : "neutral"} size={on ? 54 : 46} alive={on} />
              </span>
              <span className={`font-display text-[14px] leading-tight ${on ? "font-black text-[var(--color-tinta)]" : "font-bold text-[var(--fg-2)]"}`}>{p.name}</span>
              {busy && <span className="text-[11.5px] font-semibold text-[var(--fg-2)]">já tem</span>}
            </button>
          );
        })}
      </div>

      {/* A peça escolhida se apresenta */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={value}
          initial={reduce ? false : { opacity: 0, y: 6, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? undefined : { opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
          className="relative grid gap-0.5 rounded-[18px] px-4 py-3 text-[var(--color-tinta)]"
          style={{ background: picked.t }}
          aria-live="polite"
        >
          {/* Rabinho do balão apontando para a grade */}
          <span aria-hidden="true" className="absolute -top-1.5 left-6 size-3 rotate-45" style={{ background: picked.t }} />
          <b className="font-display text-[16px] font-black">“{picked.line}”</b>
          <span className="text-[13.5px] opacity-75">
            {picked.name}: {picked.role}
          </span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
