"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { VAGA_NOME, VAGAS, type CartaVista, type Vaga } from "@/engine/timinho";
import { Botao } from "./Craque";
import { A, Gramado, L, ponto, Trave } from "./Gramado";

export const LUGAR: Record<Vaga, [number, number]> = { gol: [0.5, 1], zaga: [0.5, 0.57], "meio-1": [0.17, 0.44], "meio-2": [0.83, 0.44], ataque: [0.5, 0.17] };

const Nome = ({ carta, className }: { carta: CartaVista; className: string }) => (
  <span className={`font-display rounded-full bg-[var(--color-tinta)] px-2 py-0.5 text-center text-[clamp(11px,3.1vw,15px)] min-[1600px]:text-[19px] leading-tight font-extrabold whitespace-nowrap text-white ${className}`}>{carta.vetada ? "Reserva" : carta.nome}</span>
);

export type Reacao = "festa" | "poxa" | null;

export function Campinho({ time, alvo, reacao, onVaga, refVaga }: { time: { vaga: Vaga; carta: CartaVista | null }[]; alvo: boolean; reacao: Reacao; onVaga: (v: Vaga) => void; refVaga: (v: Vaga, el: HTMLElement | null) => void }) {
  const reduce = !!useReducedMotion();
  const goleiro = time.find((t) => t.vaga === "gol")?.carta;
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
                    {vaga !== "gol" && <Nome carta={carta} className="absolute top-[106%] left-1/2 -translate-x-1/2" />}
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
      {/* O nome de quem está no gol passa na frente da rede, para dar para ler. */}
      {goleiro && <Nome carta={goleiro} className="absolute top-[95.5%] left-1/2 -translate-x-1/2" />}
    </div>
  );
}
