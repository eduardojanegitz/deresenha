import { Piece, PIECES, TOP, type Mood } from "@/brand/Piece";
import type { AcessorioId } from "@/content/timinho";
import type { PieceKind } from "@/engine/core";

/**
 * O amigo em forma de peça: forma e cor são sempre as mesmas, e os acessórios mudam com a versão.
 * Os acessórios são uma camada por cima da `Piece`, na mesma grade de 64 × 64.
 */
const TINTA = "var(--color-tinta)";
const traco = { stroke: TINTA, strokeWidth: 1.8, strokeLinejoin: "round", strokeLinecap: "round" } as const;
/** Meia largura do corpo na altura dos olhos: onde ficam as conchas do fone e as mãos. */
const LADO: Record<PieceKind, number> = { bolota: 25, tijolo: 24, pino: 18, meialua: 25, capsula: 17, estrela: 21 };

function Acessorio({ kind, id }: { kind: PieceKind; id: AcessorioId }) {
  const [x, y] = PIECES[kind].face;
  const lado = LADO[kind];
  const topo = TOP[kind];
  switch (id) {
    case "escuros":
      // Desenhado pela própria peça (ver `hat` abaixo).
      return null;
    case "gravata":
      return (
        <g {...traco} transform={`translate(${x} ${Math.min(y + 13, 50)})`}>
          <path d="M-9 -1.500L0 2L9 -1.500" fill="none" strokeWidth={2.4} />
          <path d="M-2.600 4L-5 13.500L0 18.500L5 13.500L2.600 4Z" fill="#e2434b" />
          <path d="M-3.800 0.500H3.800L2.600 5H-2.600Z" fill="#b92c34" />
          <path d="M-3.500 9.500L2.800 6.800M-4 14L4 10.500" stroke="#ffd9dc" strokeWidth={1.5} />
        </g>
      );
    case "avental":
      return (
        <g {...traco} transform={`translate(${x} ${Math.min(y + 14, 49)})`}>
          <path d="M-10 0Q-15 -5 -17 -9M10 0Q15 -5 17 -9" fill="none" stroke="#fff" strokeWidth={2.6} />
          <path d="M-10.500 0H10.500L13.500 14Q0 18.500 -13.500 14Z" fill="#fff" />
          <path d="M-5.500 5.500H5.500V9.500Q0 12.500 -5.500 9.500Z" fill="#ffe1e8" strokeWidth={1.3} />
          <path d="M-12.500 11.800Q0 16 12.500 11.800" fill="none" stroke="#e2434b" strokeWidth={1.6} />
        </g>
      );
    case "olheira":
      return (
        <g fill="none" strokeLinecap="round">
          {[-7, 7].map((dx) => (
            <g key={dx}>
              <path d={`M${x + dx - 4.6} ${y - 6.800}h9.200v-3.800q-4.600-3-9.200 0Z`} fill={`color-mix(in srgb, ${PIECES[kind].d} 75%, #5b3a94)`} stroke="none" />
              <path d={`M${x + dx - 4.8} ${y - 6.6}h9.600`} stroke={TINTA} strokeWidth={1.9} />
              <path d={`M${x + dx - 4.300} ${y + 2.2}q4.300 3.600 8.600 0M${x + dx - 3} ${y + 5}q3 2 6 0`} stroke="#5b3a94" strokeOpacity={0.75} strokeWidth={1.7} />
            </g>
          ))}
        </g>
      );
    case "fone":
      return (
        <g {...traco}>
          <path d={`M${x - lado} ${y - 4}C${x - lado - 1} ${topo - 11} ${x + lado + 1} ${topo - 11} ${x + lado} ${y - 4}`} fill="none" strokeWidth={6.4} />
          <path d={`M${x - lado} ${y - 4}C${x - lado - 1} ${topo - 11} ${x + lado + 1} ${topo - 11} ${x + lado} ${y - 4}`} fill="none" stroke="#fff" strokeWidth={3} />
          {[-1, 1].map((s) => (
            <g key={s} transform={`translate(${x + s * lado} ${y - 2})`}>
              <rect x={-4.5} y={-8} width={9} height={16} rx={4.5} fill="#e2434b" />
              <path d={`M${s * 1.5} -3.500v7`} stroke="#ffd9dc" />
            </g>
          ))}
        </g>
      );
  }
}

/** As duas mãos na cabeça de quem viu a escalação. */
function Maos({ kind }: { kind: PieceKind }) {
  const { d, c, face } = PIECES[kind];
  const testa = TOP[kind] + 5;
  const lado = LADO[kind];
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      {[-1, 1].map((s) => {
        // Do ombro ao cotovelo, aberto para fora, e do cotovelo à testa.
        const braco = `M${face[0] + s * (lado - 2)} ${face[1] + 13}L${face[0] + s * (lado + 11)} ${face[1] - 1}L${face[0] + s * 11} ${testa}`;
        return (
          <g key={s}>
            <path d={braco} stroke={TINTA} strokeWidth={8.4} />
            <path d={braco} stroke={d} strokeWidth={4.8} />
            <ellipse cx={face[0] + s * 9.5} cy={testa} rx={6} ry={4.6} fill={c} stroke={TINTA} strokeWidth={1.8} transform={`rotate(${s * -24} ${face[0] + s * 9.5} ${testa})`} />
          </g>
        );
      })}
    </g>
  );
}

export function Craque({ kind, cor, acessorios = [], mood = "neutral", maos = false, alive = false, blinkDelay, className = "" }: { kind: PieceKind; cor?: PieceKind | null; acessorios?: readonly AcessorioId[]; mood?: Mood; maos?: boolean; alive?: boolean; blinkDelay?: number; className?: string }) {
  // A peça lê a cor de variáveis: emprestar a cor de outra é trocar a variável só aqui dentro.
  const nome = (k: PieceKind, parte: "c" | "d") => PIECES[k][parte].slice(4, -1);
  const troca = cor && cor !== kind ? ({ [nome(kind, "c")]: PIECES[cor].c, [nome(kind, "d")]: PIECES[cor].d } as React.CSSProperties) : undefined;
  const cabeca = acessorios.includes("fone") || acessorios.includes("olheira");
  // Sem nada na cabeça, a peça usa o enfeite do tema do site (o gorro do Natal, por exemplo).
  const hat = acessorios.includes("escuros") ? "escuros" : cabeca || maos ? null : undefined;
  return (
    <span className={`relative block aspect-square ${className}`} style={troca}>
      <Piece kind={kind} mood={mood} size={64} hat={hat} alive={alive} blinkDelay={blinkDelay} className="size-full" />
      <svg className="absolute inset-0 size-full overflow-visible" viewBox="0 0 64 64" aria-hidden="true">
        {acessorios.map((id) => (
          <Acessorio key={id} kind={kind} id={id} />
        ))}
        {maos && <Maos kind={kind} />}
      </svg>
    </span>
  );
}

/** O amigo de pé em cima do botão de futebol, como fica no campinho. */
export function Botao(p: Parameters<typeof Craque>[0]) {
  const cor = PIECES[p.cor ?? p.kind];
  return (
    <span className="relative block">
      <svg className="absolute inset-x-[-14%] bottom-[-17%] w-[128%] overflow-visible" viewBox="0 0 100 40" aria-hidden="true">
        <ellipse cx={50} cy={27} rx={50} ry={13} fill="#000" opacity={0.28} />
        <path d="M4 16v6a46 14 0 0 0 92 0v-6Z" fill={cor.d} />
        <ellipse cx={50} cy={16} rx={46} ry={14} fill={cor.c} />
        <ellipse cx={50} cy={16} rx={35} ry={9.6} fill="#fff" opacity={0.92} />
        <ellipse cx={50} cy={16} rx={27} ry={7} fill={cor.d} opacity={0.35} />
      </svg>
      <Craque {...p} className="relative" />
    </span>
  );
}
