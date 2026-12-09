import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COR } from "../marca/cores";
import { DISPLAY } from "../marca/fontes";
import { Letreiro } from "../marca/Letreiro";
import { Peca, type Humor, type Tipo } from "../marca/Peca";
import { Som } from "../Som";
import { lerp, mola, pulo, respira } from "../ui/anim";
import { Balao, Botao, Celular, Fundo, Palavras } from "../ui/componentes";

/**
 * Cena 3 (0:12–0:20): o problema. A turma no sofá, ninguém sabe o que jogar, o relógio corre.
 * No fim a Cápsula acha o DeResenha no celular e a câmera mergulha na tela.
 */
const SOFA: { tipo: Tipo; x: number; fala?: string; em?: number; humor: (f: number) => Humor }[] = [
  { tipo: "bolota", x: 400, fala: "joga o quê?", em: 60, humor: (f) => (f < 200 ? "neutral" : "sleep") },
  { tipo: "pino", x: 620, fala: "cadê o baralho?", em: 248, humor: () => "sus" },
  { tipo: "tijolo", x: 840, fala: "zzz", em: 380, humor: (f) => (f < 140 ? "neutral" : "sleep") },
  { tipo: "meialua", x: 1060, fala: "alguém lembra a regra?", em: 305, humor: (f) => (f < 300 ? "sad" : "wow") },
  { tipo: "estrela", x: 1280, fala: "sei lá…", em: 150, humor: () => "sad" },
];
const ACHOU = 392;

function Relogio({ f }: { f: number }) {
  const giro = f * 9; // o tempo voando
  return (
    <div style={{ position: "absolute", left: 1600, top: 120, width: 210, height: 210 }}>
      <svg viewBox="0 0 100 100" width={210} height={210}>
        <circle cx="50" cy="54" r="44" fill={COR.linha} />
        <circle cx="50" cy="50" r="44" fill="#fff" stroke={COR.tinta} strokeWidth="4" />
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x="49" y="10" width="2" height="7" rx="1" fill={COR.tinta2} transform={`rotate(${i * 30} 50 50)`} />
        ))}
        <rect x="47.5" y="26" width="5" height="27" rx="2.5" fill={COR.tinta} transform={`rotate(${giro / 12} 50 50)`} />
        <rect x="48.5" y="16" width="3" height="37" rx="1.5" fill={COR.chiclete} transform={`rotate(${giro} 50 50)`} />
        <circle cx="50" cy="50" r="4" fill={COR.tinta} />
      </svg>
    </div>
  );
}

export function Problema() {
  const f = useCurrentFrame();
  const zoom = lerp(f, [430, 476], [1, 26], (t) => t * t * t);
  const celular = mola(f, ACHOU, { stiffness: 260, damping: 15 });
  const tela = lerp(f, [440, 456], [0, 1]);
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Fundo cor={COR.sup2} ponto="rgba(20,36,30,.07)" />
      <AbsoluteFill style={{ transform: `scale(${zoom})`, transformOrigin: "1548px 480px" }}>
        <div style={{ position: "absolute", left: 120, top: 92, width: 1400 }}>
          <Palavras texto="Juntou a turma…" inicio={18} passo={5} fonte={92} alinhamento="left" />
          <Palavras texto="e ninguém sabe o que jogar." inicio={100} passo={5} fonte={92} cor={COR.feltro} alinhamento="left" />
        </div>
        <Relogio f={f} />
        {/* sofá */}
        <div style={{ position: "absolute", left: 250, top: 600, width: 1420, height: 300, borderRadius: 70, background: COR.feltro, boxShadow: `0 16px 0 ${COR.feltroD}` }} />
        <div style={{ position: "absolute", left: 190, top: 760, width: 1540, height: 220, borderRadius: 60, background: COR.feltro, boxShadow: `0 18px 0 ${COR.feltroD}` }} />
        <div style={{ position: "absolute", left: 300, top: 980, width: 40, height: 80, borderRadius: 12, background: COR.feltroD }} />
        <div style={{ position: "absolute", left: 1580, top: 980, width: 40, height: 80, borderRadius: 12, background: COR.feltroD }} />
        {SOFA.map((p, k) => {
          const falaM = p.em !== undefined ? mola(f, p.em, { stiffness: 300, damping: 16 }) : 0;
          const falaSai = p.em !== undefined ? lerp(f, [p.em + 110, p.em + 122], [1, 0]) : 0;
          const vira = f > ACHOU + 8 ? 3.5 : lerp(f, [0, 480], [-1.5, 1.5]) * Math.sin(f / 40 + k);
          return (
            <div key={p.tipo} style={{ position: "absolute", left: p.x - 120, top: 548 }}>
              <div style={{ transform: `translateY(${respira(f, k * 17, 3)}px) rotate(${respira(f, k * 11, 1.5)}deg)` }}>
                <Peca tipo={p.tipo} tamanho={240} humor={f > ACHOU + 8 ? "wow" : p.humor(f)} olhar={[vira, 0]} atrasoPiscar={k * 50} />
              </div>
              {p.fala && falaM > 0.01 && (
                <div style={{ position: "absolute", left: 120, bottom: 262, transform: `translateX(-50%) scale(${falaM * falaSai})`, transformOrigin: "50% 100%" }}>
                  <Balao fonte={p.fala === "zzz" ? 40 : 34} fundo={p.fala === "zzz" ? COR.lilasT : "#fff"}>
                    {p.fala}
                  </Balao>
                </div>
              )}
            </div>
          );
        })}
        {/* Cápsula acha o app */}
        {(() => {
          const h = pulo(f, ACHOU - 6, 50, 26);
          return (
            <div style={{ position: "absolute", left: 1500 - 120, top: 548 + h.y }}>
              <Peca tipo="capsula" tamanho={240} humor={f < ACHOU ? "sleep" : "happy"} amassar={h.amassar} />
            </div>
          );
        })()}
        <div style={{ position: "absolute", left: 1530 - 75, top: 470 - 150, transform: `translateY(${(1 - celular) * 200}px) scale(${celular}) rotate(${(1 - celular) * 30 + 6}deg)`, opacity: celular > 0.02 ? 1 : 0 }}>
          <Celular largura={150}>
            <div style={{ position: "absolute", inset: 0, background: COR.noite, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14 }}>
              <Letreiro largura={120} inicio={-500} sombra={COR.noite3} />
              <Botao par={{ c: COR.gema, d: COR.gemaD }} altura={30} fonte={11} style={{ padding: "0 10px" }}>
                Escolher um jogo
              </Botao>
            </div>
            <div style={{ position: "absolute", inset: 0, background: COR.gemaT, opacity: tela }} />
          </Celular>
        </div>
        {f >= ACHOU && f < ACHOU + 60 && (
          <div style={{ position: "absolute", left: 1610, top: 300, font: `900 64px ${DISPLAY}`, color: COR.chiclete, transform: `scale(${mola(f, ACHOU, { stiffness: 400, damping: 12 })}) rotate(12deg)` }}>!</div>
        )}
      </AbsoluteFill>
      {Array.from({ length: 13 }, (_, i) => (
        <Som key={i} efeito={i % 2 ? "taque" : "tique"} em={i * 30 + 10} volume={0.35} />
      ))}
      <Som efeito="grilo" em={135} volume={0.5} />
      <Som efeito="grilo" em={330} volume={0.45} />
      {SOFA.filter((p) => p.em).map((p) => (
        <Som key={p.tipo} efeito="pop" em={p.em!} volume={0.4} />
      ))}
      <Som efeito="plim" em={ACHOU} volume={0.55} />
      <Som efeito="whoosh" em={438} volume={0.7} />
    </AbsoluteFill>
  );
}
