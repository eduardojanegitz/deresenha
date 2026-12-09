import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COR } from "../marca/cores";
import { UI } from "../marca/fontes";
import { Letreiro } from "../marca/Letreiro";
import { Peca, TIPOS } from "../marca/Peca";
import { Som } from "../Som";
import { lerp, mola, pulo, respira } from "../ui/anim";
import { Botao, Fundo, Palavras } from "../ui/componentes";

/**
 * Cena 8 (1:14–1:20): a marca e a chamada. Letreiro abrindo no verde-feltro, o elenco em volta,
 * "Chama a turma." e o botão do app. O endereço do site é opcional (propriedade `url`).
 */
export function Encerramento({ url = "", chamada = "Chama a turma." }: { url?: string; chamada?: string }) {
  const f = useCurrentFrame();
  const botao = mola(f, 170, { stiffness: 260, damping: 15 });
  const aperta = lerp(f, [262, 266, 274], [0, 1, 0]);
  return (
    <AbsoluteFill>
      <Fundo cor={COR.feltro} ponto="rgba(255,255,255,.07)" />
      <div style={{ position: "absolute", left: 0, right: 0, top: 110, display: "flex", justifyContent: "center" }}>
        <Letreiro largura={1240} inicio={6} sombra={COR.noite3} aceno={250} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 418 }}>
        <Palavras texto={chamada} inicio={110} passo={6} fonte={104} cor={COR.creme} />
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 560, display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
        <div style={{ transform: `scale(${botao})` }}>
          <Botao par={{ c: COR.gema, d: COR.gemaD }} altura={104} fonte={42} apertado={aperta} style={{ padding: "0 64px" }}>
            Escolher um jogo
          </Botao>
        </div>
        {url && <div style={{ font: `800 40px ${UI}`, color: COR.creme, letterSpacing: "0.01em", opacity: lerp(f, [190, 210], [0, 1]) }}>{url}</div>}
        <div style={{ font: `600 28px ${UI}`, color: COR.mentaT, opacity: lerp(f, [200, 225], [0, 0.9]) }}>31 jogos · sem cadastro · num celular só ou cada um no seu</div>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 46, display: "flex", justifyContent: "center", gap: 90 }}>
        {TIPOS.map((t, k) => {
          const m = mola(f, 60 + k * 6, { stiffness: 220, damping: 15 });
          const h = pulo(f, 250 + k * 5, 60, 30);
          return (
            <div key={t} style={{ transform: `translateY(${(1 - m) * 300 + h.y + respira(f, k * 9, 3)}px) rotate(${(k - 2.5) * 3}deg)` }}>
              <Peca tipo={t} tamanho={170} humor={f > 250 ? "happy" : "neutral"} amassar={h.amassar} olhar={[0, -2]} enfeite={t === "estrela" ? "coroa" : null} />
            </div>
          );
        })}
      </div>
      <Som efeito="pop" em={6} volume={0.8} />
      <Som efeito="whoosh" em={44} volume={0.4} />
      <Som efeito="pop" em={170} volume={0.6} />
      <Som efeito="toque" em={264} volume={0.7} />
    </AbsoluteFill>
  );
}
