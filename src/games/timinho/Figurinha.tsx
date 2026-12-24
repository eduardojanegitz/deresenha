"use client";

import { motion, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect } from "react";
import { PIECES, type Mood } from "@/brand/Piece";
import { PODERES, TIMINHO } from "@/content/timinho";
import { seeded } from "@/engine/core";
import { AVISO_VETO, type CartaVista } from "@/engine/timinho";
import type { Raridade } from "@/engine/timinho-baralho";
import { FitText } from "@/ui/FitText";
import { Craque } from "./Craque";
import "./figurinha.css";

/**
 * A figurinha. O material conta a raridade: papel amassado, papel brilhante, metal e holográfica.
 * O selo repete a informação em texto e em marquinhas, para não depender da cor.
 * Todas as medidas são em `cqw` (largura da própria carta): ela serve de 100 a 400 px.
 */
export const RARIDADE_NOME: Record<Raridade, string> = { lenda: "Lenda", craque: "Craque", titular: "Titular", bagre: "Bagre" };
const MARCAS: Record<Raridade, number> = { lenda: 4, craque: 3, titular: 2, bagre: 1 };
const HUMOR: Record<Raridade, Mood> = { lenda: "happy", craque: "happy", titular: "neutral", bagre: "sad" };

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** Papel amassado: uma malha torta de triângulos, uns mais claros e outros mais escuros. */
const AMASSADO = (() => {
  const rng = seeded(41);
  const [cols, rows] = [5, 7];
  const ponto = Array.from({ length: (cols + 1) * (rows + 1) }, (_, i) => {
    const [c, l] = [i % (cols + 1), Math.floor(i / (cols + 1))];
    const solto = (n: number, max: number) => (n === 0 || n === max ? 0 : (rng() - 0.5) * 15);
    return [c * 20 + solto(c, cols), l * 20 + solto(l, rows)] as const;
  });
  const p = (c: number, l: number) => ponto[l * (cols + 1) + c]!.map((v) => v.toFixed(1)).join(" ");
  let faces = "";
  for (let l = 0; l < rows; l++)
    for (let c = 0; c < cols; c++) {
      const cantos = rng() < 0.5 ? [[p(c, l), p(c + 1, l), p(c, l + 1)], [p(c + 1, l), p(c + 1, l + 1), p(c, l + 1)]] : [[p(c, l), p(c + 1, l), p(c + 1, l + 1)], [p(c, l), p(c + 1, l + 1), p(c, l + 1)]];
      for (const t of cantos) faces += `<path d="M${t.join("L")}Z" fill="${rng() < 0.5 ? "#fff" : "#3b2a18"}" opacity="${(0.03 + rng() * 0.17).toFixed(2)}"/>`;
    }
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 140" preserveAspectRatio="none">${faces}</svg>`);
})();

/** Estrelinhas e bolinhas recortadas: por onde o arco-íris da holográfica aparece mais forte. */
const RECORTE = svgUrl(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60" width="60" height="60"><rect width="60" height="60" fill="#fff" opacity=".38"/><path d="M15 5l3 7 7 1-5 5 1 7-6-3.500-6 3.500 1-7-5-5 7-1Z"/><circle cx="45" cy="15" r="6"/><rect x="8" y="38" width="14" height="13" rx="4"/><path d="M45 36l9 16H36Z" stroke="#000" stroke-width="3" stroke-linejoin="round"/></svg>`,
);

/* ---------- inclinação ---------- */

/** Dedo, mouse e, onde não precisa pedir licença, a inclinação do celular. */
function useInclinacao(ligada: boolean) {
  const x = useSpring(0.5, { stiffness: 260, damping: 22 });
  const y = useSpring(0.5, { stiffness: 260, damping: 22 });
  const rotateY = useTransform(x, [0, 1], [-15, 15]);
  const rotateX = useTransform(y, [0, 1], [13, -13]);
  const mx = useTransform(x, (v) => `${(v * 100).toFixed(1)}%`);
  const my = useTransform(y, (v) => `${(v * 100).toFixed(1)}%`);

  useEffect(() => {
    if (!ligada || typeof DeviceOrientationEvent === "undefined") return;
    // O iPhone pede permissão numa janela feia: lá, só o dedo.
    if ("requestPermission" in DeviceOrientationEvent) return;
    let base: { b: number; g: number } | null = null;
    const vira = (e: DeviceOrientationEvent) => {
      if (e.beta === null || e.gamma === null) return;
      // A posição em que a pessoa já segura o celular é o centro.
      base ??= { b: e.beta, g: e.gamma };
      const faixa = (v: number) => Math.min(1, Math.max(0, 0.5 + v / 44));
      x.set(faixa(e.gamma - base.g));
      y.set(faixa(e.beta - base.b));
    };
    window.addEventListener("deviceorientation", vira);
    return () => window.removeEventListener("deviceorientation", vira);
  }, [ligada, x, y]);

  const mexe = (e: React.PointerEvent) => {
    if (!ligada) return;
    const r = e.currentTarget.getBoundingClientRect();
    x.set(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
    y.set(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)));
  };
  const solta = () => {
    x.set(0.5);
    y.set(0.5);
  };
  return { style: { rotateX, rotateY, "--mx": mx, "--my": my }, eventos: { onPointerMove: mexe, onPointerDown: mexe, onPointerLeave: solta, onPointerUp: (e: React.PointerEvent) => e.pointerType === "touch" && solta() } };
}

/* ---------- frente e verso ---------- */

function Selo({ raridade }: { raridade: Raridade }) {
  return (
    <span className="fig-selo">
      <span className="fig-marcas" aria-hidden="true">
        {Array.from({ length: MARCAS[raridade] }, (_, i) => (
          <svg key={i} viewBox="0 0 12 12">
            {raridade === "lenda" ? <path d="M6 .8l1.600 3.500 3.800.4-2.800 2.600.8 3.700L6 9.100 2.600 11l.8-3.700L.6 4.700l3.800-.4Z" /> : <circle cx={6} cy={6} r={4.6} />}
          </svg>
        ))}
      </span>
      {RARIDADE_NOME[raridade]}
    </span>
  );
}

const SIGLAS = [
  ["chute", "Chute"],
  ["marcacao", "Marcação"],
  ["folego", "Fôlego"],
] as const;

/** O "que" e o ponto já vêm da carta: tira os de quem escreveu a frase inteira. */
const limpa = (frase: string) => frase.trim().replace(/^(?:…|\.{3})?\s*que\s+/i, "").replace(/\.+$/, "");

/** `mini`: cartas pequenas, lado a lado. A frase só aparece nelas quando não há números. */
export function Frente({ carta, mini = false }: { carta: CartaVista; mini?: boolean }) {
  // Vetada perde o material também: nada nela pode lembrar de quem era.
  const r = carta.vetada ? null : carta.raridade;
  const cor = PIECES[carta.cor ?? "tijolo"];
  const comFrase = !mini || !carta.atributos;
  return (
    <div className="fig" data-raridade={r ?? (carta.vetada ? "bagre" : "surpresa")} data-mini={mini || undefined} style={{ "--amigo": cor.c, "--amigo-d": cor.d, "--amigo-t": cor.t, "--amassado": AMASSADO, "--recorte": RECORTE } as React.CSSProperties}>
      <div className="fig-corpo">
        {r === "lenda" && <div className="fig-holo" />}
        <div className="fig-topo">
          <span className="fig-epoca">{carta.epoca || "Reserva"}</span>
          {r && <Selo raridade={r} />}
        </div>
        <div className="fig-janela">
          <div className="fig-raios" />
          {carta.vetada ? (
            <span className="fig-carimbo">{AVISO_VETO}</span>
          ) : (
            <Craque kind={carta.piece ?? "tijolo"} cor={carta.cor} acessorios={carta.acessorios} mood={r ? HUMOR[r] : "neutral"} alive={!mini} className={`fig-craque ${carta.piece !== "meialua" && !carta.acessorios.some((a) => a !== "gravata" && a !== "avental") ? "fig-gorro" : ""}`} />
          )}
          {r === "lenda" && <div className="fig-holo fig-holo-janela" />}
        </div>
        {!carta.vetada && (
          <div className="fig-texto">
            <FitText text={carta.nome} min={mini ? 11 : 18} max={mini ? 25 : 58} minHeight={mini ? "17cqw" : "20cqw"} className="fig-nome" />
            <span className="fig-apelido">{carta.apelido}</span>
            {comFrase && <span className="fig-frase">…que {limpa(carta.frase)}.</span>}
          </div>
        )}
        {carta.atributos && (
          <dl className="fig-numeros">
            {SIGLAS.map(([k, nome]) => (
              <div key={k}>
                <dt>{mini ? nome.slice(0, 3) : nome}</dt>
                <dd className="num">{carta.atributos![k]}</dd>
                <span className="fig-barra" aria-hidden="true">
                  <i style={{ width: `${carta.atributos![k]}%` }} />
                </span>
              </div>
            ))}
          </dl>
        )}
        {carta.poder && !carta.vetada && (
          <span className="fig-poder">
            <b>{PODERES[carta.poder].name}</b>
            {!mini && <span>{PODERES[carta.poder].text}</span>}
          </span>
        )}
        {/* Passa por cima do desenho, mas por baixo dos textos: brilho não pode atrapalhar a leitura. */}
        <div className="fig-brilho" />
      </div>
    </div>
  );
}

export function Verso() {
  return (
    <div className="fig fig-verso" aria-hidden="true">
      <div className="fig-corpo">
        <div className="fig-verso-meio">
          <Craque kind="tijolo" mood="sus" className="w-[46cqw]" />
          <span className="fig-nome fig-verso-nome">{TIMINHO.name}</span>
        </div>
      </div>
    </div>
  );
}

/** Carta com frente e verso, que vira e responde ao dedo. */
export function Figurinha({ carta, mini, virada = true, inclina = false, className = "" }: { carta: CartaVista; mini?: boolean; virada?: boolean; inclina?: boolean; className?: string }) {
  const reduce = !!useReducedMotion();
  const tilt = useInclinacao(inclina && !reduce);
  return (
    <div className={`fig-cena ${className}`} {...tilt.eventos}>
      <motion.div className="fig-vira" style={reduce ? undefined : tilt.style}>
        <motion.div className="fig-vira" initial={false} animate={{ rotateY: virada ? 0 : 180 }} transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 190, damping: 17 }}>
          <div className="fig-lado" aria-hidden={!virada}>
            <Frente carta={carta} mini={mini} />
          </div>
          <div className="fig-lado fig-lado-verso">
            <Verso />
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}
