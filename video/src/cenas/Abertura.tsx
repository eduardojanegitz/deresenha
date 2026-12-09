import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COR } from "../marca/cores";
import { DISPLAY, UI } from "../marca/fontes";
import { Peca, type Tipo } from "../marca/Peca";
import { Som } from "../Som";
import { lerp, mola, pulo, suave, tremor } from "../ui/anim";
import { Botao, Celular, Fundo } from "../ui/componentes";

/**
 * Cena 1 (0:00–0:04): o gancho. TRUCO! SEIS! NOVE! DOZE! na batida, cada grito numa cor,
 * com as peças pulando. Corta para o celular: "Corre ou aceita?" e um dedo toca em Aceitar.
 */
const GRITOS: { txt: string; fundo: string; raio: string; peca: Tipo; x: number; y: number }[] = [
  { txt: "TRUCO!", fundo: COR.gema, raio: COR.gemaD, peca: "tijolo", x: -690, y: 700 },
  { txt: "SEIS!", fundo: COR.chiclete, raio: COR.chicleteD, peca: "bolota", x: 700, y: 640 },
  { txt: "NOVE!", fundo: COR.ceu, raio: COR.ceuD, peca: "meialua", x: -380, y: 900 },
  { txt: "DOZE!", fundo: COR.menta, raio: COR.mentaD, peca: "estrela", x: 420, y: 880 },
];

function Raios({ cor, giro }: { cor: string; giro: number }) {
  return (
    <AbsoluteFill
      style={{
        background: `repeating-conic-gradient(from ${giro}deg at 50% 55%, ${cor} 0deg 9deg, transparent 9deg 22.5deg)`,
        opacity: 0.55,
      }}
    />
  );
}

function Gritos() {
  const f = useCurrentFrame();
  const i = Math.min(3, Math.floor(f / 30));
  const g = GRITOS[i]!;
  const local = f - i * 30;
  const slam = mola(local, 0, { stiffness: 420, damping: 19 });
  const esc = lerp(slam, [0, 1], [2.6, 1]);
  const tr = tremor(f, i * 30, 22, 14);
  return (
    <AbsoluteFill style={{ background: g.fundo, transform: `translate(${tr.x}px, ${tr.y}px)` }}>
      <Raios cor={g.raio} giro={f * 0.6 + i * 11} />
      {/* peças que já gritaram ficam na tela */}
      {GRITOS.slice(0, i + 1).map((p, k) => {
        const m = mola(f, k * 30 + 3, { stiffness: 300, damping: 14 });
        const h = pulo(f, k * 30 + 30, 50, 24);
        return (
          <div key={k} style={{ position: "absolute", left: 960 + p.x - 160, top: p.y - 160 + (1 - m) * 600 + h.y, transform: `rotate(${(k % 2 ? 1 : -1) * 8}deg)` }}>
            <Peca tipo={p.peca} humor={k === i ? "wow" : "happy"} tamanho={320} amassar={h.amassar} />
          </div>
        );
      })}
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
        <div
          style={{
            font: `900 330px/1 ${DISPLAY}`,
            letterSpacing: "-0.03em",
            color: COR.creme,
            WebkitTextStroke: `22px ${COR.noite}`,
            paintOrder: "stroke fill",
            textShadow: `10px 14px 0 ${COR.noite}`,
            transform: `scale(${esc}) rotate(${(i % 2 ? 1 : -1) * 4}deg)`,
            opacity: lerp(local, [0, 3], [0, 1]),
          }}
        >
          {g.txt}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function TelaAceita() {
  const f = useCurrentFrame() - 120;
  const sobe = mola(f, 0, { stiffness: 140, damping: 18 });
  const toque = 90; // quadro 210
  const aperta = lerp(f, [toque - 4, toque, toque + 8], [0, 1, 0.2]);
  const dedo = lerp(f, [toque - 34, toque - 2], [0, 1], suave);
  const onda = lerp(f, [toque, toque + 26], [0, 1], suave);
  // Zoom para dentro da tela no final, emendando com a cena 2 (fundo verde-noite).
  const zoom = lerp(f, [toque + 6, 120], [1, 9], (t) => t * t * t);
  return (
    <AbsoluteFill>
      <Fundo />
      <AbsoluteFill style={{ transform: `scale(${zoom})`, transformOrigin: "1180px 800px" }}>
        <div style={{ position: "absolute", left: 160, top: 300, width: 760 }}>
          <div style={{ font: `900 128px/1.0 ${DISPLAY}`, color: COR.tinta, letterSpacing: "-0.02em" }}>
            {["Corre", "ou", "aceita?"].map((w, k) => {
              const m = mola(f, 8 + k * 5, { stiffness: 260, damping: 16 });
              return (
                <span key={k} style={{ display: "inline-block", marginRight: 30, transform: `translateY(${(1 - m) * 80}px)`, opacity: m, color: k === 2 ? COR.feltro : COR.tinta }}>
                  {w}
                </span>
              );
            })}
          </div>
          <div style={{ marginTop: 28, font: `500 34px/1.4 ${UI}`, color: COR.tinta2, opacity: lerp(f, [26, 40], [0, 1]) }}>A mão vale 12. A turma inteira tá olhando.</div>
        </div>
        <div style={{ position: "absolute", left: 1200 - 210, top: 140 + (1 - sobe) * 1000, transform: `rotate(${lerp(sobe, [0, 1], [12, 4])}deg)` }}>
          <Celular largura={420} fundo={COR.feltro}>
            {/* Tela real do Truco: o pedido aparece grande e a caixa vinho pede a resposta. */}
            <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", padding: "100px 22px 30px" }}>
              <div style={{ font: `900 118px/1 ${DISPLAY}`, color: "#ffd34d", WebkitTextStroke: "5px #7a1424", paintOrder: "stroke fill", textShadow: "0 9px 0 #7a1424", transform: `rotate(-4deg) scale(${lerp(mola(f, 10, { stiffness: 380, damping: 14 }), [0, 1], [0.3, 1])})` }}>DOZE!</div>
              <div style={{ marginTop: 40, display: "flex", gap: 12 }}>
                {["7♣", "A♠", "3♥"].map((c, k) => (
                  <div key={c} style={{ width: 96, height: 136, borderRadius: 14, background: "#fff", boxShadow: `0 5px 0 ${COR.feltroD}`, display: "grid", placeItems: "center", font: `900 40px ${DISPLAY}`, color: c.includes("♥") ? COR.erro : COR.tinta, transform: `rotate(${(k - 1) * 7}deg) translateY(${Math.abs(k - 1) * 10}px)` }}>
                    {c}
                  </div>
                ))}
              </div>
              <div style={{ flex: 1 }} />
              <div style={{ width: "100%", background: "#7a1424", borderRadius: 24, padding: 16, display: "grid", gap: 12 }}>
                <div style={{ textAlign: "center", color: "#fff", font: `900 26px/1.1 ${DISPLAY}` }}>Rafa pediu DOZE!</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <Botao par={{ c: COR.ok, d: "#17773f", texto: "#1d1d24" }} altura={70} fonte={26} apertado={aperta} style={{ padding: 0 }}>
                    Aceito!
                  </Botao>
                  <Botao par={{ c: "rgba(255,255,255,.15)", d: "rgba(0,0,0,.25)", texto: "#fff" }} altura={70} fonte={26} style={{ padding: 0 }}>
                    Corro 🐔
                  </Botao>
                </div>
              </div>
            </div>
            {/* onda do toque que pinta a tela de verde-noite */}
            <div style={{ position: "absolute", left: 105, top: 742, width: 40, height: 40, marginLeft: -20, marginTop: -20, borderRadius: "50%", background: COR.noite, transform: `scale(${onda * 60})`, opacity: onda > 0 ? 1 : 0 }} />
          </Celular>
        </div>
        {/* dedo: um círculo de toque */}
        <div
          style={{
            position: "absolute",
            left: lerp(dedo, [0, 1], [1500, 1120]),
            top: lerp(dedo, [0, 1], [1100, 905]),
            width: 90,
            height: 90,
            marginLeft: -45,
            marginTop: -45,
            borderRadius: "50%",
            background: "rgba(255,255,255,.55)",
            border: `6px solid ${COR.tinta}`,
            transform: `scale(${1 - aperta * 0.25})`,
            opacity: dedo > 0 && onda < 0.4 ? 1 : 0,
          }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function Abertura() {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ background: COR.noite }}>
      {f < 120 ? <Gritos /> : <TelaAceita />}
      {[0, 30, 60, 90].map((q) => (
        <Som key={q} efeito="carimbo" em={q} volume={0.45} />
      ))}
      <Som efeito="whoosh" em={120} volume={0.6} />
      <Som efeito="toque" em={210} volume={0.9} />
      <Som efeito="whoosh" em={216} volume={0.8} />
    </AbsoluteFill>
  );
}
