"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CartaVista } from "@/engine/timinho";
import { useSound } from "@/ui/sound";
import { ALTO, CampoVivo, type CampoRef } from "./CampoVivo";
import { COMPRIDO, Fisica, LARGO, px } from "./fisica";
import { L, ponto } from "./Gramado";
import { SONS } from "./sons";

/**
 * O fim da campanha em cima da mesa. Derrota: todos saem arrastando o pé, e a pior figurinha fica
 * sozinha no gramado. Campeão: caneca e festa. Sete vitórias: volta olímpica.
 */
const FILA = [[0.5, 0.36], [0.24, 0.5], [0.76, 0.5], [0.36, 0.68], [0.64, 0.68]] as const;
const ORDEM = { bagre: 0, titular: 1, craque: 2, lenda: 3 } as const;
const soma = (c: CartaVista) => (c.atributos ? c.atributos.chute + c.atributos.marcacao + c.atributos.folego : 0);

/** A mais fraca do time: menor raridade e, no empate, a última do sorteio. */
export const piorDoTime = (time: readonly CartaVista[]) => time.map((c, i) => ({ i, n: ORDEM[c.raridade ?? "bagre"] * 1000 + soma(c) })).sort((a, b) => a.n - b.n)[0]!.i;

export function FinalCampo({ time, final }: { time: readonly CartaVista[]; final: "derrota" | "campeao" | "perfeita" }) {
  const reduce = !!useReducedMotion();
  const { play } = useSound();
  const som = useRef(play);
  som.current = play;
  const campo = useRef<CampoRef>(null);
  const caneca = useRef<HTMLDivElement>(null);
  const so = piorDoTime(time);
  const fisica = useMemo(() => new Fisica(FILA), []);
  const [sozinho, setSozinho] = useState(false);

  useEffect(() => {
    const m = fisica;
    const centro = px(0.5, 0.5);
    m.limpa();
    m.discos.forEach((d) => Object.assign(d, { ...d.casa, fora: false, preso: false, torto: 0, z: 0, vx: 0, vy: 0 }));
    let volta = 0;
    let rodando = false;

    if (final === "derrota") {
      if (reduce) {
        m.discos.forEach((d, i) => (i === so ? Object.assign(d, centro) : (d.fora = true)));
        setSozinho(true);
      } else {
        const saem = m.discos.map((_, i) => i).filter((i) => i !== so);
        saem.forEach((i, k) => {
          const d = m.discos[i]!;
          const lado = d.casa.x < LARGO / 2 || (d.casa.x === LARGO / 2 && k % 2 === 0) ? -1 : 1;
          const anda = (n: number) => {
            if (d.x < -34 || d.x > LARGO + 34) return void (d.fora = true);
            // Um passo curto e um tombinho para cada lado: arrastando o pé.
            d.torto = n % 2 ? 9 : -7;
            d.preso = true;
            m.peteleco(i, d.x + lado * 27, d.y + 7);
            if (n % 2 === 0) som.current(SONS.arrasta);
            m.em(0.4, () => anda(n + 1));
          };
          m.em(0.9 + k * 0.45, () => anda(0));
        });
        m.em(2.4, () => m.peteleco(so, centro.x, centro.y));
        m.em(4.6, () => {
          setSozinho(true);
          m.olha(1.42, 0.5, 0.48);
          som.current(SONS.poxa);
        });
        m.em(6.2, () => m.pulinho(so, 7, 0.5));
      }
    } else {
      som.current(SONS.festa);
      if (!reduce) {
        const pulam = (n: number) => {
          if (rodando) return;
          m.discos.forEach((_, i) => m.em(i * 0.09, () => !rodando && m.pulinho(i, 26 + (i % 2) * 8, 0.42)));
          m.em(0.85, () => pulam(n + 1));
        };
        m.em(0.3, () => pulam(0));
        if (final === "perfeita")
          m.em(3.4, () => {
            rodando = true;
            som.current(SONS.festa);
          });
      }
    }

    let quadro = 0;
    let antes = performance.now();
    const roda = (agora: number) => {
      const dt = Math.min(0.05, (agora - antes) / 1000);
      antes = agora;
      m.passo(dt);
      let taca = { ...px(0.5, 0.17), z: 0 };
      if (rodando) {
        // Volta olímpica: em fila pela beirada, e quem vai na frente leva a caneca na cabeça.
        volta += dt;
        const solta = Math.min(1, volta / 0.9);
        m.discos.forEach((d, i) => {
          const a = -Math.PI / 2 - volta * 1.15 + i * 0.52;
          const [x, y] = [LARGO * (0.5 + 0.41 * Math.cos(a)), COMPRIDO * (0.52 + 0.36 * Math.sin(a))];
          d.preso = true;
          d.x += (x - d.x) * Math.min(1, dt * (2 + solta * 12));
          d.y += (y - d.y) * Math.min(1, dt * (2 + solta * 12));
          d.z = Math.abs(Math.sin(volta * 7 + i)) * 11;
          d.torto = Math.sin(volta * 7 + i) * 7;
        });
        const lider = m.discos[0]!;
        taca = { x: taca.x + (lider.x - taca.x) * solta, y: taca.y + (lider.y + 1 - taca.y) * solta, z: (lider.z + 48) * solta };
      }
      if (caneca.current) {
        const [x, y] = ponto(taca.x / LARGO, taca.y / COMPRIDO, ALTO);
        caneca.current.style.left = `${(x / L) * 100}%`;
        caneca.current.style.top = `${((y - taca.z) / ALTO) * 100}%`;
        caneca.current.style.zIndex = String(rodando ? 700 : 8);
      }
      campo.current?.desenha();
      quadro = requestAnimationFrame(roda);
    };
    quadro = requestAnimationFrame(roda);
    return () => cancelAnimationFrame(quadro);
  }, [fisica, final, reduce, so]);

  const feliz = final !== "derrota";
  return (
    <div className="relative">
      <CampoVivo ref={campo} fisica={fisica} time={time} adversario={null} roupa={{ humor: (i) => (feliz ? "happy" : i === so ? (sozinho ? "sad" : "wow") : "sad"), destaque: sozinho ? so : null, balao: null }}>
        {feliz && (
          <div ref={caneca} className="absolute w-[19%] -translate-x-1/2 -translate-y-[88%]">
            <Caneca />
          </div>
        )}
        <div className="tim-holofote" data-aceso={sozinho || undefined} />
      </CampoVivo>
      {feliz && !reduce && <Papel tudo={final === "perfeita"} />}
    </div>
  );
}

/** A taça da turma: uma caneca de louça com fita. */
export function Caneca() {
  return (
    <svg viewBox="0 0 70 72" className="tim-caneca h-auto w-full overflow-visible" aria-hidden="true" strokeLinejoin="round" strokeLinecap="round">
      <ellipse cx={31} cy={67} rx={26} ry={5} fill="#000" opacity={0.28} />
      <path d="M50 24h6a10 10 0 0 1 0 24h-7" fill="none" stroke="#14241e" strokeWidth={10} />
      <path d="M50 24h6a10 10 0 0 1 0 24h-7" fill="none" stroke="#ffc23d" strokeWidth={5.500} />
      <path d="M9 14h43v41a10 10 0 0 1-10 10H19a10 10 0 0 1-10-10Z" fill="#ffc23d" stroke="#14241e" strokeWidth={2.600} />
      <path d="M43 16v44a9 9 0 0 0 7-6V16Z" fill="#d99a12" />
      <ellipse cx={30.500} cy={14} rx={21.500} ry={6} fill="#fff0c9" stroke="#14241e" strokeWidth={2.600} />
      <ellipse cx={30.500} cy={15} rx={16.500} ry={3.600} fill="#7b4d25" />
      <path d="M26 29l3 6 6.500.8-4.800 4.500 1.300 6.500-6-3.200-6 3.200 1.300-6.500-4.800-4.500 6.500-.8Z" fill="#fff" stroke="#14241e" strokeWidth={2} />
      <path d="M15 22v22" stroke="#fff" strokeWidth={3.500} opacity={0.7} />
    </svg>
  );
}

const CORES = ["var(--color-gema)", "var(--color-chiclete)", "var(--color-ceu)", "var(--color-menta)", "var(--color-lilas)", "#fff"];
/** Chuva de papel picado na tela inteira. */
function Papel({ tudo }: { tudo: boolean }) {
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden="true">
      {Array.from({ length: tudo ? 70 : 34 }, (_, i) => (
        <i key={i} className="tim-papel" style={{ left: `${(i * 37.7) % 100}%`, background: CORES[i % CORES.length], animationDuration: `${2.6 + ((i * 13) % 20) / 10}s`, animationDelay: `${((i * 29) % 34) / 10}s`, animationIterationCount: tudo ? 4 : 2, width: 8 + (i % 3) * 3 }} />
      ))}
    </div>
  );
}
