"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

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
