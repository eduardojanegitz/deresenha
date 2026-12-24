"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Side } from "@/engine/bolsa-preco";
import { joinNames } from "@/engine/core";
import { useSound } from "@/ui/sound";
import { Gangorra, type Rider, type Stage } from "./Gangorra";
import { plain, SIDE_UI } from "./util";

type Step = "silencio" | Stage;
/** Silêncio, tremor, queda e só então as caretas: um momento de cada vez. */
const PLAN: [Step, number][] = [["silencio", 0], ["treme", 1100], ["caiu", 2700], ["final", 3700]];

/** O instante em que o palpite acaba. `net` é o que a pessoa ganhou ou perdeu (nulo: não apostou). */
export function Resolucao({ text, result, chance, riders, net, onReveal, actions, tv = false }: { text: string; result: Side; chance: number; riders: Rider[]; net: number | null; /** A queda acabou: já pode mostrar o saldo novo. */ onReveal?: () => void; actions?: React.ReactNode; /** No telão as medidas seguem a letra da tela. */ tv?: boolean }) {
  const reduce = useReducedMotion();
  const { play } = useSound();
  const [step, setStep] = useState<Step>(reduce ? "final" : "silencio");
  const sound = useRef(play);
  sound.current = play;
  useEffect(() => {
    if (reduce) return;
    const ids = PLAN.slice(1).map(([s, at]) => window.setTimeout(() => setStep(s), at));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [reduce]);
  const reveal = useRef(onReveal);
  reveal.current = onReveal;
  useEffect(() => {
    if (step === "final") reveal.current?.();
  }, [step]);
  const won = net !== null && net > 0;
  useEffect(() => {
    if (step === "treme") sound.current("creak");
    if (step === "caiu") sound.current("fall");
    if (step === "final") sound.current(won || net === null ? "jackpot" : "miss");
  }, [step, won, net]);

  // Na revelação, cada pessoa aparece uma vez, com tudo que apostou.
  const people = [...riders.reduce((m, r) => {
    const key = r.real?.name ?? String(r.n);
    const was = m.get(key);
    return m.set(key, was ? { ...was, amount: was.amount + r.amount } : r);
  }, new Map<string, Rider>()).values()];
  const names = (side: Side) => people.filter((r) => r.side === side && r.real).map((r) => (r.real!.me ? "você" : r.real!.name));
  const right = names(result);
  const wrong = names(result === "vai" ? "nao" : "vai");
  const fell = step === "caiu" || step === "final";
  const done = step === "final";

  return (
    <div className={`grid text-center ${tv ? "gap-[.6em]" : "gap-4 py-4"}`} role="status">
      <motion.p className={`font-display leading-tight font-black text-balance [overflow-wrap:anywhere] ${tv ? "text-[2.7em]" : "text-[clamp(23px,6.2vw,34px)]"}`} animate={{ opacity: step === "treme" ? 0.35 : 1 }}>
        {text}
      </motion.p>
      <div className={`relative ${tv ? "mx-auto w-[29em] pt-[6.5em]" : "pt-[clamp(92px,24vw,150px)]"}`}>
        {/* Luz baixa enquanto ninguém sabe. */}
        <motion.div animate={{ opacity: step === "silencio" ? 0.42 : step === "treme" ? 0.75 : 1 }} transition={{ duration: step === "caiu" ? 0.05 : 0.5 }}>
          <Gangorra chance={chance} riders={people} stage={step === "silencio" ? "treme" : step} result={result} label={false} />
        </motion.div>
        <AnimatePresence>
          {fell && (
            <motion.b key="deu" className={`letreiro absolute inset-x-0 top-0 ${tv ? "text-[6em]" : "text-[clamp(56px,17vw,92px)]"}`} initial={reduce ? { opacity: 0 } : { scale: 2.6, opacity: 0, rotate: -9 }} animate={{ scale: 1, opacity: 1, rotate: -3 }} transition={{ type: "spring", stiffness: 420, damping: 19 }}>
              {result === "vai" ? "Foi!" : "Não foi!"}
            </motion.b>
          )}
        </AnimatePresence>
      </div>
      <motion.div className={`grid content-start justify-items-center gap-3 ${tv ? "min-h-[4em]" : "min-h-[190px]"}`} initial={false} animate={{ opacity: done ? 1 : 0, y: done || reduce ? 0 : 14 }} // Escondido de verdade: leitor de tela e Tab também não podem saber antes da queda.
        style={{ visibility: done ? "visible" : "hidden" }}>
        {net !== null && (
          <p className="font-display text-[26px] leading-tight font-black">
            {won ? "Eu avisei!" : net === 0 ? "Saiu no zero a zero" : "Deu ruim"}{" "}
            {net !== 0 && (
              <span className="num rounded-full px-3 py-0.5 text-[var(--color-tinta)]" style={{ background: won ? "var(--color-gema)" : "var(--color-sup-2)" }}>
                {won ? "+" : "−"}
                {plain(Math.abs(net))}
              </span>
            )}
          </p>
        )}
        <p className={`leading-snug ${tv ? "text-[1.7em] font-semibold" : "max-w-[34ch] text-[17px]"}`}>
          {right.length > 0 ? `No ${SIDE_UI[result].label}: ${joinNames(right)}. ` : "Ninguém acertou. "}
          {wrong.length > 0 && `De bolso vazio: ${joinNames(wrong)}.`}
        </p>
        {actions && <div className="mt-1 grid w-full max-w-[420px] gap-2">{actions}</div>}
      </motion.div>
    </div>
  );
}
