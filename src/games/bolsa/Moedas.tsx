"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform, useVelocity, type MotionValue } from "motion/react";
import { useRef } from "react";
import type { Side } from "@/engine/bolsa-preco";
import { useSound } from "@/ui/sound";

/** A resenha: moeda de brinquedo, de frente. */
export const Coin = ({ className = "size-full" }: { className?: string }) => (
  <svg viewBox="0 0 32 34" className={`block ${className}`} aria-hidden="true">
    <circle cx="16" cy="18.5" r="15" fill="var(--color-gema-d)" />
    <circle cx="16" cy="15.5" r="15" fill="var(--color-gema)" />
    <circle cx="16" cy="15.5" r="11" fill="none" stroke="var(--color-gema-d)" strokeWidth="1.8" />
    <path d="M12 12v3M20 12v3M11.5 19q4.5 4 9 0" fill="none" stroke="var(--color-tinta)" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

/** Moeda deitada, para empilhar. */
const Flat = () => (
  <svg viewBox="0 0 72 30" className="block w-full" aria-hidden="true">
    <path d="M2 11v8c0 6 15 10 34 10s34-4 34-10v-8Z" fill="var(--color-gema-d)" />
    <path d="M14 21v6M26 24v5M36 24.500v5M46 24v5M58 21v6" stroke="var(--color-tinta)" strokeOpacity=".28" strokeWidth="2" />
    <ellipse cx="36" cy="11" rx="34" ry="10" fill="var(--color-gema)" />
    <ellipse cx="36" cy="11" rx="25" ry="6.5" fill="none" stroke="var(--color-gema-d)" strokeWidth="2" />
  </svg>
);

const coinsFor = (amount: number) => Math.max(1, Math.min(13, Math.round(Math.sqrt(amount) * 0.62)));

function Layer({ i, total, sway }: { i: number; total: number; sway: MotionValue<number> }) {
  // Quanto mais alta a moeda, mais ela fica para trás no arrasto: a pilha entorta.
  const x = useTransform(sway, (v) => v * (i / 5) ** 1.5);
  const rotate = useTransform(sway, (v) => v * i * 0.09);
  return (
    <motion.span className={`absolute inset-x-0 ${total > 6 ? "bamba" : ""}`} style={{ bottom: i * 9, x, rotate, zIndex: i, ["--b" as string]: `${(i / total) ** 1.6 * total * 0.42}px` }}>
      <motion.span className="block" initial={{ y: -26, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", stiffness: 520, damping: 22, delay: Math.min(i, 8) * 0.018 }}>
        <span className="block" style={{ marginLeft: `${((i * 7) % 5) - 2}px` }}>
          <Flat />
        </span>
      </motion.span>
    </motion.span>
  );
}

/** Quanto precisa arrastar para o lado antes de valer. */
const REACH = 56;

/**
 * A pilha que se arrasta para um dos lados. É um atalho gostoso: os botões Vai e Não vai fazem
 * exatamente o mesmo, então quem não arrasta (ou usa teclado) não perde nada.
 */
export function Pilha({ amount, disabled, allowed, onOver, onDrop }: { amount: number; disabled: boolean; allowed: (side: Side) => boolean; onOver: (side: Side | null) => void; onDrop: (side: Side) => void }) {
  const reduce = useReducedMotion();
  const { play } = useSound();
  const x = useMotionValue(0);
  const speed = useVelocity(x);
  const raw = useTransform(speed, (v) => (reduce ? 0 : Math.max(-26, Math.min(26, -v / 45))));
  const sway = useSpring(raw, { stiffness: 210, damping: 9 });
  const over = useRef<Side | null>(null);
  const n = coinsFor(amount);
  const sideAt = (dx: number): Side | null => {
    const side = dx < -REACH ? "vai" : dx > REACH ? "nao" : null;
    return side && allowed(side) ? side : null;
  };
  const set = (side: Side | null) => {
    if (over.current === side) return;
    over.current = side;
    if (side) play("coin");
    onOver(side);
  };
  return (
    <motion.div
      className={`relative z-10 mx-auto w-[68px] touch-none ${disabled ? "opacity-40" : "cursor-grab active:cursor-grabbing"}`}
      style={{ x, height: 30 + (n - 1) * 9 }}
      drag={!disabled}
      dragSnapToOrigin
      dragMomentum={false}
      dragElastic={1}
      dragConstraints={{ left: -190, right: 190, top: -330, bottom: 20 }}
      whileDrag={{ scale: 1.12 }}
      onDragStart={() => play("tap")}
      onDrag={(_, i) => set(sideAt(i.offset.x))}
      onDragEnd={(_, i) => {
        const side = sideAt(i.offset.x);
        set(null);
        if (side) onDrop(side);
      }}
      aria-hidden="true"
      data-pilha
    >
      {Array.from({ length: n }, (_, i) => (
        <Layer key={i} i={i} total={n} sway={sway} />
      ))}
    </motion.div>
  );
}
