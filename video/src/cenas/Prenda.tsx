import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COR } from "../marca/cores";
import { DISPLAY, UI } from "../marca/fontes";
import { Peca, type Tipo } from "../marca/Peca";
import { Som } from "../Som";
import { lerp, mola, respira, sai, sorte, suave, tremor } from "../ui/anim";
import { Balao, Cartao, Fundo } from "../ui/componentes";

/**
 * Cena 7 (1:06–1:14): o momento de humor. Fim de partida, o Tijolo ficou em último, rufar,
 * a carta vira com uma prenda de verdade do app (src/content/sala.ts, PENALTIES) e ele se
 * declara para o abajur. O abajur apaga. A turma manda 😂 💀 🤡.
 */
const PRENDA = "Faça uma declaração de amor dramática para um objeto da sala.";
const SOBE = 100;
const VIRA = 200;
const PALCO = 262;
const DECLARA = 300;
const APAGA = 410;

function Fim({ f }: { f: number }) {
  const linhas: { nome: string; tipo: Tipo; pts: number }[] = [
    { nome: "Nina", tipo: "estrela", pts: 980 },
    { nome: "Bia", tipo: "bolota", pts: 860 },
    { nome: "Léo", tipo: "pino", pts: 610 },
    { nome: "Caio", tipo: "tijolo", pts: 90 },
  ];
  const foco = lerp(f, [44, 56], [0, 1]);
  const sobe = lerp(f, [SOBE, SOBE + 26], [0, 1], (t) => t * t);
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `translateY(${sobe * -1100}px)` }}>
      <div style={{ width: 860 }}>
        <div style={{ font: `900 70px ${DISPLAY}`, color: COR.noiteFg, marginBottom: 22, transform: `translateY(${(1 - mola(f, 0, { stiffness: 240, damping: 18 })) * -100}px)` }}>Fim de partida</div>
        <div style={{ display: "grid", gap: 14 }}>
          {linhas.map((l, k) => {
            const m = mola(f, 4 + k * 6, { stiffness: 300, damping: 18 });
            const ultimo = k === 3;
            const tr = ultimo ? tremor(f, 52, 14, 24) : { x: 0, y: 0 };
            return (
              <div key={l.nome} style={{ display: "flex", alignItems: "center", gap: 20, padding: "10px 24px", borderRadius: 24, background: ultimo ? COR.chiclete : COR.noite2, boxShadow: `0 6px 0 ${ultimo ? COR.chicleteD : COR.noite3}`, transform: `translateX(${(1 - m) * 400 + tr.x}px) translateY(${tr.y}px) scale(${ultimo ? 1 + 0.06 * foco : 1})`, opacity: m * (ultimo ? 1 : 1 - 0.6 * foco) }}>
                <span style={{ width: 50, font: `900 36px ${DISPLAY}`, color: ultimo ? COR.tinta : COR.noiteFg2 }}>{k + 1}º</span>
                <Peca tipo={l.tipo} tamanho={84} humor={ultimo ? "sad" : "happy"} />
                <span style={{ font: `800 40px ${DISPLAY}`, color: ultimo ? COR.tinta : COR.noiteFg }}>{l.nome}</span>
                <span style={{ marginLeft: "auto", font: `900 42px ${DISPLAY}`, color: ultimo ? COR.tinta : COR.noiteFg, fontVariantNumeric: "tabular-nums" }}>{l.pts}</span>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
}

function CartaPrenda({ f }: { f: number }) {
  const entra = mola(f, SOBE + 10, { stiffness: 160, damping: 16 });
  const tremeT = f < VIRA ? lerp(f, [SOBE + 20, VIRA], [0, 1]) : 0;
  const treme = Math.sin(f * 1.7) * 4 * tremeT;
  const vira = lerp(f, [VIRA, VIRA + 18], [180, 0], suave);
  const vai = lerp(f, [PALCO, PALCO + 30], [0, 1], suave);
  const escala = lerp(vai, [0, 1], [1, 0.62]) * lerp(entra, [0, 1], [0.4, 1]) * (1 + 0.06 * tremeT);
  const y = lerp(vai, [0, 1], [0, -330]) + (1 - entra) * 900;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", perspective: 1800 }}>
      <div style={{ position: "relative", width: 1100, height: 440, transform: `translateY(${y}px) scale(${escala}) rotate(${treme}deg) rotateY(${vira}deg)`, transformStyle: "preserve-3d" }}>
        {/* frente: a prenda */}
        <div style={{ position: "absolute", inset: 0, backfaceVisibility: "hidden" }}>
          <Cartao style={{ width: "100%", height: "100%", overflow: "hidden", display: "flex", flexDirection: "column" }} sombra={COR.chicleteD} esp={14} raio={44}>
            <div style={{ background: COR.chiclete, padding: "22px 44px", display: "flex", alignItems: "center", gap: 18, font: `900 50px ${DISPLAY}`, color: COR.tinta }}>
              Prenda pro Caio <span style={{ fontSize: 46 }}>🎭</span>
            </div>
            <div style={{ flex: 1, display: "grid", placeItems: "center", padding: "0 60px", font: `900 62px/1.15 ${DISPLAY}`, color: COR.tinta, textAlign: "center", textWrap: "balance" }}>{PRENDA}</div>
          </Cartao>
        </div>
        {/* verso */}
        <div style={{ position: "absolute", inset: 0, backfaceVisibility: "hidden", transform: "rotateY(180deg)", borderRadius: 44, background: COR.chiclete, boxShadow: `0 14px 0 ${COR.chicleteD}`, display: "grid", placeItems: "center" }}>
          <div style={{ font: `900 230px/1 ${DISPLAY}`, color: COR.creme, WebkitTextStroke: `14px ${COR.noite}`, paintOrder: "stroke fill" }}>?</div>
        </div>
      </div>
    </AbsoluteFill>
  );
}

function Abajur({ f }: { f: number }) {
  const ligado = f > DECLARA - 10 && f < APAGA;
  const luz = ligado ? lerp(f, [DECLARA - 10, DECLARA], [0, 1]) : 0;
  const balanca = f > APAGA ? Math.sin((f - APAGA) / 4) * 6 * Math.exp(-(f - APAGA) / 30) : 0;
  return (
    <div style={{ position: "absolute", left: 1220, top: 520, width: 300, height: 520, transform: `rotate(${balanca}deg)`, transformOrigin: "50% 100%" }}>
      {/* cone de luz */}
      <div style={{ position: "absolute", left: -110, top: 170, width: 520, height: 360, background: `linear-gradient(rgba(255,194,61,${0.42 * luz}), rgba(255,194,61,0))`, clipPath: "polygon(36% 0, 64% 0, 100% 100%, 0 100%)" }} />
      <svg viewBox="0 0 300 520" width={300} height={520} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
        <rect x="140" y="170" width="20" height="300" rx="8" fill={COR.tinta2} />
        <ellipse cx="150" cy="488" rx="96" ry="24" fill={COR.tinta} />
        <ellipse cx="150" cy="478" rx="96" ry="24" fill={COR.tinta2} />
        <path d="M70 180 L105 40 L195 40 L230 180 Z" fill={luz > 0.5 ? COR.gema : "#7d6a3a"} stroke={COR.tinta} strokeWidth="8" strokeLinejoin="round" />
        <rect x="128" y="176" width="44" height="22" rx="8" fill={COR.tinta} />
        {/* cordinha */}
        <path d={`M200 150 L200 ${f > APAGA - 6 && f < APAGA + 6 ? 250 : 230}`} stroke={COR.tinta} strokeWidth="4" />
        <circle cx="200" cy={f > APAGA - 6 && f < APAGA + 6 ? 256 : 236} r="8" fill={COR.tinta} />
      </svg>
    </div>
  );
}

export function Prenda() {
  const f = useCurrentFrame();
  const palco = lerp(f, [PALCO, PALCO + 24], [0, 1], suave);
  const apagou = f > APAGA;
  const ajoelha = lerp(f, [PALCO + 10, DECLARA], [0, 1], suave);
  const espiaM = mola(f, SOBE + 24, { stiffness: 200, damping: 16 }) * sai(f, VIRA + 30, 16);
  return (
    <AbsoluteFill>
      <Fundo cor={COR.noite} ponto="rgba(234,244,238,.06)" />
      {/* holofote */}
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% ${f < PALCO ? 52 : 70}%, rgba(255,243,214,.12), transparent 55%)` }} />
      {f < SOBE + 30 && <Fim f={f} />}
      {/* Meia-Lua espiando o suspense */}
      <div style={{ position: "absolute", right: 140, bottom: -60 + (1 - espiaM) * -260 + espiaM * 0, transform: `translateY(${(1 - espiaM) * 260}px)` }}>
        <Peca tipo="meialua" tamanho={260} humor="wow" olhar={[-3, -2]} />
      </div>
      {f >= SOBE && <CartaPrenda f={f} />}
      {/* palco: Tijolo se declara para o abajur */}
      {f >= PALCO && (
        <AbsoluteFill style={{ opacity: palco }}>
          <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 140, background: COR.noite2 }} />
          <Abajur f={f} />
          <div style={{ position: "absolute", left: 640, top: 690 + (1 - palco) * 300, transform: `rotate(${lerp(ajoelha, [0, 1], [0, 12])}deg)`, transformOrigin: "50% 100%" }}>
            <Peca tipo="tijolo" tamanho={250} humor={apagou ? "sad" : f > DECLARA ? "happy" : "sad"} amassar={lerp(ajoelha, [0, 1], [1, 1.25])} olhar={[3, -1]} />
          </div>
          {/* corações */}
          {f > DECLARA &&
            !apagou &&
            Array.from({ length: 9 }, (_, i) => {
              const t = f - (DECLARA + i * 11);
              if (t < 0) return null;
              return (
                <div key={i} style={{ position: "absolute", left: 830 + sorte(i) * 240 + Math.sin(t / 8 + i) * 20, top: 760 - t * 3.4, fontSize: 54, color: COR.chiclete, opacity: lerp(t, [60, 90], [1, 0]), transform: `scale(${mola(f, DECLARA + i * 11, { stiffness: 380, damping: 12 })})` }}>
                  ♥
                </div>
              );
            })}
          {f > DECLARA + 6 && f < APAGA + 70 && (
            <div style={{ position: "absolute", left: 500, top: 520, transform: `scale(${mola(f, DECLARA + 6, { stiffness: 320, damping: 15 })})`, transformOrigin: "30% 100%" }}>
              <Balao rabo="esquerda" fonte={40}>
                {apagou ? "…abajur?" : "Abajur, você ilumina a minha vida."}
              </Balao>
            </div>
          )}
          {apagou && (
            <div style={{ position: "absolute", left: 0, right: 0, bottom: 30, textAlign: "center", font: `800 40px ${UI}`, color: COR.noiteFg2, opacity: lerp(f, [APAGA + 14, APAGA + 26], [0, 1]) }}>
              O abajur não correspondeu.
            </div>
          )}
          {/* a turma reage */}
          {Array.from({ length: 12 }, (_, i) => {
            const nasce = APAGA + 12 + i * 4;
            const t = f - nasce;
            if (t < 0) return null;
            // Só nas laterais, para não tapar o Tijolo nem a legenda.
            const lado = i % 2 ? 1500 + sorte(i + 40) * 300 : 80 + sorte(i + 40) * 380;
            const e = ["😂", "💀", "🤡", "😂", "👏"][i % 5];
            return (
              <div key={i} style={{ position: "absolute", left: lado, top: 1100 - t * (9 + sorte(i) * 5), width: 104, height: 104, borderRadius: 32, background: "#fff", boxShadow: `0 6px 0 ${COR.linha}`, display: "grid", placeItems: "center", fontSize: 62, transform: `scale(${mola(f, nasce, { stiffness: 400, damping: 12 })}) rotate(${(sorte(i + 9) - 0.5) * 30}deg)` }}>
                {e}
              </div>
            );
          })}
        </AbsoluteFill>
      )}
      {/* luz da sala apaga junto */}
      <AbsoluteFill style={{ background: "#000", opacity: apagou ? lerp(f, [APAGA, APAGA + 2], [0, 0.25]) : 0, pointerEvents: "none" }} />
      <Som efeito="pop" em={52} volume={0.6} />
      <Som efeito="whoosh" em={SOBE} volume={0.5} />
      <Som efeito="plim" em={VIRA} volume={0.8} />
      <Som efeito="whoosh" em={VIRA} volume={0.5} />
      {[0, 22, 44, 66].map((q) => (
        <Som key={q} efeito="coracao" em={DECLARA + q} volume={0.35} />
      ))}
      <Som efeito="toque" em={APAGA} volume={1} />
      {[0, 9, 18, 27].map((q) => (
        <Som key={q} efeito="pop" em={APAGA + 12 + q} volume={0.4} />
      ))}
    </AbsoluteFill>
  );
}
