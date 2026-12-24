"use client";

import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform } from "motion/react";
import { useRef, useState } from "react";
import { TIMINHO } from "@/content/timinho";
import { useSound } from "@/ui/sound";
import { Craque } from "./Craque";
import { SONS } from "./sons";

/** Onde fica o picote, em porcentagem da altura. */
const CORTE = 15.6;

/**
 * O pacotinho. O dedo passa por cima do picote e a tira vai soltando junto, para os dois lados.
 * Passou da metade, ele termina sozinho; soltou antes, a tira volta. No teclado, Enter abre.
 */
export function Pacotinho({ epoca, onAbrir }: { epoca: string; onAbrir: () => void }) {
  const reduce = !!useReducedMotion();
  const { play } = useSound();
  const [mexeu, setMexeu] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [sentido, setSentido] = useState<1 | -1>(1);
  const inicio = useRef<number | null>(null);
  const dente = useRef(0);
  const feito = useRef(false);
  const p = useMotionValue(0);

  // Pedaço solto e pedaço ainda preso são a mesma tira, cortada no ponto em que o dedo está.
  const solto = useTransform(p, (v) => (sentido === 1 ? `inset(-60% ${100 - v * 100}% 0 -20%)` : `inset(-60% -20% 0 ${100 - v * 100}%)`));
  const preso = useTransform(p, (v) => (sentido === 1 ? `inset(0 0 0 ${v * 100}%)` : `inset(0 ${v * 100}% 0 0)`));
  const giro = useTransform(p, (v) => -sentido * v * 15);
  const sobe = useTransform(p, (v) => -v * 10);
  const origem = useTransform(p, (v) => `${sentido === 1 ? v * 100 : 100 - v * 100}% 100%`);

  useMotionValueEvent(p, "change", (v) => {
    const n = Math.floor(v * 11);
    if (n > dente.current) play(SONS.rasga);
    dente.current = n;
  });

  const abre = () => {
    if (feito.current) return;
    feito.current = true;
    const fim = () => {
      setAberto(true);
      play(SONS.abriu);
      navigator.vibrate?.(18);
      window.setTimeout(onAbrir, reduce ? 0 : 230);
    };
    if (reduce) return fim();
    animate(p, 1, { duration: 0.2 * (1 - p.get()) + 0.05, ease: "easeOut", onComplete: fim });
  };

  const puxa = (e: React.PointerEvent<HTMLDivElement>) => {
    if (inicio.current === null || feito.current) return;
    const dx = e.clientX - inicio.current;
    if (Math.abs(dx) < 4 && !mexeu) return;
    if (!mexeu) setMexeu(true);
    if (p.get() < 0.06) setSentido(dx < 0 ? -1 : 1);
    const v = Math.max(0, (dx * (p.get() < 0.06 ? Math.sign(dx) : sentido)) / (e.currentTarget.clientWidth * 0.8));
    p.set(Math.min(1, v));
    if (v >= 0.95) abre();
  };
  const larga = () => {
    if (inicio.current === null) return;
    inicio.current = null;
    if (feito.current) return;
    if (p.get() > 0.5) abre();
    else {
      animate(p, 0, { type: "spring", stiffness: 420, damping: 24 });
      setMexeu(false);
    }
  };

  return (
    <motion.div
      role="button"
      tabIndex={0}
      aria-label={`Pacotinho: ${epoca}. Passe o dedo para rasgar, ou aperte Enter.`}
      className="pac w-full rounded-lg"
      initial={reduce ? { opacity: 0 } : { y: -160, scale: 0.4, rotate: -14, opacity: 0 }}
      animate={{ y: 0, scale: 1, rotate: 0, opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { y: 260, rotate: 9, opacity: 0, transition: { duration: 0.32, ease: "easeIn" } }}
      transition={{ type: "spring", stiffness: 330, damping: 19 }}
      whileTap={reduce ? undefined : { scale: 1.03 }}
      onPointerDown={(e) => {
        inicio.current = e.clientX;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={puxa}
      onPointerUp={larga}
      onPointerCancel={larga}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), abre())}
      // Leitores de tela mandam só o clique, sem movimento nenhum.
      onClick={(e) => (e.detail === 0 || reduce) && abre()}
    >
      <div className="absolute inset-0" style={{ filter: "drop-shadow(0 7px 0 rgba(0,0,0,.28))" }}>
        <div className="absolute inset-0" style={{ clipPath: `inset(${CORTE}% -10% -10% -10%)` }}>
          <div className="pac-folha" />
        </div>
        {/* A boca do pacote, por onde as cartas saem. */}
        <motion.div className="absolute inset-x-[2%] rounded-[50%] bg-[#5a1730]" style={{ top: `${CORTE - 1.2}%`, height: "3%", opacity: p }} />
      </div>
      <div className="pac-arte">
        <span className="fig-nome" style={{ fontSize: "21cqw", rotate: "-4deg" }}>
          {TIMINHO.name}
        </span>
        <div className="flex w-full items-end justify-center">
          <Craque kind="estrela" cor="tijolo" mood="happy" className="-mr-[5cqw] w-[28cqw] -rotate-6" />
          <Craque kind="tijolo" cor="meialua" mood="wow" alive className="z-1 w-[37cqw]" />
          <Craque kind="capsula" mood="happy" className="-ml-[5cqw] w-[28cqw] rotate-6" />
        </div>
        <span className="pac-epoca">{epoca}</span>
      </div>
      <motion.div className="absolute inset-0" style={{ clipPath: preso, opacity: aberto ? 0 : 1 }}>
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 ${100 - CORTE}% 0)` }}>
          <div className="pac-folha" />
        </div>
      </motion.div>
      <motion.div className="absolute inset-x-0 top-0" style={{ height: `${CORTE}%`, rotate: giro, y: sobe, transformOrigin: origem }} animate={aberto ? { x: sentido * 190, y: -210, rotate: sentido * 75, opacity: 0 } : undefined} transition={{ duration: 0.5, ease: "easeOut" }}>
        <motion.div className="absolute inset-0" style={{ clipPath: solto }}>
          <div className="absolute inset-x-0 top-0" style={{ height: `${10000 / CORTE}%`, clipPath: `inset(0 0 ${100 - CORTE}% 0)` }}>
            <div className="pac-folha" />
          </div>
        </motion.div>
      </motion.div>
      {!aberto && <div className="pac-linha" />}
      {!mexeu && !aberto && !reduce && <div className="pac-dedo" />}
    </motion.div>
  );
}
