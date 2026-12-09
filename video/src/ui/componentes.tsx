import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COR, type Par } from "../marca/cores";
import { DISPLAY, UI } from "../marca/fontes";
import { lerp, mola } from "./anim";

/* Componentes do app redesenhados para o vídeo: botão-peça, chip, cartão, celular, balão. */

/** Botão-peça do app (.btn): cor sólida + espessura da mesma família. `apertado` afunda. */
export function Botao({ children, par, apertado = 0, largura, altura = 92, fonte = 34, style }: { children: React.ReactNode; par: Par | { c: string; d: string; t?: string; texto?: string }; apertado?: number; largura?: number | string; altura?: number; fonte?: number; style?: React.CSSProperties }) {
  const esp = Math.round(altura * 0.085);
  const texto = "texto" in par && par.texto ? par.texto : COR.tinta;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 14,
        height: altura,
        width: largura,
        padding: "0 40px",
        borderRadius: altura * 0.31,
        background: par.c,
        color: texto,
        font: `800 ${fonte}px/1.1 ${DISPLAY}`,
        boxShadow: `0 ${esp * (1 - apertado)}px 0 ${par.d}`,
        transform: `translateY(${esp * apertado}px)`,
        whiteSpace: "nowrap",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function Chip({ children, ativo = false, escala = 1 }: { children: React.ReactNode; ativo?: boolean; escala?: number }) {
  return (
    <div
      style={{
        border: `${3 * escala}px solid ${ativo ? COR.tinta : COR.linha}`,
        background: ativo ? COR.tinta : "#fff",
        color: ativo ? "#fff" : COR.tinta,
        borderRadius: 999,
        padding: `${12 * escala}px ${22 * escala}px`,
        font: `600 ${22 * escala}px/1.1 ${UI}`,
        display: "inline-flex",
        alignItems: "center",
        gap: 10 * escala,
      }}
    >
      {ativo && <span style={{ width: 11 * escala, height: 11 * escala, borderRadius: "50%", background: COR.gema }} />}
      {children}
    </div>
  );
}

/** Cartão (.card): branco, cantos de 24 px e sombra sólida. */
export function Cartao({ children, style, fundo = "#fff", sombra = COR.linha, raio = 36, esp = 8 }: { children?: React.ReactNode; style?: React.CSSProperties; fundo?: string; sombra?: string; raio?: number; esp?: number }) {
  return <div style={{ background: fundo, borderRadius: raio, boxShadow: `0 ${esp}px 0 ${sombra}`, ...style }}>{children}</div>;
}

/** Celular estilizado (sem marca de fabricante): moldura escura, tela com cantos e entalhe. */
export function Celular({ children, largura = 420, fundo = COR.giz, style, tom = "claro" }: { children?: React.ReactNode; largura?: number; fundo?: string; style?: React.CSSProperties; tom?: "claro" | "noite" }) {
  const altura = largura * 2.05;
  const borda = largura * 0.035;
  return (
    <div
      style={{
        width: largura,
        height: altura,
        borderRadius: largura * 0.15,
        background: COR.tinta,
        padding: borda,
        boxShadow: `0 ${largura * 0.04}px 0 ${COR.noite3}, 0 ${largura * 0.12}px ${largura * 0.18}px rgba(6,42,32,.28)`,
        position: "relative",
        ...style,
      }}
    >
      <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: largura * 0.12, overflow: "hidden", background: tom === "noite" ? COR.noite : fundo }}>
        {children}
        <div style={{ position: "absolute", top: largura * 0.03, left: "50%", width: largura * 0.26, height: largura * 0.06, marginLeft: -largura * 0.13, borderRadius: 999, background: COR.tinta }} />
      </div>
    </div>
  );
}

/** Balão de fala com rabinho. */
export function Balao({ children, fundo = "#fff", cor = COR.tinta, rabo = "baixo", fonte = 34, style }: { children: React.ReactNode; fundo?: string; cor?: string; rabo?: "baixo" | "esquerda" | "direita"; fonte?: number; style?: React.CSSProperties }) {
  const raboStyle: React.CSSProperties =
    rabo === "baixo"
      ? { left: "50%", bottom: -16, marginLeft: -16, borderWidth: "18px 16px 0 16px", borderColor: `${fundo} transparent transparent transparent` }
      : rabo === "esquerda"
        ? { left: 26, bottom: -16, borderWidth: "18px 22px 0 0", borderColor: `${fundo} transparent transparent transparent` }
        : { right: 26, bottom: -16, borderWidth: "18px 0 0 22px", borderColor: `${fundo} transparent transparent transparent` };
  return (
    <div style={{ position: "relative", background: fundo, color: cor, borderRadius: 28, padding: "18px 28px", font: `800 ${fonte}px/1.15 ${DISPLAY}`, boxShadow: "0 6px 0 rgba(20,36,30,.14)", whiteSpace: "nowrap", ...style }}>
      {children}
      <span style={{ position: "absolute", width: 0, height: 0, borderStyle: "solid", ...raboStyle }} />
    </div>
  );
}

/** Fundo liso com textura sutil de pontinhos de giz (nada de degradê genérico). */
export function Fundo({ cor = COR.giz, ponto = "rgba(20,36,30,.06)", passo = 44 }: { cor?: string; ponto?: string; passo?: number }) {
  return <AbsoluteFill style={{ background: cor, backgroundImage: `radial-gradient(${ponto} 2.2px, transparent 2.6px)`, backgroundSize: `${passo}px ${passo}px` }} />;
}

/** Texto que entra palavra por palavra, cada uma com mola (tipografia cinética). */
export function Palavras({ texto, inicio = 0, passo = 4, fonte = 96, cor = COR.tinta, peso = 900, destaque, style, alinhamento = "center" }: { texto: string; inicio?: number; passo?: number; fonte?: number; cor?: string; peso?: number; destaque?: Record<string, string>; style?: React.CSSProperties; alinhamento?: "center" | "left" }) {
  const f = useCurrentFrame();
  const palavras = texto.split(" ");
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: alinhamento === "center" ? "center" : "flex-start", gap: `0 ${fonte * 0.26}px`, font: `${peso} ${fonte}px/1.08 ${DISPLAY}`, letterSpacing: "-0.015em", color: cor, ...style }}>
      {palavras.map((p, i) => {
        const m = mola(f, inicio + i * passo, { stiffness: 260, damping: 17 });
        return (
          <span key={i} style={{ display: "inline-block", transform: `translateY(${(1 - m) * fonte * 0.7}px) rotate(${(1 - m) * (i % 2 ? 6 : -6)}deg)`, opacity: lerp(f, [inicio + i * passo, inicio + i * passo + 6], [0, 1]), color: destaque?.[p] ?? cor }}>
            {p}
          </span>
        );
      })}
    </div>
  );
}

/** Varrida de transição: uma faixa de cor com a espessura escura atravessa a tela. */
export function Varrida({ inicio, par, dur = 26, direcao = 1 }: { inicio: number; par: { c: string; d: string }; dur?: number; direcao?: 1 | -1 }) {
  const f = useCurrentFrame();
  const t = lerp(f, [inicio, inicio + dur], [0, 1]);
  if (t <= 0 || t >= 1) return null;
  // A faixa (140% da largura) cobre a tela inteira no meio da varrida: é ali que fica o corte.
  const x = lerp(t, [0, 1], [-175, 175]) * direcao;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", top: -200, bottom: -200, left: `${x - 20}%`, width: "140%", background: par.c, boxShadow: `${-60 * direcao}px 0 0 ${par.d}, ${60 * direcao}px 0 0 ${par.d}`, transform: "skewX(-12deg)" }} />
    </AbsoluteFill>
  );
}
