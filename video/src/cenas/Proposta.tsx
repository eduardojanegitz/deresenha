import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COR } from "../marca/cores";
import { UI } from "../marca/fontes";
import { Letreiro } from "../marca/Letreiro";
import { Peca, TIPOS } from "../marca/Peca";
import { Som } from "../Som";
import { lerp, mola, pulo, respira } from "../ui/anim";
import { Fundo, Palavras } from "../ui/componentes";

/**
 * Cena 2 (0:04–0:12): a proposta. Verde-noite (o "tom noite" das revelações do app).
 * O letreiro abre como no site, o elenco entra e pula em onda, e a frase diz o que é o app.
 */
export function Proposta() {
  const f = useCurrentFrame();
  // Câmera: aproxima devagar a cena inteira (profundidade sem exagero).
  const cam = lerp(f, [0, 480], [1.06, 1]);
  return (
    <AbsoluteFill>
      <Fundo cor={COR.noite} ponto="rgba(234,244,238,.07)" />
      <AbsoluteFill style={{ transform: `scale(${cam})` }}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "flex", justifyContent: "center" }}>
          <Letreiro largura={1340} inicio={8} sombra={COR.noite3} aceno={300} />
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: 470 }}>
          <Palavras texto="Jogos de festa pra turma reunida," inicio={182} passo={5} fonte={74} cor={COR.noiteFg} />
          <Palavras texto="direto no celular." inicio={262} passo={6} fonte={74} cor={COR.gema} style={{ marginTop: 6 }} />
        </div>
        {/* elenco */}
        <div style={{ position: "absolute", left: 0, right: 0, top: 735, display: "flex", justifyContent: "center", gap: 70 }}>
          {TIPOS.map((t, k) => {
            const m = mola(f, 96 + k * 7, { stiffness: 240, damping: 15 });
            const h1 = pulo(f, 150 + k * 6, 70, 30);
            const h2 = pulo(f, 330 + k * 6, 55, 30);
            const y = (1 - m) * 420 + h1.y + h2.y + respira(f, k * 9, 3);
            return (
              <div key={t} style={{ transform: `translateY(${y}px) rotate(${respira(f, k * 13, 2)}deg)` }}>
                <Peca tipo={t} tamanho={180} humor={f > 150 + k * 6 && f < 330 ? "happy" : "neutral"} amassar={h1.amassar * h2.amassar} olhar={[lerp(f, [100, 130], [0, (k - 2.5) * -0.8]), 0]} />
              </div>
            );
          })}
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, bottom: 52, textAlign: "center", font: `600 26px ${UI}`, color: COR.noiteFg2, letterSpacing: "0.02em", opacity: lerp(f, [300, 330], [0, 1]) }}>
          Bolota · Tijolo · Pino · Meia-Lua · Cápsula · Estrela
        </div>
      </AbsoluteFill>
      <Som efeito="pop" em={8} volume={0.8} />
      <Som efeito="whoosh" em={46} volume={0.5} />
      {TIPOS.map((_, k) => (
        <Som key={k} efeito="pop" em={98 + k * 7} volume={0.35} />
      ))}
    </AbsoluteFill>
  );
}
