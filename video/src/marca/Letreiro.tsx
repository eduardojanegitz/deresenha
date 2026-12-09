import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import WORD from "./wordmark-glyphs.json";

/**
 * Letreiro "DeResenha" (src/brand/Signature.tsx + letreiro.ts), com a mesma abertura do site:
 * o DR encaixado aparece com mola, o R se desencaixa, o "e" nasce no vão e "esenha" sai de trás.
 * Aqui a abertura é dirigida pelo quadro (`inicio`), para o Remotion.
 */
type Letra = { ch: string; x: number; d: string; adv: number; bbox: [number, number, number, number] };
const LETRAS = WORD.letters as unknown as Letra[];
const LARGURA = WORD.width;
const [D, , R] = LETRAS as [Letra, Letra, Letra];
const CAUDA = LETRAS.slice(3);

const CORES = { face: "#fff3d6", d: "#ffc23d", line: "#0b3b2e", shadow: "#0f6b52", eye: "#0b3b2e" };
const LINE = 9;
const DEPTH = 9;
const SLANT = 0.8;
const OLHOS = { cx: 52, cy: 47, gap: 19, w: 8.5, h: 21 };
const OVERLAP = 12;
const R_SHIFT = D.x + D.bbox[2] - OVERLAP - (R.x + R.bbox[0]);
const MONO_LEFT = D.x + D.bbox[0];
const MONO_RIGHT = R.x + R.bbox[2] + R_SHIFT;
const CENTER_SHIFT = LARGURA / 2 - (MONO_LEFT + MONO_RIGHT) / 2;
const MONO_C = { x: (MONO_LEFT + MONO_RIGHT) / 2, y: 50 };
const E = LETRAS[1]!;
const E_C = { x: E.x + (E.bbox[0] + E.bbox[2]) / 2, y: (E.bbox[1] + E.bbox[3]) / 2 };

export const LETREIRO_ASPECTO = (LARGURA + (LINE + 4) * 2 + DEPTH) / (112 + (LINE + 4) * 2 + DEPTH);

export function Letreiro({ largura, inicio = 0, sombra = CORES.shadow, aceno = -1 }: { largura: number; inicio?: number; sombra?: string; aceno?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const f = frame - inicio;
  const sp = (delay: number, stiffness: number, damping: number) => spring({ frame: f - delay, fps, config: { stiffness, damping, mass: 1 } });

  // 1. DR encaixado aparece (0–0,65 s); 2. abre a palavra.
  const pop = sp(0, 380, 18);
  const popOpacity = interpolate(f, [0, 12], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const abre = 39; // 650 ms
  const wordX = interpolate(sp(abre, 130, 21), [0, 1], [CENTER_SHIFT, 0]);
  const rX = interpolate(sp(abre, 170, 17), [0, 1], [R_SHIFT, 0]);
  const eS = sp(abre + 6, 300, 16);
  // Olhar de lado depois de aberto.
  const olharT = f - (abre + 80);
  const olhoX = interpolate(olharT, [0, 15, 70, 85, 100], [0, 6, 6, -1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const piscaT = (f - 150) % 200;
  const pisca = piscaT >= 0 && piscaT < 8 ? Math.abs(piscaT - 4) / 4 : 1;
  // Onda nas letras (aceno), quando pedido.
  const onda = (i: number) => {
    if (aceno < 0) return 0;
    const t = (frame - aceno - i * 2.4) / 33;
    return t > 0 && t < 1 ? -7 * Math.sin(Math.PI * t) : 0;
  };

  const caudaT = CAUDA.map((l, i) => {
    const from = MONO_RIGHT - 40 - (l.x + (l.bbox[0] + l.bbox[2]) / 2);
    const delay = abre + 7 + i * 3;
    return { x: interpolate(sp(delay, 150, 20), [0, 1], [from, 0]), o: interpolate(f - delay, [0, 15], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) };
  });

  const pinta = (l: Letra, i: number, tipo: "sombra" | "face") =>
    tipo === "sombra" ? (
      Array.from({ length: DEPTH }, (_, k) => <path key={k} d={l.d} transform={`translate(${l.x + (k + 1) * SLANT} ${k + 1})`} fill={sombra} stroke={sombra} strokeWidth={LINE * 2} />)
    ) : (
      <path d={l.d} transform={`translate(${l.x} 0)`} fill={i === 0 ? CORES.d : CORES.face} stroke={CORES.line} strokeWidth={LINE * 2} paintOrder="stroke" />
    );

  const camada = (tipo: "sombra" | "face") => (
    <g transform={`translate(${wordX} 0)`} strokeLinejoin="round">
      {CAUDA.map((l, i) => (
        <g key={i} opacity={caudaT[i]!.o} transform={`translate(${caudaT[i]!.x} ${onda(i + 3)})`}>
          {pinta(l, i + 3, tipo)}
        </g>
      ))}
      <g opacity={popOpacity} transform={`translate(${MONO_C.x} ${MONO_C.y}) scale(${interpolate(pop, [0, 1], [0.5, 1])}) translate(${-MONO_C.x} ${-MONO_C.y})`}>
        <g transform={`translate(${E_C.x} ${E_C.y}) scale(${eS}) translate(${-E_C.x} ${-E_C.y}) translate(0 ${onda(1)})`}>{pinta(E, 1, tipo)}</g>
        <g transform={`translate(${rX} ${onda(2)})`}>{pinta(R, 2, tipo)}</g>
        <g transform={`translate(0 ${onda(0)})`}>
          {pinta(D, 0, tipo)}
          {tipo === "face" &&
            [-1, 1].map((s) => {
              const h = OLHOS.h * pisca;
              return <rect key={s} x={D.x + OLHOS.cx + (s * OLHOS.gap) / 2 - OLHOS.w / 2 + olhoX} y={OLHOS.cy - h / 2} width={OLHOS.w} height={Math.max(2, h)} rx={OLHOS.w / 2} fill={CORES.eye} />;
            })}
        </g>
      </g>
    </g>
  );

  const pad = LINE + 4;
  const vbW = LARGURA + pad * 2 + DEPTH;
  const vbH = 112 + pad * 2 + DEPTH;
  return (
    <svg viewBox={`${-pad} ${-10 - pad} ${vbW} ${vbH}`} width={largura} height={(largura * vbH) / vbW} style={{ overflow: "visible", display: "block" }}>
      {camada("sombra")}
      {camada("face")}
    </svg>
  );
}
