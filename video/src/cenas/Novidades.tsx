import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { COR, PAR } from "../marca/cores";
import { DISPLAY, UI } from "../marca/fontes";
import { Letreiro } from "../marca/Letreiro";
import { Peca, TIPOS, type Tipo } from "../marca/Peca";
import { Som } from "../Som";
import { lerp, mola, pulo, respira, sai, suave } from "../ui/anim";
import { Cartao, Fundo, Palavras } from "../ui/componentes";

/**
 * Cena 7 (1:08–1:20): o que a sala faz pela noite, em quatro blocos de 3 s.
 * Telão na TV, missões secretas, noite no automático e o filme da noite.
 */
export const BLOCO = 180;
const LADRILHOS = [PAR.gema, PAR.chiclete, PAR.ceu, PAR.menta];

/** Título e apoio, sempre do lado esquerdo, para o olho não ter que procurar. */
function Titulo({ texto, apoio, escuro = false }: { texto: string; apoio: string; escuro?: boolean }) {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "absolute", left: 120, top: 250, width: 700 }}>
      <Palavras texto={texto} inicio={2} passo={5} fonte={118} alinhamento="left" cor={escuro ? COR.creme : COR.tinta} />
      <div style={{ marginTop: 30, width: 600, font: `500 38px/1.35 ${UI}`, color: escuro ? COR.noiteFg2 : COR.tinta, opacity: lerp(f, [26, 40], [0, 1]) }}>{apoio}</div>
    </div>
  );
}

/* ---------- 1. a TV vira telão ---------- */

function Telao() {
  const f = useCurrentFrame();
  const tv = mola(f, 0, { stiffness: 170, damping: 18 });
  const podio = f > 82;
  const lugares: { tipo: Tipo; nome: string; alto: number; par: { c: string; d: string }; em: number }[] = [
    { tipo: "bolota", nome: "Bia", alto: 130, par: PAR.ceu, em: 100 },
    { tipo: "estrela", nome: "Nina", alto: 210, par: PAR.gema, em: 112 },
    { tipo: "meialua", nome: "Rafa", alto: 80, par: PAR.laranja, em: 90 },
  ];
  return (
    <AbsoluteFill>
      <Fundo cor={COR.noite} ponto="rgba(255,255,255,.05)" />
      <Titulo texto="A TV vira telão." apoio="Código, placar e pódio em tela grande, pra ninguém ficar de fora." escuro />
      <div style={{ position: "absolute", left: 860, top: 130, transform: `translateY(${(1 - tv) * -900}px)` }}>
        <div style={{ width: 960, height: 580, borderRadius: 44, background: COR.tinta, padding: 22, boxShadow: `0 18px 0 ${COR.noite3}` }}>
          <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: 26, background: podio ? COR.feltro : COR.giz, overflow: "hidden" }}>
            {!podio ? (
              <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 30 }}>
                <div style={{ font: `900 58px ${DISPLAY}`, color: COR.tinta }}>Entre com o código</div>
                <div style={{ display: "flex", gap: 20 }}>
                  {"R7KM".split("").map((c, k) => (
                    <div key={k} style={{ width: 150, height: 186, borderRadius: 38, background: LADRILHOS[k]!.c, boxShadow: `0 12px 0 ${LADRILHOS[k]!.d}`, display: "grid", placeItems: "center", font: `900 116px/1 ${DISPLAY}`, color: COR.tinta, transform: `scale(${mola(f, 14 + k * 6, { stiffness: 340, damping: 14 })}) rotate(${(k % 2 ? 1 : -1) * 3}deg)` }}>
                      {c}
                    </div>
                  ))}
                </div>
              </AbsoluteFill>
            ) : (
              <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 24 }}>
                {lugares.map((l) => {
                  const m = mola(f, l.em - 8, { stiffness: 200, damping: 18 });
                  const h = pulo(f, l.em + 10, 46, 28);
                  return (
                    <div key={l.nome} style={{ width: 220, display: "grid", justifyItems: "center", transform: `translateY(${(1 - m) * 520}px)` }}>
                      <div style={{ transform: `translateY(${h.y}px)` }}>
                        <Peca tipo={l.tipo} tamanho={170} humor="happy" amassar={h.amassar} enfeite={l.tipo === "estrela" ? "coroa" : null} />
                      </div>
                      <div style={{ width: "100%", height: l.alto, borderRadius: "24px 24px 0 0", background: l.par.c, display: "grid", placeItems: "center", font: `900 44px ${DISPLAY}`, color: COR.tinta }}>{l.nome}</div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        <div style={{ width: 260, height: 26, margin: "18px auto 0", borderRadius: 14, background: COR.tinta }} />
      </div>
      {/* a turma assistindo, de costas para a gente */}
      <div style={{ position: "absolute", left: 990, bottom: -20, display: "flex", gap: 60 }}>
        {TIPOS.slice(0, 4).map((t, k) => {
          const h = pulo(f, 116 + k * 6, 50, 28);
          return (
            <div key={t} style={{ transform: `translateY(${(1 - mola(f, 10 + k * 5)) * 300 + h.y}px)` }}>
              <Peca tipo={t} tamanho={180} silhueta={COR.feltroD} amassar={h.amassar} />
            </div>
          );
        })}
      </div>
      <Som efeito="whoosh" em={0} volume={0.5} />
      <Som efeito="plim" em={112} volume={0.6} />
    </AbsoluteFill>
  );
}

/* ---------- 2. missões secretas ---------- */

function Missoes({ missao }: { missao: string }) {
  const f = useCurrentFrame();
  const vira = lerp(f, [30, 50], [180, 0], suave);
  const carta = mola(f, 8, { stiffness: 190, damping: 17 });
  const feita = mola(f, 122, { stiffness: 420, damping: 13 });
  return (
    <AbsoluteFill>
      <Fundo cor={COR.lilasT} ponto="rgba(20,36,30,.07)" />
      <Titulo texto="Missões secretas." apoio="Cada um apronta a sua, no meio dos outros jogos, sem ninguém perceber." />
      <div style={{ position: "absolute", left: 1000, top: 150, perspective: 1800, transform: `translateY(${(1 - carta) * 900}px) rotate(${-4 + respira(f, 0, 0.8)}deg)` }}>
        <div style={{ position: "relative", width: 700, height: 460, transform: `rotateY(${vira}deg)`, transformStyle: "preserve-3d" }}>
          <div style={{ position: "absolute", inset: 0, borderRadius: 48, background: COR.noite, boxShadow: `0 16px 0 ${COR.noite3}`, padding: "50px 56px", backfaceVisibility: "hidden" }}>
            <div style={{ font: `700 32px ${UI}`, color: COR.noiteFg2 }}>Sua missão</div>
            <div style={{ marginTop: 22, font: `900 62px/1.12 ${DISPLAY}`, color: COR.creme }}>{missao}</div>
          </div>
          <div style={{ position: "absolute", inset: 0, borderRadius: 48, background: COR.lilas, boxShadow: `0 16px 0 ${COR.lilasD}`, display: "grid", placeItems: "center", font: `900 280px/1 ${DISPLAY}`, color: COR.tinta, transform: "rotateY(180deg)", backfaceVisibility: "hidden" }}>?</div>
        </div>
        {f > 120 && (
          <div style={{ position: "absolute", right: -50, bottom: -56, transform: `rotate(8deg) scale(${lerp(feita, [0, 1], [2.2, 1])})`, opacity: lerp(f, [120, 124], [0, 1]), background: COR.menta, boxShadow: `0 10px 0 ${COR.mentaD}`, borderRadius: 34, padding: "18px 40px", font: `900 66px ${DISPLAY}`, color: COR.tinta }}>Cumprida! +3</div>
        )}
      </div>
      <div style={{ position: "absolute", left: 120, bottom: 60, display: "flex", gap: 46 }}>
        {(["bolota", "pino", "tijolo"] as Tipo[]).map((t, k) => {
          const pino = t === "pino";
          const h = pino ? pulo(f, 126, 60, 30) : { y: 0, amassar: 1 };
          return (
            <div key={t} style={{ transform: `translateY(${(1 - mola(f, 12 + k * 6)) * 400 + h.y}px)` }}>
              <Peca tipo={t} tamanho={190} humor={pino ? (f > 122 ? "happy" : "sus") : f > 130 ? "wow" : "neutral"} olhar={pino ? [f > 60 ? 3 : -3, 0] : [0, 0]} amassar={h.amassar} />
            </div>
          );
        })}
      </div>
      <Som efeito="whoosh" em={0} volume={0.5} />
      <Som efeito="pop" em={36} volume={0.5} />
      <Som efeito="carimbo" em={122} volume={0.8} />
    </AbsoluteFill>
  );
}

/* ---------- 3. noite no automático ---------- */

const NOITE: { nome: string; tipo: Tipo; par: (typeof PAR)["gema"] }[] = [
  { nome: "Quiz Relâmpago", tipo: "capsula", par: PAR.ceu },
  { nome: "Desenha Aí", tipo: "meialua", par: PAR.menta },
  { nome: "Verdade ou desafio", tipo: "estrela", par: PAR.laranja },
  { nome: "Grande final", tipo: "tijolo", par: PAR.lilas },
];

function Automatico() {
  const f = useCurrentFrame();
  // A fila anda sozinha: um jogo a cada 34 quadros, parando em cada um.
  const passo = lerp(f, [30, 132], [0, 3]);
  const i = Math.floor(passo);
  const pos = i + suave(Math.min(1, (passo - i) * 2));
  return (
    <AbsoluteFill>
      <Fundo cor={COR.gemaT} ponto="rgba(20,36,30,.07)" />
      <Titulo texto="A noite anda sozinha." apoio="Diga o clima e o tempo. A sala escolhe os jogos e emenda até a grande final." />
      <div style={{ position: "absolute", left: 860, top: 0, width: 1060, height: 1080, overflow: "hidden" }}>
        {NOITE.map((n, k) => {
          const d = k - pos;
          const perto = Math.max(0, 1 - Math.abs(d));
          const final = k === 3;
          const h = pulo(f, 30 + k * 34 + 6, 34, 24);
          return (
            <div key={n.nome} style={{ position: "absolute", left: 90, top: 390 + d * 320, width: 820, height: 270, transform: `translateX(${(1 - mola(f, k * 6, { stiffness: 180, damping: 18 })) * 1000}px) scale(${0.8 + 0.22 * perto})`, opacity: 0.45 + 0.55 * perto }}>
              <Cartao fundo={perto > 0.5 ? n.par.c : "#fff"} sombra={perto > 0.5 ? n.par.d : "#ead5a0"} raio={44} esp={14} style={{ height: 250, display: "flex", alignItems: "center", gap: 34, padding: "0 44px" }}>
                <div style={{ transform: `translateY(${h.y}px)` }}>
                  <Peca tipo={n.tipo} tamanho={160} humor={perto > 0.5 ? "happy" : "neutral"} amassar={h.amassar} enfeite={final && perto > 0.5 ? "coroa" : null} />
                </div>
                <div style={{ font: `900 66px/1.05 ${DISPLAY}`, color: COR.tinta }}>{n.nome}</div>
              </Cartao>
            </div>
          );
        })}
      </div>
      <Som efeito="whoosh" em={0} volume={0.5} />
      {[34, 68, 102].map((q) => (
        <Som key={q} efeito="pop" em={q} volume={0.5} />
      ))}
      <Som efeito="plim" em={136} volume={0.6} />
    </AbsoluteFill>
  );
}

/* ---------- 4. o filme da noite ---------- */

function Filme() {
  const f = useCurrentFrame();
  const quadro = mola(f, 4, { stiffness: 170, damping: 18 });
  const cena = f < 66 ? 0 : f < 112 ? 1 : 2;
  const fundo = [COR.ceuT, COR.chiclete, COR.noite][cena]!;
  const desenho = lerp(f, [18, 58], [0, 1]);
  const anda = lerp(f, [14, 172], [0, 1]);
  return (
    <AbsoluteFill>
      <Fundo cor={COR.tinta} ponto="rgba(255,255,255,.05)" />
      <Titulo texto="E no fim, o filme da noite." apoio="Os melhores momentos viram um vídeo pra mandar no grupo." escuro />
      {/* fitas de filme passando atrás */}
      {[-1, 1].map((lado) => (
        <div key={lado} style={{ position: "absolute", left: 1310 + lado * 390, top: -300, width: 130, height: 1700, background: "#0b1612", transform: `translateY(${((f * 3 * lado) % 90) * 1}px)`, display: "grid", justifyItems: "center", alignContent: "start", gap: 40, paddingTop: 20 }}>
          {Array.from({ length: 19 }, (_, k) => (
            <span key={k} style={{ width: 62, height: 50, borderRadius: 14, background: COR.tinta }} />
          ))}
        </div>
      ))}
      <div style={{ position: "absolute", left: 1125, top: 90, width: 500, height: 890, borderRadius: 48, overflow: "hidden", background: fundo, border: `12px solid ${COR.creme}`, transform: `translateY(${(1 - quadro) * 1100}px) rotate(${2 + respira(f, 0, 0.7)}deg)` }}>
        {cena === 0 && (
          <AbsoluteFill style={{ padding: 40, gap: 26 }}>
            <div style={{ font: `900 46px/1.1 ${DISPLAY}`, color: COR.tinta }}>Era para ser uma girafa</div>
            <div style={{ height: 520, borderRadius: 32, background: "#fff", display: "grid", placeItems: "center" }}>
              <svg viewBox="0 0 200 260" width={360} height={470} fill="none" stroke={COR.tinta} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
                <path pathLength={1} strokeDasharray={1} strokeDashoffset={1 - desenho} d="M50 235V170C48 150 62 142 84 142L108 60C104 40 122 26 140 34L172 46C178 58 168 66 154 64L136 66L124 150C136 160 136 176 134 236M72 236V182M112 236V184M116 34L112 14M130 30L132 10M50 170C38 176 34 190 38 202" />
                {[[70, 160], [96, 168], [112, 110], [118, 84], [120, 160]].map(([x, y], k) => (
                  <circle key={k} cx={x} cy={y} r={6} fill={COR.laranja} stroke="none" opacity={desenho > 0.5 + k * 0.1 ? 1 : 0} />
                ))}
                <circle cx={142} cy={47} r={3.5} fill={COR.tinta} stroke="none" opacity={desenho > 0.5 ? 1 : 0} />
              </svg>
            </div>
            <div style={{ font: `700 32px ${UI}`, color: COR.tinta2 }}>desenho do Léo</div>
          </AbsoluteFill>
        )}
        {cena === 1 && (
          <AbsoluteFill style={{ padding: 44, justifyContent: "center", gap: 34 }}>
            <div style={{ font: `700 34px/1.25 ${UI}`, color: COR.tinta }}>O pior lugar para o celular tocar alto:</div>
            <div style={{ font: `900 80px/1.02 ${DISPLAY}`, color: COR.tinta, transform: `scale(${lerp(mola(f, 74, { stiffness: 380, damping: 13 }), [0, 1], [0.5, 1])})`, transformOrigin: "0 50%" }}>no meio do velório.</div>
            <Peca tipo="capsula" tamanho={190} humor="happy" />
          </AbsoluteFill>
        )}
        {cena === 2 && (
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", gap: 40 }}>
            <div style={{ transform: `translateY(${pulo(f, 118, 60, 30).y}px)` }}>
              <Peca tipo="estrela" tamanho={300} humor="happy" enfeite="coroa" />
            </div>
            <div style={{ textAlign: "center", font: `900 62px/1.08 ${DISPLAY}`, color: COR.creme }}>
              Nina levou
              <br />a noite
            </div>
            <Letreiro largura={360} inicio={-500} sombra={COR.noite3} />
          </AbsoluteFill>
        )}
        <div style={{ position: "absolute", left: 30, right: 30, bottom: 26, height: 12, borderRadius: 6, background: "rgba(20,36,30,.25)" }}>
          <div style={{ width: `${anda * 100}%`, height: "100%", borderRadius: 6, background: COR.gema }} />
        </div>
      </div>
      <AbsoluteFill style={{ background: "#fff", opacity: Math.max(sai(f, 66, 8) * (f >= 66 ? 1 : 0), sai(f, 112, 8) * (f >= 112 ? 1 : 0)) * 0.35 }} />
      <Som efeito="whoosh" em={0} volume={0.5} />
      <Som efeito="toque" em={66} volume={0.6} />
      <Som efeito="toque" em={112} volume={0.6} />
      <Som efeito="plim" em={122} volume={0.5} />
    </AbsoluteFill>
  );
}

export function Novidades() {
  return (
    <AbsoluteFill>
      <Sequence durationInFrames={BLOCO} name="Telão">
        <Telao />
      </Sequence>
      <Sequence from={BLOCO} durationInFrames={BLOCO} name="Missões secretas">
        <Missoes missao="Faça alguém falar a palavra “churrasco”." />
      </Sequence>
      <Sequence from={2 * BLOCO} durationInFrames={BLOCO} name="Noite no automático">
        <Automatico />
      </Sequence>
      <Sequence from={3 * BLOCO} durationInFrames={BLOCO} name="Filme da noite">
        <Filme />
      </Sequence>
    </AbsoluteFill>
  );
}
