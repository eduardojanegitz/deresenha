"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";
import type { CartaVista } from "@/engine/timinho";
import { RARIDADES } from "@/engine/timinho-baralho";
import { Figurinha, RARIDADE_NOME } from "./Figurinha";

/** Todas as figurinhas, das mais raras às mais comuns. `minhas` ganham a marca "Você". */
export function Album({ cartas, minhas = [], abrir, estreito = false }: { cartas: readonly CartaVista[]; minhas?: readonly string[]; abrir: (c: CartaVista) => void; estreito?: boolean }) {
  return (
    <div className="grid gap-7 pt-2">
      {/* No olho, os números ficam escondidos enquanto a pessoa monta: um grupo só. */}
      {[...RARIDADES, null].map((r) => {
        const grupo = cartas.filter((c) => c.raridade === r);
        if (grupo.length === 0) return null;
        return (
          <section key={r ?? "todas"}>
            <h2 className="mb-3">
              {r ? RARIDADE_NOME[r] : "Figurinhas"} <span className="text-[var(--fg-2)]">({grupo.length})</span>
            </h2>
            <div className={`grid grid-cols-2 gap-x-3.5 gap-y-5 sm:grid-cols-3 ${estreito ? "lg:grid-cols-4" : "lg:grid-cols-5 min-[1600px]:grid-cols-6"}`}>
              {grupo.map((c) => (
                <motion.button key={c.id} layout="position" className="relative rounded-2xl text-left" whileTap={{ scale: 0.95 }} transition={{ type: "spring", stiffness: 500, damping: 20 }} onClick={() => abrir(c)} aria-label={`Ver ${c.nome} ${c.apelido}${r ? `, ${RARIDADE_NOME[r]}` : ""}${minhas.includes(c.id) ? ", sua figurinha" : ""}`}>
                  <Figurinha carta={c} mini inclina />
                  {minhas.includes(c.id) && <span className="absolute -top-2 -left-1.5 z-10 -rotate-6 rounded-full bg-[var(--color-chiclete)] px-2.5 py-1 font-display text-[13px] leading-none font-extrabold text-[var(--color-tinta)] shadow-[0_2px_0_var(--color-chiclete-d)]">Você</span>}
                </motion.button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** A figurinha grande na mão. Arrastar o dedo por cima inclina a carta. `children`: botões antes do Fechar. */
export function Ampliada({ carta, onFechar, fechar = "Fechar", children }: { carta: CartaVista | null; onFechar: () => void; fechar?: string; children?: React.ReactNode }) {
  const reduce = !!useReducedMotion();
  const caixa = useRef<HTMLDivElement>(null);
  const aberta = !!carta;
  useEffect(() => {
    if (!aberta) return;
    const antes = document.activeElement as HTMLElement | null;
    // O último botão é sempre o de fechar: Enter sem querer não apaga nem escala ninguém.
    [...(caixa.current?.querySelectorAll<HTMLElement>("button") ?? [])].at(-1)?.focus({ preventScroll: true });
    // Na captura: com a carta aberta dentro de uma folha, Esc fecha só a carta.
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      onFechar();
    };
    window.addEventListener("keydown", tecla, true);
    return () => {
      window.removeEventListener("keydown", tecla, true);
      antes?.focus?.({ preventScroll: true });
    };
  }, [aberta, onFechar]);
  return (
    <AnimatePresence>
      {carta && (
        <motion.div ref={caixa} role="dialog" aria-modal="true" aria-label={`${carta.nome} ${carta.apelido}`} data-tone="noite" className="fixed inset-0 z-[56] grid place-content-center justify-items-center gap-6 px-5 text-[var(--fg)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
          <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--color-noite-3)_88%,transparent)]" onClick={onFechar} />
          {carta.raridade === "lenda" && <div className="lenda-luz pointer-events-none absolute top-1/2 left-1/2 -mt-[380px] -ml-[340px] size-[680px]" />}
          <motion.div className="relative w-[min(78vw,440px,44dvh)] touch-none" initial={reduce ? false : { scale: 0.55, rotate: -7, y: 60 }} animate={{ scale: 1, rotate: 0, y: 0 }} transition={{ type: "spring", stiffness: 340, damping: 19 }}>
            <Figurinha carta={carta} inclina />
          </motion.div>
          <div className="relative flex w-[min(82vw,360px)] gap-3">
            {children}
            <button className="btn btn-ghost" onClick={onFechar}>
              {fechar}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
