import { useCurrentFrame } from "remotion";
import { COR } from "./cores";

/**
 * As peças (bonecos) do DeResenha, redesenhadas a partir de src/brand/Piece.tsx com os mesmos
 * caminhos, cores, humores e enfeites. Aqui tudo é controlado pelo quadro (piscar, olhar,
 * amassar), em vez de animação CSS, para o Remotion renderizar igual em todo quadro.
 */
export type Tipo = "bolota" | "tijolo" | "pino" | "meialua" | "capsula" | "estrela";
export type Humor = "neutral" | "happy" | "wow" | "sus" | "sad" | "sleep";
export type Enfeite = "oculos" | "chapeu" | "laco" | "bigode" | "coroa" | "gorro" | "plumas" | "palha" | "bruxa" | "escuros";

export const PECAS: Record<Tipo, { nome: string; c: string; d: string; t: string; face: [number, number] }> = {
  bolota: { nome: "Bolota", c: COR.chiclete, d: COR.chicleteD, t: COR.chicleteT, face: [32, 30] },
  tijolo: { nome: "Tijolo", c: COR.gema, d: COR.gemaD, t: COR.gemaT, face: [32, 30] },
  pino: { nome: "Pino", c: COR.lilas, d: COR.lilasD, t: COR.lilasT, face: [32, 40] },
  meialua: { nome: "Meia-Lua", c: COR.ceu, d: COR.ceuD, t: COR.ceuT, face: [32, 42] },
  capsula: { nome: "Cápsula", c: COR.menta, d: COR.mentaD, t: COR.mentaT, face: [32, 26] },
  estrela: { nome: "Estrela", c: COR.laranja, d: COR.laranjaD, t: COR.laranjaT, face: [32, 36] },
};
export const TIPOS: Tipo[] = ["bolota", "tijolo", "pino", "meialua", "capsula", "estrela"];

const TOPO: Record<Tipo, number> = { bolota: 5, tijolo: 7, pino: 6, meialua: 24, capsula: 4, estrela: 5 };

function Forma({ tipo }: { tipo: Tipo }) {
  switch (tipo) {
    case "bolota":
      return <circle cx="32" cy="30" r="25" strokeWidth={0} />;
    case "tijolo":
      return <rect x="8" y="7" width="48" height="46" rx="15" strokeWidth={0} />;
    case "pino":
      return <path d="M32 10L55 51H9Z" strokeWidth={10} strokeLinejoin="round" />;
    case "meialua":
      return <path d="M7 52A25 25 0 0 1 57 52Z" strokeWidth={8} strokeLinejoin="round" />;
    case "capsula":
      return <rect x="15" y="4" width="34" height="52" rx="17" strokeWidth={0} />;
    case "estrela":
      return <path d="M32 8L39.6 22.5L55.5 25L44.4 37L47 52.5L32 45L17 52.5L19.6 37L8.5 25L24.4 22.5Z" strokeWidth={7} strokeLinejoin="round" />;
  }
}

function Rosto({ x, y, humor, piscada, olhar }: { x: number; y: number; humor: Humor; piscada: number; olhar: [number, number] }) {
  const ox = x + olhar[0];
  const oy = y + olhar[1];
  const olho = (dx: number, h = 10, w = 5) => {
    const hh = Math.max(1.2, h * piscada);
    return <rect x={ox + dx - w / 2} y={oy - 4 - hh / 2} width={w} height={hh} rx={Math.min(w, hh) / 2} strokeWidth={0} />;
  };
  const linha = (d: string) => <path d={d} fill="none" strokeWidth={2.8} strokeLinecap="round" />;
  let olhos: React.ReactNode;
  let boca: React.ReactNode;
  switch (humor) {
    case "happy":
      olhos = linha(`M${ox - 10} ${oy - 3}q3-5 6 0M${ox + 4} ${oy - 3}q3-5 6 0`);
      boca = linha(`M${ox - 6} ${oy + 4}q6 7 12 0`);
      break;
    case "wow":
      olhos = (
        <>
          {olho(-7, 12)}
          {olho(7, 12)}
        </>
      );
      boca = <circle cx={ox} cy={oy + 8} r={3.4} strokeWidth={0} />;
      break;
    case "sus":
      olhos = (
        <>
          <rect x={ox - 9} y={oy - 6} width={6} height={4} rx={2} strokeWidth={0} />
          <rect x={ox + 5} y={oy - 6} width={6} height={4} rx={2} strokeWidth={0} />
        </>
      );
      boca = linha(`M${ox - 1} ${oy + 6}h7`);
      break;
    case "sad":
      olhos = (
        <>
          {olho(-7)}
          {olho(7)}
        </>
      );
      boca = linha(`M${ox - 5} ${oy + 9}q5-5 10 0`);
      break;
    case "sleep":
      olhos = linha(`M${ox - 10} ${oy - 3}h6M${ox + 4} ${oy - 3}h6`);
      boca = <circle cx={ox} cy={oy + 6} r={1.9} strokeWidth={0} />;
      break;
    default:
      olhos = (
        <>
          {olho(-7)}
          {olho(7)}
        </>
      );
      boca = linha(`M${ox - 4} ${oy + 6}h8`);
  }
  return (
    <g style={{ fill: COR.tinta, stroke: COR.tinta }}>
      {olhos}
      {boca}
    </g>
  );
}

function Extra({ tipo, enfeite }: { tipo: Tipo; enfeite: Enfeite }) {
  const [fx, fy] = PECAS[tipo].face;
  const top = TOPO[tipo];
  const ink = COR.tinta;
  switch (enfeite) {
    case "oculos":
      return (
        <g fill="rgba(255,255,255,.28)" stroke={ink} strokeWidth={2.3}>
          <circle cx={fx - 7.5} cy={fy - 4} r={6.3} />
          <circle cx={fx + 7.5} cy={fy - 4} r={6.3} />
          <path d={`M${fx - 1.4} ${fy - 5}q1.4-1.6 2.8 0`} fill="none" />
        </g>
      );
    case "chapeu":
      return (
        <g transform={`rotate(-14 32 ${top})`}>
          <path d={`M24 ${top + 3}L32 ${top - 16}L40 ${top + 3}Z`} fill={COR.chiclete} stroke={ink} strokeWidth={1.8} strokeLinejoin="round" />
          <path d={`M27.5 ${top - 4}l9 2.5M29.6 ${top - 9.5}l5.2 1.6`} stroke={COR.gema} strokeWidth={2.4} strokeLinecap="round" />
          <circle cx={32} cy={top - 17} r={3} fill={COR.gema} stroke={ink} strokeWidth={1.5} />
        </g>
      );
    case "laco":
      return (
        <g transform={`translate(43 ${top + 3}) rotate(18)`} stroke={ink} strokeWidth={1.6} strokeLinejoin="round" fill={COR.chiclete}>
          <path d="M0 0L-9 -6L-9 6Z" />
          <path d="M0 0L9 -6L9 6Z" />
          <circle r={2.8} fill={COR.chicleteD} />
        </g>
      );
    case "bigode":
      return (
        <path
          d={`M${fx} ${fy + 2.6}c-2.2-2.6-6-3-8.4-1.2-1.6 1.2-2.9 1.4-4.2.4 0.6 3.4 3.6 4.9 6.8 3.9 2.4-.8 4.2-2 5.8-3.1 1.6 1.1 3.4 2.3 5.8 3.1 3.2 1 6.2-.5 6.8-3.9-1.3 1-2.6.8-4.2-.4-2.4-1.8-6.2-1.4-8.4 1.2z`}
          fill={COR.tinta}
          transform={`translate(${fx} ${fy + 3}) scale(1.35) translate(${-fx} ${-(fy + 3)})`}
        />
      );
    case "coroa":
      return <path d={`M21 ${top + 2}V${top - 9}L26.5 ${top - 3.5}L32 ${top - 12}L37.5 ${top - 3.5}L43 ${top - 9}V${top + 2}Z`} fill={COR.gema} stroke={ink} strokeWidth={1.8} strokeLinejoin="round" />;
    case "gorro":
      return (
        <g transform={`rotate(-8 32 ${top})`} stroke={ink} strokeWidth={1.7} strokeLinejoin="round">
          <path d={`M20.5 ${top + 1}C21 ${top - 13} 33 ${top - 21} 46 ${top - 12}C43.5 ${top - 9.5} 42.5 ${top - 5} 43.5 ${top + 1}Z`} fill={COR.natal} />
          <circle cx={47} cy={top - 12} r={3.6} fill="#fff" />
          <rect x={18.5} y={top - 2} width={27} height={6.5} rx={3.25} fill="#fff" />
        </g>
      );
    case "plumas":
      return (
        <g stroke={ink} strokeWidth={1.7} strokeLinejoin="round">
          <ellipse cx={22} cy={top - 8} rx={5} ry={10.5} transform={`rotate(-28 22 ${top - 8})`} fill={COR.ceu} />
          <ellipse cx={42} cy={top - 8} rx={5} ry={10.5} transform={`rotate(28 42 ${top - 8})`} fill={COR.menta} />
          <ellipse cx={32} cy={top - 11} rx={5.5} ry={12.5} fill={COR.chiclete} />
          <path d={`M20 ${top + 3}q12-7 24 0l-1.5 4.5q-10.5-6-21 0Z`} fill={COR.gema} />
          <circle cx={32} cy={top + 1} r={2.4} fill={COR.erro} strokeWidth={1.2} />
        </g>
      );
    case "palha":
      return (
        <g stroke={ink} strokeWidth={1.7} strokeLinejoin="round" transform={`rotate(-6 32 ${top})`}>
          <ellipse cx={32} cy={top + 1.5} rx={21} ry={4.6} fill="#f0c45a" />
          <path d={`M22 ${top + 1}C22 ${top - 14} 42 ${top - 14} 42 ${top + 1}Z`} fill="#f0c45a" />
          <path d={`M22.3 ${top - 2.5}H41.7L42 ${top + 1}H22Z`} fill={COR.erro} strokeWidth={1.2} />
        </g>
      );
    case "bruxa":
      return (
        <g stroke={ink} strokeWidth={1.7} strokeLinejoin="round" transform={`rotate(-7 32 ${top})`}>
          <ellipse cx={32} cy={top + 1.5} rx={20} ry={4.2} fill="#5b3a94" />
          <path d={`M22 ${top + 1}L31 ${top - 17}L41 ${top - 20}L37.5 ${top - 13.5}L42 ${top + 1}Z`} fill="#5b3a94" />
          <path d={`M23.3 ${top - 3}H41L42 ${top + 1}H22Z`} fill={COR.laranja} strokeWidth={1.2} />
        </g>
      );
    case "escuros":
      return (
        <g stroke={ink} strokeWidth={1.7} strokeLinejoin="round" fill="#1d2b33">
          <path d={`M${fx - 14.5} ${fy - 9}H${fx - 1.5}V${fy - 4.5}Q${fx - 2} ${fy + 1.5} ${fx - 8} ${fy + 1.5}T${fx - 14.5} ${fy - 4.5}Z`} />
          <path d={`M${fx + 14.5} ${fy - 9}H${fx + 1.5}V${fy - 4.5}Q${fx + 2} ${fy + 1.5} ${fx + 8} ${fy + 1.5}T${fx + 14.5} ${fy - 4.5}Z`} />
          <path d={`M${fx - 2} ${fy - 8}h4`} />
        </g>
      );
  }
}

/** Fator de abertura do olho (1 = aberto) com uma piscada a cada `periodo` quadros. */
function piscar(frame: number, atraso: number, periodo = 220) {
  const f = (((frame + atraso) % periodo) + periodo) % periodo;
  if (f > 8) return 1;
  return Math.abs(f - 4) / 4;
}

export type PecaProps = {
  tipo: Tipo;
  humor?: Humor;
  tamanho?: number;
  enfeite?: Enfeite | null;
  /** Amassar: >1 achata (squash), <1 estica (stretch). Base fica no chão. */
  amassar?: number;
  /** Para onde os olhos olham, em unidades da peça (-4..4). */
  olhar?: [number, number];
  atrasoPiscar?: number;
  /** Cor única (silhueta), para sombras e versões discretas. */
  silhueta?: string;
  style?: React.CSSProperties;
};

/** Uma peça: forma sólida com espessura colorida e um rosto. */
export function Peca({ tipo, humor = "neutral", tamanho = 160, enfeite = null, amassar = 1, olhar = [0, 0], atrasoPiscar, silhueta, style }: PecaProps) {
  const frame = useCurrentFrame();
  const p = PECAS[tipo];
  const sx = Math.sqrt(amassar);
  const sy = 1 / sx;
  return (
    <svg viewBox="0 0 64 64" width={tamanho} height={tamanho} style={{ overflow: "visible", display: "block", ...style }}>
      <g transform={`translate(32 58) scale(${sx} ${sy}) translate(-32 -58)`}>
        <g style={{ fill: silhueta ?? p.d, stroke: silhueta ?? p.d }} transform="translate(0 4)">
          <Forma tipo={tipo} />
        </g>
        <g style={{ fill: silhueta ?? p.c, stroke: silhueta ?? p.c }}>
          <Forma tipo={tipo} />
        </g>
        {!silhueta && <Rosto x={p.face[0]} y={p.face[1]} humor={humor} piscada={piscar(frame, atrasoPiscar ?? tipo.length * 37)} olhar={olhar} />}
        {!silhueta && enfeite && <Extra tipo={tipo} enfeite={enfeite} />}
      </g>
    </svg>
  );
}
