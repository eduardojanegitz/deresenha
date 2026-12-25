"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ADVERSARIOS, TIMINHO, type Adversario } from "@/content/timinho";
import type { CartaVista } from "@/engine/timinho";
import type { CobrancaCena, Roteiro } from "@/engine/timinho-narracao";
import type { Fase, Jogo } from "@/engine/timinho-partida";
import { useSound } from "@/ui/sound";
import { Aro, CampoVivo } from "./CampoVivo";
import { SONS } from "./sons";
import { usePartida, type Placar } from "./usePartida";
import "./partida.css";

export const FASE_NOME: Record<Fase, string> = { grupo: "Fase de grupos", oitavas: "Oitavas", quartas: "Quartas", semifinal: "Semifinal", final: "Final" };
export const adversarioDe = (j: Pick<Jogo, "adversario">): Adversario => ADVERSARIOS.find((a) => a.id === j.adversario)!;

/** Plaquinha de número que vira na mão, como nos placares de clube. */
function Placa({ n, rosa = false }: { n: number; rosa?: boolean }) {
  const reduce = !!useReducedMotion();
  const { play } = useSound();
  const antes = useRef(n);
  useEffect(() => {
    if (antes.current !== n) play(SONS.placa);
    antes.current = n;
  }, [n, play]);
  return (
    <span className="tim-placa" data-rosa={rosa || undefined}>
      <span className="tim-placa-argolas" />
      <AnimatePresence initial={false}>
        <motion.span
          key={n}
          className="tim-placa-folha num"
          initial={{ rotateX: 0 }}
          animate={{ rotateX: 0, zIndex: 1 }}
          // A folha velha levanta e cai por trás; a nova já estava embaixo.
          exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { rotateX: 105, zIndex: 2, opacity: [1, 1, 0], transition: { duration: 0.34, ease: "easeIn" } }}
        >
          {n}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** `lados`: os nomes de um jogo do mata-mata. Sem eles, é o nosso time contra o adversário da campanha. */
export function Letreiro({ jogo, p, cobrancas, lados }: { jogo: Jogo; p: Placar; cobrancas: readonly CobrancaCena[]; lados?: { a: string; b: string; aro: boolean } }) {
  const [a, b] = lados ? [lados.a, lados.b] : [TIMINHO.name, adversarioDe(jogo).name];
  const penal = p.cobradas > 0 || p.fase === "penaltis";
  return (
    <div className="tim-letreiro">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        <b className="tim-lado text-right">
          {a}
          {lados?.aro && <Aro lado="a" className="mt-1 ml-auto block w-[2em]" />}
        </b>
        <span className="flex items-center gap-2" aria-hidden="true">
          <Placa n={p.nos} />
          <span className="font-display text-[1.25em] font-black text-[var(--color-noite-fg-2)]">×</span>
          <Placa n={p.eles} rosa />
        </span>
        <b className="tim-lado">
          {b}
          {lados?.aro && <Aro lado="b" className="mt-1 block w-[2em]" />}
        </b>
      </div>
      <span className="sr-only" role="status">
        {a} {p.nos}, {b} {p.eles}
      </span>
      <div className="tim-info mt-1.5 flex min-h-[26px] items-center justify-center gap-3 text-[14px] font-semibold text-[var(--color-noite-fg-2)]">
        {penal ? (
          <Marcas cobrancas={cobrancas.slice(0, p.cobradas)} />
        ) : (
          <span className="num">
            {FASE_NOME[jogo.fase]} · {p.fase === "fim" ? "Fim de jogo" : p.min === 0 ? "Começa agora" : p.min === 1 ? "1 minuto" : `${p.min} minutos`}
          </span>
        )}
      </div>
    </div>
  );
}

/** Uma bolinha por cobrança: cheia com ✓ entrou, vazada com × não entrou. */
export function Marcas({ cobrancas }: { cobrancas: readonly { nosso: boolean; entrou: boolean }[] }) {
  const fila = (nosso: boolean) => {
    const l = cobrancas.filter((c) => c.nosso === nosso);
    // Passou de cinco? Mostra só as mais recentes.
    const corta = Math.max(0, l.length - 5);
    return Array.from({ length: 5 }, (_, i) => l[i + corta]);
  };
  return (
    <span className="flex items-center gap-4" role="img" aria-label={`Pênaltis: ${cobrancas.filter((c) => c.nosso && c.entrou).length} a ${cobrancas.filter((c) => !c.nosso && c.entrou).length}`}>
      {[true, false].map((nosso) => (
        <span key={String(nosso)} className="flex gap-1">
          {fila(nosso).map((c, i) => (
            <span key={i} className={`grid size-[22px] place-items-center rounded-full border-2 text-[14px] leading-none font-black ${!c ? "border-white/25" : c.entrou ? "border-[var(--color-menta)] bg-[var(--color-menta)] text-[var(--color-tinta)]" : "border-[var(--color-chiclete)] text-[var(--color-chiclete)]"}`}>
              {c ? (c.entrou ? "✓" : "×") : ""}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

/** O balão do narrador. Altura fixa, para o campo não pular quando a frase muda. */
export function Narrador({ texto, forte }: { texto: string | null; forte?: boolean }) {
  const reduce = !!useReducedMotion();
  return (
    <div className="tim-narrador" data-forte={forte || undefined}>
      <svg className="tim-radio" viewBox="0 0 48 44" aria-hidden="true">
        <path d="M14 11L33 3" stroke="#aebcb4" strokeWidth={3} strokeLinecap="round" />
        <rect x={3} y={13} width={42} height={29} rx={8} fill="#8f1d20" />
        <rect x={3} y={10} width={42} height={29} rx={8} fill="#e2434b" stroke="#14241e" strokeWidth={2} />
        <circle cx={16} cy={24.500} r={8} fill="#fff6df" stroke="#14241e" strokeWidth={2} />
        <path d="M11 22h10M10.500 25h11M12 28h8" stroke="#14241e" strokeWidth={1.500} />
        <rect x={28} y={17} width={12} height={6} rx={2} fill="#ffc23d" stroke="#14241e" strokeWidth={1.600} />
        <circle cx={31} cy={30.500} r={2.600} fill="#fff6df" stroke="#14241e" strokeWidth={1.500} />
        <circle cx={38} cy={30.500} r={2.600} fill="#fff6df" stroke="#14241e" strokeWidth={1.500} />
      </svg>
      <div className="grid min-w-0 items-center" aria-live="polite">
        <AnimatePresence initial={false} mode="popLayout">
          {texto && (
            <motion.p key={texto} className="[overflow-wrap:anywhere]" initial={reduce ? false : { opacity: 0, y: 14, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ type: "spring", stiffness: 520, damping: 26 }}>
              {texto}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function Golaco({ quando }: { quando: string | null }) {
  const reduce = !!useReducedMotion();
  return (
    <AnimatePresence>
      {quando && (
        <motion.div key={quando} className="tim-gol" initial={reduce ? { opacity: 0 } : { scale: 0.2, rotate: -16, opacity: 0 }} animate={{ scale: 1, rotate: -5, opacity: 1 }} exit={{ opacity: 0, scale: 1.15, transition: { duration: 0.16 } }} transition={{ type: "spring", stiffness: 480, damping: 15 }} aria-hidden="true">
          <span className="fig-nome">GOL!</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Um jogo do mata-mata, igual no telão e nos celulares. Quem manda no tempo é o servidor: aqui não há
 * botões, e quem abre no meio vê o jogo mais rápido, para acabar junto com os outros.
 */
export function Confronto({ jogo, roteiro, casa, fora, semente, veloz, resta }: { jogo: Jogo; roteiro: Roteiro; casa: { nome: string; time: readonly CartaVista[] }; fora: { nome: string; time: readonly CartaVista[] } | null; semente: number; veloz: number; resta: number }) {
  const [v] = useState(() => {
    const total = [...roteiro.cenas, ...roteiro.cobrancas].reduce((t, c) => t + c.dur, 0);
    return Math.min(4, Math.max(veloz, total / Math.max(1, resta / 1000 - 3.5)));
  });
  const { fisica, campo, placar, roupa } = usePartida({ jogo, roteiro, time: casa.time, duelo: !!fora, semente, veloz: v, onFim: nada });
  const adversario = fora ? null : adversarioDe(jogo);
  return (
    <div className="tim-partida tim-confronto">
      <Letreiro jogo={jogo} p={placar} cobrancas={roteiro.cobrancas} lados={{ a: casa.nome, b: fora?.nome ?? adversario!.name, aro: !!fora }} />
      <div className="tim-campo">
        <CampoVivo ref={campo} fisica={fisica} time={casa.time} adversario={adversario} rival={fora?.time} roupa={roupa} />
        <Golaco quando={placar.gol && (fora || placar.gol === "nos") ? `${placar.nos}-${placar.eles}` : null} />
      </div>
      <Narrador texto={placar.texto} forte={!!placar.gol && (!!fora || placar.gol === "nos")} />
    </div>
  );
}
const nada = () => {};

/** Uma partida inteira. No fim, os botões dão lugar ao "Seguir". */
export function Partida({ jogo, roteiro, time, semente, veloz, setVeloz, seguir, onSeguir }: { jogo: Jogo; roteiro: Roteiro; time: readonly CartaVista[]; semente: number; veloz: number; setVeloz: (v: number) => void; seguir: string; onSeguir: () => void }) {
  const [fim, setFim] = useState(false);
  const { fisica, campo, placar, pular, roupa } = usePartida({ jogo, roteiro, time, semente, veloz, onFim: () => setFim(true) });
  const botao = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (fim) botao.current?.focus({ preventScroll: true });
  }, [fim]);
  return (
    <div className="tim-partida">
      <Letreiro jogo={jogo} p={placar} cobrancas={roteiro.cobrancas} />
      <div className="tim-campo">
        <CampoVivo ref={campo} fisica={fisica} time={time} adversario={adversarioDe(jogo)} roupa={roupa} />
        <Golaco quando={placar.gol === "nos" ? `${placar.nos}` : null} />
      </div>
      <Narrador texto={placar.texto} forte={placar.gol === "nos"} />
      <div className="tim-botoes">
        {fim ? (
          <button ref={botao} className="btn btn-gema" onClick={onSeguir}>
            {seguir}
          </button>
        ) : (
          <>
            <button className="btn btn-ghost" aria-pressed={veloz > 1} onClick={() => setVeloz(veloz > 1 ? 1 : 2)}>
              {veloz > 1 ? "Velocidade normal" : "Acelerar"}
            </button>
            <button className="btn btn-ghost" onClick={pular}>
              Pular
            </button>
          </>
        )}
      </div>
    </div>
  );
}
