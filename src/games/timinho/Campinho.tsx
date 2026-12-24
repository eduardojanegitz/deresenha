"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { VAGA_NOME, VAGAS, type CartaVista, type Vaga } from "@/engine/timinho";
import { Botao } from "./Craque";

/**
 * O campinho de futebol de botão: feltro na mesa, traves de arame, visto de cima e um pouco
 * inclinado. O desenho já sai em perspectiva (`ponto`), e as peças ficam de pé por cima.
 */
const [L, A] = [400, 372];

/** Do campo (0 a 1; o ataque é em cima) para a tela. */
function ponto(u: number, v: number): [number, number] {
  const largura = 250 + 88 * v;
  return [L / 2 + (u - 0.5) * largura, 44 + 284 * v * (0.8 + 0.2 * v)];
}
const caminho = (pts: [number, number][], fecha = true) => `M${pts.map(([u, v]) => ponto(u, v).map((n) => n.toFixed(1)).join(" ")).join("L")}${fecha ? "Z" : ""}`;

const LUGAR: Record<Vaga, [number, number]> = { gol: [0.5, 1], zaga: [0.5, 0.65], "meio-1": [0.17, 0.44], "meio-2": [0.83, 0.44], ataque: [0.5, 0.17] };

/** Trave de arame com a redinha, de pé sobre a linha do fundo. */
function Trave({ v, altura, fundo }: { v: number; altura: number; fundo: number }) {
  const [x1, y] = ponto(0.33, v);
  const [x2] = ponto(0.67, v);
  const malha = Array.from({ length: 9 }, (_, i) => x1 + ((x2 - x1) * (i + 0.5)) / 9);
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g stroke="#fff" strokeWidth={0.9} opacity={0.5}>
        {malha.map((x) => (
          <path key={x} d={`M${x} ${y - altura}L${x + (x - L / 2) * 0.06} ${y - altura * 0.45 + fundo}`} />
        ))}
        {[0.25, 0.5, 0.75, 1].map((t) => (
          <path key={t} d={`M${x1 - 4 * t} ${y - altura + (altura * 0.55 + fundo) * t}H${x2 + 4 * t}`} />
        ))}
      </g>
      <path d={`M${x1} ${y}V${y - altura}H${x2}V${y}`} stroke="var(--color-noite-3)" strokeWidth={6.5} opacity={0.6} transform="translate(0 2.5)" />
      <path d={`M${x1} ${y}V${y - altura}H${x2}V${y}`} stroke="#f3f7f4" strokeWidth={4.6} />
      <path d={`M${x1 + 1} ${y - altura + 1}H${x2 - 1}`} stroke="#aebcb4" strokeWidth={1.3} transform="translate(0 1.2)" />
    </g>
  );
}

function Gramado() {
  const giz = { fill: "none", stroke: "#fff", strokeWidth: 2.6, strokeOpacity: 0.72, strokeDasharray: "7 4.5", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const [cx, cy] = ponto(0.5, 0.5);
  return (
    <svg className="absolute inset-0 size-full overflow-visible" viewBox={`0 0 ${L} ${A}`} aria-hidden="true">
      <defs>
        <pattern id="tim-feltro" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
          <path d="M1 1.500h2.200M4.500 5h1.800" stroke="#fff" strokeWidth={0.7} opacity={0.13} />
          <path d="M4.300 2.500h1.600M1 5.800h1.400" stroke="#000" strokeWidth={0.7} opacity={0.18} />
        </pattern>
        <radialGradient id="tim-luz" cx="50%" cy="30%" r="75%">
          <stop offset="0" stopColor="#fff" stopOpacity={0.16} />
          <stop offset="1" stopColor="#000" stopOpacity={0.16} />
        </radialGradient>
      </defs>
      {/* Bandeja de madeira, com a espessura sólida embaixo. */}
      <path d={caminho([[-0.075, -0.075], [1.075, -0.075], [1.055, 1.06], [-0.055, 1.06]])} fill="#7b4d25" stroke="#7b4d25" strokeWidth={16} strokeLinejoin="round" transform="translate(0 10)" />
      <path d={caminho([[-0.075, -0.075], [1.075, -0.075], [1.055, 1.06], [-0.055, 1.06]])} fill="#c98a4b" stroke="#c98a4b" strokeWidth={16} strokeLinejoin="round" />
      <path d={caminho([[-0.075, -0.075], [1.075, -0.075], [1.055, 1.06], [-0.055, 1.06]])} fill="none" stroke="#e0a868" strokeWidth={3} strokeLinejoin="round" />
      <path d={caminho([[-0.05, -0.05], [1.05, -0.05], [1.035, 1.045], [-0.035, 1.045]])} fill="var(--color-noite-2)" />
      {Array.from({ length: 4 }, (_, i) => (
        <path key={i} d={caminho([[-0.05, i * 0.25], [1.05, i * 0.25], [1.045, i * 0.25 + 0.125], [-0.045, i * 0.25 + 0.125]])} fill="#fff" opacity={0.055} />
      ))}
      <path d={caminho([[-0.05, -0.05], [1.05, -0.05], [1.035, 1.045], [-0.035, 1.045]])} fill="url(#tim-feltro)" />
      <path d={caminho([[-0.05, -0.05], [1.05, -0.05], [1.035, 1.045], [-0.035, 1.045]])} fill="url(#tim-luz)" />
      <path d={caminho([[0, 0], [1, 0], [1, 1], [0, 1]])} {...giz} />
      <path d={caminho([[0, 0.5], [1, 0.5]], false)} {...giz} />
      <ellipse cx={cx} cy={cy} rx={46} ry={33} {...giz} />
      <circle cx={cx} cy={cy} r={3.4} fill="#fff" opacity={0.8} />
      <path d={caminho([[0.24, 0], [0.24, 0.17], [0.76, 0.17], [0.76, 0]], false)} {...giz} />
      <path d={caminho([[0.24, 1], [0.24, 0.84], [0.76, 0.84], [0.76, 1]], false)} {...giz} />
      <Trave v={0} altura={30} fundo={-8} />
    </svg>
  );
}

export type Reacao = "festa" | "poxa" | null;

export function Campinho({ time, alvo, reacao, onVaga, refVaga }: { time: { vaga: Vaga; carta: CartaVista | null }[]; alvo: boolean; reacao: Reacao; onVaga: (v: Vaga) => void; refVaga: (v: Vaga, el: HTMLElement | null) => void }) {
  const reduce = !!useReducedMotion();
  return (
    <div className="relative mx-auto w-full" style={{ aspectRatio: `${L} / ${A}` }}>
      <Gramado />
      {/* De trás para a frente, para quem está perto cobrir quem está longe. */}
      {[...VAGAS].reverse().map((vaga) => {
        const [u, v] = LUGAR[vaga];
        const [x, y] = ponto(u, v);
        const carta = time.find((t) => t.vaga === vaga)?.carta ?? null;
        const escala = 0.84 + v * 0.2;
        return (
          <div key={vaga} className="absolute" style={{ left: `${(x / L) * 100}%`, top: `${(y / A) * 100}%`, width: `${18.5 * escala}%`, marginLeft: `${-9.25 * escala}%` }}>
            <div ref={(el) => refVaga(vaga, el)} className="absolute inset-x-0 aspect-square -translate-y-[78%]">
              <AnimatePresence>
                {carta ? (
                  <motion.div
                    key={carta.id}
                    className="relative size-full origin-bottom"
                    initial={reduce ? { opacity: 0 } : { scaleX: 0.5, scaleY: 0.12, y: 6 }}
                    // Amassa no chão, salta para fora da carta e cai de pé.
                    animate={reduce ? { opacity: 1 } : { scaleX: [0.5, 1.25, 0.84, 0.96, 1.16, 0.97, 1], scaleY: [0.12, 0.45, 1.24, 1.06, 0.8, 1.05, 1], y: [6, 4, -58, -64, 0, -5, 0] }}
                    transition={reduce ? { duration: 0.15 } : { duration: 0.86, times: [0, 0.12, 0.38, 0.5, 0.74, 0.88, 1], ease: "easeInOut" }}
                  >
                    <motion.div
                      className="origin-bottom"
                      animate={reduce || !reacao ? { y: 0, rotate: 0 } : reacao === "festa" ? { y: [0, -16, 0, -9, 0], rotate: [0, -6, 0, 6, 0] } : { rotate: [0, -7, 7, -5, 0], y: 0 }}
                      transition={{ duration: reacao === "festa" ? 0.7 : 0.9, delay: v * 0.12 }}
                    >
                      {carta.piece ? (
                        <Botao kind={carta.piece} cor={carta.cor} acessorios={carta.acessorios} mood={reacao === "festa" ? "happy" : reacao === "poxa" ? "wow" : "neutral"} maos={reacao === "poxa"} alive blinkDelay={v * 4} />
                      ) : (
                        <Botao kind="pino" cor="tijolo" mood="sus" />
                      )}
                    </motion.div>
                    <span className="font-display absolute top-[106%] left-1/2 max-w-[170%] -translate-x-1/2 rounded-full bg-[var(--color-tinta)] px-2 py-0.5 text-center text-[clamp(11px,3.1vw,15px)] min-[1600px]:text-[19px] leading-tight font-extrabold whitespace-nowrap text-white">{carta.vetada ? "Reserva" : carta.nome}</span>
                  </motion.div>
                ) : (
                  <button
                    key="vazia"
                    disabled={!alvo}
                    onClick={() => onVaga(vaga)}
                    aria-label={`Escalar em ${VAGA_NOME[vaga]}${vaga === "meio-1" ? ", esquerda" : vaga === "meio-2" ? ", direita" : ""}`}
                    className="absolute inset-x-[-12%] top-[34%] grid h-[88%] place-items-center disabled:cursor-default"
                  >
                    <span className={`grid h-[74%] w-full place-items-center rounded-[50%] border-[3px] border-dashed ${alvo ? "vaga-alvo border-[var(--color-gema)] bg-[var(--color-gema)]/30" : "border-white/70 bg-black/20"}`}>
                      <span className="font-display text-[clamp(13px,3.6vw,18px)] min-[1600px]:text-[24px] leading-none font-black text-white">{VAGA_NOME[vaga]}</span>
                    </span>
                  </button>
                )}
              </AnimatePresence>
            </div>
          </div>
        );
      })}
      <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" viewBox={`0 0 ${L} ${A}`} aria-hidden="true" opacity={0.55}>
        <Trave v={1.03} altura={24} fundo={6} />
      </svg>
    </div>
  );
}
