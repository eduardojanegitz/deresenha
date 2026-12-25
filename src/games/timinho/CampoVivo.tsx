"use client";

import { useReducedMotion } from "motion/react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { PIECES, type Mood } from "@/brand/Piece";
import { Piece } from "@/brand/Piece";
import type { Adversario } from "@/content/timinho";
import type { PieceKind } from "@/engine/core";
import type { CartaVista } from "@/engine/timinho";
import { Botao } from "./Craque";
import type { Balao } from "./encenar";
import { COMPRIDO, LARGO, type Fisica } from "./fisica";
import { Gramado, L, ponto } from "./Gramado";

/** Altura do desenho: o campo da partida é mais comprido que o da montagem. */
export const ALTO = 500;

/* ---------- o adversário ---------- */

const RIVAIS: readonly PieceKind[] = ["bolota", "tijolo", "capsula", "pino", "estrela"];
/** O capitão joga no ataque; os outros são as peças que ele não é. */
export const elenco = (a: Adversario): PieceKind[] => [...RIVAIS.filter((k) => k !== a.capitao.piece).slice(0, 4), a.capitao.piece];

const escura = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 90;
};

/** Botão do adversário: a peça na cor do uniforme e a estampa no tampo. Sem o enfeite do tema, para não confundir. */
export function BotaoRival({ time, kind, mood = "neutral", capitao = false, className = "" }: { time: Adversario; kind: PieceKind; mood?: Mood; capitao?: boolean; className?: string }) {
  const { cor, detalhe, estampa } = time.uniforme;
  // Rosto preto em peça preta some: time escuro veste a cor do detalhe.
  const corpo = escura(cor) ? detalhe : cor;
  const nome = (parte: "c" | "d") => PIECES[kind][parte].slice(4, -1);
  const id = `tampo-${time.id}`;
  return (
    <span className={`relative block ${className}`} style={{ [nome("c")]: corpo, [nome("d")]: `color-mix(in srgb, ${corpo} 72%, #14241e)` } as React.CSSProperties}>
      <svg className="absolute inset-x-[-14%] bottom-[-17%] w-[128%] overflow-visible" viewBox="0 0 100 40" aria-hidden="true">
        <clipPath id={id}>
          <ellipse cx={50} cy={16} rx={46} ry={14} />
        </clipPath>
        <ellipse cx={50} cy={27} rx={50} ry={13} fill="#000" opacity={0.28} />
        <path d="M4 16v6a46 14 0 0 0 92 0v-6Z" fill={`color-mix(in srgb, ${cor} 65%, #14241e)`} />
        <ellipse cx={50} cy={16} rx={46} ry={14} fill={cor} />
        <g clipPath={`url(#${id})`} fill={detalhe}>
          {estampa === "listras" && [8, 30, 52, 74, 96].map((x) => <rect key={x} x={x - 5} width={10} height={32} />)}
          {estampa === "faixa" && <rect y={10} width={100} height={12} />}
          {estampa === "xadrez" && Array.from({ length: 18 }, (_, i) => <rect key={i} x={(i % 6) * 17 + (Math.floor(i / 6) % 2) * 8.5} y={2 + Math.floor(i / 6) * 9.5} width={8.5} height={9.5} />)}
        </g>
        {estampa === "liso" && <ellipse cx={50} cy={16} rx={38} ry={10.5} fill="none" stroke={detalhe} strokeWidth={4} />}
      </svg>
      <Piece kind={kind} mood={mood} size={64} hat={null} accessory={capitao ? "bigode" : null} className="relative size-full" />
    </span>
  );
}

/** O aro no chão diz de que time é a peça. O segundo time é tracejado: não depende só da cor. */
export function Aro({ lado, className = "" }: { lado: "a" | "b"; className?: string }) {
  const cor = lado === "a" ? "#fff" : "var(--color-gema)";
  return (
    <svg className={`overflow-visible ${className}`} viewBox="0 0 116 48" aria-hidden="true">
      <ellipse cx={58} cy={24} rx={55} ry={19} fill={cor} opacity={lado === "a" ? 0.22 : 0.3} />
      <ellipse cx={58} cy={24} rx={55} ry={19} fill="none" stroke={cor} strokeWidth={lado === "a" ? 4.5 : 6} strokeDasharray={lado === "a" ? undefined : "15 8"} />
    </svg>
  );
}

/* ---------- balões ---------- */

function BalaoDe({ tipo }: { tipo: Balao }) {
  if (tipo === "cartao")
    return (
      <svg viewBox="0 0 30 40" className="h-9 w-7 rotate-6 overflow-visible">
        <rect x={3} y={3} width={24} height={33} rx={4} fill="#8f1d20" transform="translate(0 3)" />
        <rect x={3} y={3} width={24} height={33} rx={4} fill="#e2434b" stroke="#fff" strokeWidth={2} />
      </svg>
    );
  return (
    <svg viewBox="0 0 40 40" className="size-10 overflow-visible" fill="none" stroke="#14241e" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 3a16 14.500 0 0 1 0 29l-3 6-3-6.500A16 14.500 0 0 1 20 3Z" fill="#fff" />
      {tipo === "telefone" && <path d="M14 11c-2 5 6 14 12 13l1-3-4-2.500-2 1.500c-2-1-3.500-3-4-5l2-1.500-2-4Z" fill="#43c59e" strokeWidth={2} />}
      {tipo === "relogio" && <path d="M20 10a7.500 7.500 0 1 0 .1 0M20 13.500V18l3 2" />}
      {tipo === "zzz" && <path d="M12 12h6l-6 7h6M22 17h5l-5 6h5" />}
      {tipo === "exclama" && <path d="M20 10v9M20 24.500v.1" strokeWidth={4.4} />}
    </svg>
  );
}

/* ---------- traves com rede que estica ---------- */

const TRAVES = [
  { v: 0, altura: 32, fundo: -9 },
  { v: 1.02, altura: 27, fundo: 10 },
] as const;

/** A malha do arame, com a rede puxada onde a bola bateu. */
function malha(i: 0 | 1, puxa: number, onde: number) {
  const { v, altura, fundo } = TRAVES[i];
  const [x1, y] = ponto(0.31, v, ALTO);
  const [x2] = ponto(0.69, v, ALTO);
  const [bx] = ponto(onde, v, ALTO);
  const [cols, lins] = [10, 5];
  const no = (c: number, l: number) => {
    const [u, t] = [c / cols, l / lins];
    const x = x1 + (x2 - x1) * u + (u - 0.5) * 8 * t;
    const y0 = y - altura + (altura * 0.62 + fundo) * t;
    const perto = Math.exp(-(((x - bx) / 26) ** 2)) * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.75));
    return `${x.toFixed(1)} ${(y0 + (i === 0 ? -1 : 1) * puxa * perto).toFixed(1)}`;
  };
  let d = "";
  for (let c = 0; c <= cols; c++) d += `M${Array.from({ length: lins + 1 }, (_, l) => no(c, l)).join("L")}`;
  for (let l = 1; l <= lins; l++) d += `M${Array.from({ length: cols + 1 }, (_, c) => no(c, l)).join("L")}`;
  return d;
}
function TraveViva({ i, refRede }: { i: 0 | 1; refRede: (el: SVGPathElement | null) => void }) {
  const { v, altura } = TRAVES[i];
  const [x1, y] = ponto(0.31, v, ALTO);
  const [x2] = ponto(0.69, v, ALTO);
  const arco = `M${x1} ${y}V${y - altura}H${x2}V${y}`;
  return (
    <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" style={{ zIndex: i === 0 ? 1 : 900 }} viewBox={`0 0 ${L} ${ALTO}`} aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={i === 0 ? 1 : 0.8}>
      <path ref={refRede} d={malha(i, 0, 0.5)} stroke="#fff" strokeWidth={1} opacity={0.6} />
      <path d={arco} stroke="var(--color-noite-3)" strokeWidth={7} opacity={0.6} transform="translate(0 2.5)" />
      <path d={arco} stroke="#f3f7f4" strokeWidth={5} />
      <path d={`M${x1 + 1} ${y - altura + 1}H${x2 - 1}`} stroke="#aebcb4" strokeWidth={1.4} transform="translate(0 1.2)" />
    </svg>
  );
}

/* ---------- o campo ---------- */

export interface Vestiario {
  humor: (i: number) => Mood;
  maos?: (i: number) => boolean;
  destaque: number | null;
  balao: Balao | null;
}
export interface CampoRef {
  /** Copia a física para a tela. Chamado a cada quadro, sem passar pelo React. */
  desenha: () => void;
}

export const CampoVivo = forwardRef<CampoRef, { fisica: Fisica; time: readonly CartaVista[]; adversario: Adversario | null; rival?: readonly CartaVista[] | null; roupa: Vestiario; children?: React.ReactNode }>(function CampoVivo({ fisica, time, adversario, rival, roupa, children }, ref) {
  const reduce = !!useReducedMotion();
  const caixa = useRef<HTMLDivElement>(null);
  const camera = useRef<HTMLDivElement>(null);
  const pecas = useRef<(HTMLDivElement | null)[]>([]);
  const redes = useRef<(SVGPathElement | null)[]>([]);
  const parada = useRef([true, true]);
  const bola = useRef<HTMLDivElement>(null);
  const sombra = useRef<HTMLDivElement>(null);
  const gira = useRef<SVGGElement>(null);
  const etiqueta = useRef<HTMLDivElement>(null);
  const alvo = useRef(roupa.destaque);
  alvo.current = roupa.destaque;
  const [k, setK] = useState(0);
  const escala = useRef(0);

  const desenha = () => {
    const e = escala.current;
    if (!e) return;
    const lugar = (x: number, y: number) => ponto(x / LARGO, y / COMPRIDO, ALTO);
    const tam = (y: number) => 0.86 + (y / COMPRIDO) * 0.24;
    fisica.discos.forEach((d, i) => {
      const el = pecas.current[i];
      if (!el) return;
      if (d.fora) {
        el.style.visibility = "hidden";
        return;
      }
      const [x, y] = lugar(d.x, d.y);
      // Desliza inclinando um pouco, como quem levou um peteleco.
      const pende = Math.max(-13, Math.min(13, d.vx * 0.035)) + d.torto;
      el.style.visibility = "visible";
      el.style.transform = `translate3d(${x * e}px, ${(y - d.z) * e}px, 0) scale(${tam(d.y).toFixed(3)}) rotate(${pende.toFixed(1)}deg)`;
      el.style.zIndex = String(10 + Math.round(d.y + d.z * 0.2));
      if (i === alvo.current && etiqueta.current) {
        const largo = (caixa.current?.clientWidth ?? 0) / 2;
        const meio = Math.max(52 - largo, Math.min(largo - 52, (x - L / 2) * e));
        etiqueta.current.style.transform = `translate3d(${meio}px, ${(y - d.z) * e}px, 0)`;
      }
    });
    const b = fisica.bola;
    const [bx, by] = lugar(b.x, b.y);
    if (bola.current && sombra.current) {
      const s = tam(b.y);
      const dentro = b.y < 0;
      bola.current.style.transform = `translate3d(${bx * e}px, ${(by - b.z - 6) * e}px, 0) scale(${(s * (1 + b.z * 0.006)).toFixed(3)})`;
      bola.current.style.zIndex = String(dentro ? 1 : 11 + Math.round(b.y));
      bola.current.style.visibility = b.some ? "hidden" : "visible";
      sombra.current.style.transform = `translate3d(${(bx + b.z * 0.15) * e}px, ${by * e}px, 0) scale(${s})`;
      sombra.current.style.opacity = b.some ? "0" : String(Math.max(0.1, 0.34 - b.z * 0.004));
      gira.current?.setAttribute("transform", `rotate(${b.gira.toFixed(0)} 10 10)`);
    }
    ([0, 1] as const).forEach((i) => {
      const r = fisica.redes[i]!;
      const quieta = Math.abs(r.puxa) < 0.15 && Math.abs(r.v) < 2;
      if (quieta && parada.current[i]) return;
      parada.current[i] = quieta;
      redes.current[i]?.setAttribute("d", malha(i, quieta ? 0 : r.puxa, r.onde));
    });
    if (camera.current && !reduce) {
      const c = fisica.camera;
      camera.current.style.transformOrigin = `${c.x * 100}% ${(8 + c.y * 84).toFixed(1)}%`;
      camera.current.style.transform = `scale(${c.zoom.toFixed(4)})`;
    }
  };
  useImperativeHandle(ref, () => ({ desenha }));

  useEffect(() => {
    const el = caixa.current!;
    const mede = () => {
      escala.current = el.clientWidth / L;
      setK(escala.current);
    };
    mede();
    const ro = new ResizeObserver(mede);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(desenha);

  const lado = 47 * k;
  const rivais = rival ?? (adversario ? elenco(adversario) : []);
  const nomes = rival ? [...time, ...rival] : time;
  const quem = roupa.destaque;
  return (
    <div ref={caixa} className="relative mx-auto w-full" style={{ aspectRatio: `${L} / ${ALTO}` }} aria-hidden="true">
      <div ref={camera} className="absolute inset-0 will-change-transform">
        <Gramado alto={ALTO} trave={false} />
        <TraveViva i={0} refRede={(el) => void (redes.current[0] = el)} />
        <div ref={sombra} className="absolute top-0 left-0 rounded-[50%] bg-black" style={{ width: 15 * k, height: 7 * k, marginLeft: -7.5 * k, marginTop: -3 * k, zIndex: 2 }} />
        {[...time, ...rivais].map((x, i) => (
          <div key={i} ref={(el) => void (pecas.current[i] = el)} className="absolute top-0 left-0 origin-bottom will-change-transform" style={{ width: lado, height: lado, marginLeft: -lado / 2, marginTop: -lado * 0.86 }}>
            {/* O nosso time tem um aro claro no chão: a cor da peça é da pessoa, e pode repetir a do adversário. */}
            {i < 5 && (adversario || rival) && <Aro lado="a" className="absolute inset-x-[-24%] bottom-[-26%] w-[148%]" />}
            {i >= 5 && rival && <Aro lado="b" className="absolute inset-x-[-24%] bottom-[-26%] w-[148%]" />}
            {typeof x === "string" ? (
              <BotaoRival time={adversario!} kind={x} mood={roupa.humor(i)} capitao={i === 9} />
            ) : x.piece ? (
              <Botao kind={x.piece} cor={x.cor} acessorios={x.acessorios} mood={roupa.humor(i)} maos={roupa.maos?.(i)} />
            ) : (
              <Botao kind="pino" cor="tijolo" mood={roupa.humor(i)} />
            )}
          </div>
        ))}
        <div ref={bola} className="absolute top-0 left-0" style={{ width: 17 * k, height: 17 * k, marginLeft: -8.5 * k, marginTop: -8.5 * k }}>
          <svg viewBox="0 0 20 20" className="size-full overflow-visible">
            <circle cx={10} cy={10} r={9} fill="#fff" stroke="#14241e" strokeWidth={1.8} />
            <g ref={gira}>
              <path d="M10 6.200l3.500 2.600-1.300 4.100H7.800L6.500 8.800Z" fill="#14241e" />
              <path d="M10 6.200V2M13.500 8.800l4-1.500M12.200 12.900l2.600 3.600M7.800 12.900l-2.600 3.600M6.500 8.800l-4-1.500" stroke="#14241e" strokeWidth={1.4} />
            </g>
          </svg>
        </div>
        <TraveViva i={1} refRede={(el) => void (redes.current[1] = el)} />
        {quem !== null && quem < nomes.length && (
          <div ref={etiqueta} className="absolute top-0 left-1/2 z-[950] w-0">
            {roupa.balao && (
              <span key={`${quem}${roupa.balao}`} className="tim-balao absolute bottom-[calc(var(--l)*0.98)] left-0 -translate-x-1/2" style={{ "--l": `${lado}px` } as React.CSSProperties}>
                <BalaoDe tipo={roupa.balao} />
              </span>
            )}
            <span className="tim-etiqueta font-display absolute top-[10px] left-0 max-w-[104px] -translate-x-1/2 truncate rounded-full bg-[var(--color-tinta)] px-2 py-0.5 text-[13px] leading-tight font-extrabold whitespace-nowrap text-white">{nomes[quem]!.vetada ? "Reserva" : nomes[quem]!.nome}</span>
          </div>
        )}
        {children}
      </div>
    </div>
  );
});
