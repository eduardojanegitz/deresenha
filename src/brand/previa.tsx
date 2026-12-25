import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import type { PieceKind } from "@/engine/core";
import { COLORS, D, DEPTH, DEPTH_SLANT, EYES, LETTERS, LINE, WORD_WIDTH } from "./letreiro";
import { Piece, type Mood } from "./Piece";

/**
 * As imagens que aparecem quando alguém manda um link do DeResenha (WhatsApp, Instagram...).
 * O gerador de imagens não lê o globals.css nem componentes dentro de <svg>: por isso as cores
 * vêm da lista abaixo (um teste confere com o globals.css) e o desenho vira texto SVG antes.
 * O importante fica sempre no meio: alguns aplicativos cortam a imagem num quadrado.
 */
export const PREVIA_SIZE = { width: 1200, height: 630 };

export const PREVIA_CORES: Record<string, string> = {
  feltro: "#0f6b52",
  noite: "#0b3b2e",
  "noite-3": "#062a20",
  chiclete: "#ff6f91",
  "chiclete-d": "#d94a70",
  "chiclete-t": "#ffe1e8",
  gema: "#ffc23d",
  "gema-d": "#d99a12",
  "gema-t": "#fff0c9",
  ceu: "#6ec1ff",
  "ceu-d": "#3e97da",
  "ceu-t": "#ddf0ff",
  lilas: "#b7a4ff",
  "lilas-d": "#8c76e0",
  "lilas-t": "#ece7ff",
  menta: "#43c59e",
  "menta-d": "#24a07b",
  "menta-t": "#d5f3e9",
  laranja: "#ff8a3d",
  "laranja-d": "#d9631a",
  "laranja-t": "#ffe6d3",
  tinta: "#14241e",
};
const cor = (nome: string) => {
  const c = PREVIA_CORES[nome];
  if (!c) throw new Error(`Cor fora da prévia do link: ${nome}`);
  return c;
};
/** Troca `var(--color-gema)` pela cor de verdade. */
export const semVar = (v: string) => v.replace(/var\(--color-([\w-]+)\)/g, (_, nome: string) => cor(nome));

const IGNORA = new Set(["children", "className", "style", "aria-hidden"]);
const traco = (k: string) => (k === "viewBox" ? k : k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`));

/** Desenho em React (sem hooks) para texto SVG. */
export function svgTexto(node: ReactNode): string {
  return Children.toArray(node)
    .map((n) => {
      if (!isValidElement(n)) return "";
      const el = n as ReactElement<Record<string, unknown>>;
      if (typeof el.type === "function") return svgTexto((el.type as (p: unknown) => ReactNode)(el.props));
      const dentro = svgTexto(el.props.children as ReactNode);
      if (typeof el.type !== "string") return dentro;
      const attrs = Object.entries({ ...el.props, ...(el.props.style as object | undefined) })
        .filter(([k, v]) => !IGNORA.has(k) && v !== undefined && v !== null)
        .map(([k, v]) => ` ${traco(k)}="${semVar(String(v))}"`)
        .join("");
      return `<${el.type}${el.type === "svg" ? ' xmlns="http://www.w3.org/2000/svg"' : ""}${attrs}>${dentro}</${el.type}>`;
    })
    .join("");
}

const dados = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

function Peca({ kind, size, mood = "happy", style }: { kind: PieceKind; size: number; mood?: Mood; style?: React.CSSProperties }) {
  // Folga em volta: a espessura da peça passa um pouco do quadro de 64.
  const svg = svgTexto(<Piece kind={kind} mood={mood} hat={null} />).replace('viewBox="0 0 64 64"', 'viewBox="-2 -2 68 68"');
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt="" src={dados(svg)} width={size} height={size} style={style} />;
}

function Letreiro({ largura }: { largura: number }) {
  const pad = LINE + 4;
  const w = WORD_WIDTH + pad * 2 + DEPTH;
  const h = 112 + pad * 2 + DEPTH;
  const svg = svgTexto(
    <svg viewBox={`${-pad} ${-10 - pad} ${w} ${h}`} width={w} height={h}>
      <g strokeLinejoin="round" strokeWidth={LINE * 2}>
        {LETTERS.map((l, i) => Array.from({ length: DEPTH }, (_, k) => <path key={`${i}-${k}`} d={l.d} transform={`translate(${l.x + (k + 1) * DEPTH_SLANT} ${k + 1})`} fill="#062a20" stroke="#062a20" />))}
        {LETTERS.map((l, i) => (
          <path key={i} d={l.d} transform={`translate(${l.x} 0)`} fill={i === 0 ? COLORS.d : COLORS.face} stroke={COLORS.line} paintOrder="stroke" />
        ))}
      </g>
      {[-1, 1].map((s) => (
        <rect key={s} x={D.x + EYES.cx + (s * EYES.gap) / 2 - EYES.w / 2} y={EYES.cy - EYES.h / 2} width={EYES.w} height={EYES.h} rx={EYES.w / 2} fill={COLORS.eye} />
      ))}
    </svg>,
  );
  // eslint-disable-next-line @next/next/no-img-element
  return <img alt="" src={dados(svg)} width={largura} height={Math.round((largura * h) / w)} />;
}

const TURMA: PieceKind[] = ["bolota", "tijolo", "pino", "meialua", "capsula", "estrela"];
const LADRILHO = ["gema", "chiclete", "ceu", "menta"];
const CREME = COLORS.face;

async function desenha(tela: ReactElement) {
  // Lidas do disco: o next.config.ts (outputFileTracingIncludes) manda publicar estas fontes.
  const [w800, w900] = await Promise.all([
    readFile(path.join(process.cwd(), "src/brand/fontes/rounded-800.ttf")),
    readFile(path.join(process.cwd(), "src/brand/fontes/rounded-900.ttf")),
  ]);
  return new ImageResponse(tela, {
    ...PREVIA_SIZE,
    fonts: [
      { name: "Rounded", data: w800, weight: 800, style: "normal" },
      { name: "Rounded", data: w900, weight: 900, style: "normal" },
    ],
  });
}

const base: React.CSSProperties = { width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", fontFamily: "Rounded", position: "relative" };

/** O link do site. */
export const previaDoSite = () =>
  desenha(
    <div style={{ ...base, background: cor("feltro"), paddingTop: 84 }}>
      <Letreiro largura={880} />
      <div style={{ marginTop: 26, fontSize: 52, fontWeight: 900, color: CREME }}>Jogos pra turma reunida</div>
      <div style={{ position: "absolute", bottom: 46, display: "flex", gap: 24 }}>
        {TURMA.map((k) => (
          <Peca key={k} kind={k} size={158} />
        ))}
      </div>
    </div>,
  );

/** O convite de uma sala. Só mostra o código, que já está no link. */
export const previaDaSala = (code: string) =>
  desenha(
    <div style={{ ...base, background: cor("feltro"), paddingTop: 42 }}>
      <Letreiro largura={400} />
      <div style={{ marginTop: 14, fontSize: 68, fontWeight: 900, color: CREME }}>Entra na sala!</div>
      <div style={{ marginTop: 22, display: "flex", gap: 20 }}>
        {code.split("").map((c, i) => (
          <div key={i} style={{ width: 142, height: 164, borderRadius: 38, background: cor(LADRILHO[i % 4]!), boxShadow: `0 12px 0 ${cor(`${LADRILHO[i % 4]}-d`)}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 118, fontWeight: 900, color: cor("tinta") }}>
            {c}
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", bottom: -12, display: "flex", gap: 34 }}>
        {TURMA.map((k) => (
          <Peca key={k} kind={k} size={150} />
        ))}
      </div>
    </div>,
  );

/** O convite de uma turma. Não diz o nome dela: a prévia aparece para quem só recebeu o link. */
export const previaDaTurma = () =>
  desenha(
    <div style={{ ...base, background: cor("noite"), paddingTop: 40 }}>
      <Letreiro largura={330} />
      <div style={{ marginTop: 12, fontSize: 66, fontWeight: 900, color: CREME }}>Te chamaram pra turma!</div>
      <Peca kind="pino" mood="sus" size={210} style={{ position: "absolute", bottom: 8, left: 495 }} />
      <div style={{ position: "absolute", left: 220, bottom: 196, width: 760, height: 210, display: "flex", flexDirection: "column", justifyContent: "flex-end", transform: "rotate(-6deg)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", padding: "0 24px", marginBottom: -13 }}>
          <div style={{ display: "flex" }}>
            <Peca kind="bolota" size={134} />
            <Peca kind="estrela" size={134} />
          </div>
          <Peca kind="tijolo" mood="wow" size={134} />
        </div>
        <div style={{ display: "flex", height: 34, borderRadius: 14, overflow: "hidden" }}>
          <div style={{ width: 380, background: cor("gema") }} />
          <div style={{ width: 380, background: cor("ceu") }} />
        </div>
      </div>
    </div>,
  );

/** O link de um jogo. */
export const previaDoJogo = (g: { name: string; tagline: string; piece: PieceKind; tint: string }) =>
  desenha(
    <div style={{ ...base, background: semVar(g.tint), justifyContent: "center" }}>
      <Peca kind={g.piece} size={210} />
      <div style={{ marginTop: 10, maxWidth: 900, textAlign: "center", textWrap: "balance", fontSize: g.name.length > 18 ? 74 : 96, lineHeight: 1.05, fontWeight: 900, color: cor("tinta") }}>{g.name}</div>
      <div style={{ marginTop: 20, maxWidth: 860, textAlign: "center", textWrap: "balance", justifyContent: "center", fontSize: 38, lineHeight: 1.25, fontWeight: 800, color: cor("tinta") }}>{g.tagline}</div>
      <div style={{ marginTop: 30, display: "flex" }}>
        <Letreiro largura={270} />
      </div>
    </div>,
  );
