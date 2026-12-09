import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COR } from "../marca/cores";
import { DISPLAY, UI } from "../marca/fontes";
import { Peca, TIPOS } from "../marca/Peca";
import { Som } from "../Som";
import { lerp, mola, pulo, respira, sai, sorte, suave } from "../ui/anim";
import { Botao, Cartao, Celular, Fundo, Palavras } from "../ui/componentes";

/**
 * Cena 6 (0:56–1:06): os diferenciais, em tipografia cinética.
 * Sem cadastro (o formulário leva um carimbo), direto no navegador, num celular só passando
 * de mão em mão ou cada um no seu, reações ao vivo, placar da noite e o tema de Natal.
 */
const REACOES = ["😂", "🔥", "😱", "👏", "💀", "😍", "🤡", "🎉"];
const B = 150; // celular de mão em mão
const CADA = 300; // cada um no seu
const C = 390; // reações, placar, Natal
const NATAL = 505;

function Cadastro({ f }: { f: number }) {
  const carimbo = mola(f, 58, { stiffness: 420, damping: 13 });
  const voa = lerp(f, [118, 146], [0, 1], (t) => t * t);
  return (
    <div style={{ position: "absolute", left: 1080, top: 200, transform: `translate(${voa * 900}px, ${voa * -200}px) rotate(${-4 + voa * 40}deg)`, opacity: sai(f, 138, 8) }}>
      <Cartao style={{ width: 600, padding: "36px 40px", display: "grid", gap: 18 }} esp={12}>
        <div style={{ font: `900 40px ${DISPLAY}`, color: COR.tinta }}>Criar conta</div>
        {["Nome completo", "E-mail", "Senha", "Confirmar senha", "Data de nascimento"].map((c) => (
          <div key={c} style={{ height: 58, borderRadius: 16, border: `3px solid ${COR.linha}`, display: "flex", alignItems: "center", padding: "0 18px", font: `500 22px ${UI}`, color: "#9aaba3" }}>
            {c}
          </div>
        ))}
        <Botao par={{ c: COR.sup2, d: "#c9d5c9", texto: "#7d8f86" }} altura={70} fonte={26}>
          Criar conta
        </Botao>
      </Cartao>
      {f > 56 && (
        <div style={{ position: "absolute", left: 40, top: 230, transform: `rotate(-14deg) scale(${lerp(carimbo, [0, 1], [2.4, 1])})`, opacity: lerp(f, [56, 60], [0, 1]), border: `10px solid ${COR.erro}`, borderRadius: 26, padding: "8px 30px", font: `900 92px/1 ${DISPLAY}`, color: COR.erro, background: "rgba(255,255,255,.88)", whiteSpace: "nowrap" }}>
          NÃO PRECISA
        </div>
      )}
    </div>
  );
}

function Neve({ f }: { f: number }) {
  const t = f - NATAL;
  if (t < 0) return null;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: 70 }, (_, i) => {
        const x = sorte(i) * 1920 + Math.sin((t + i * 30) / 40) * 30;
        const vel = 2 + sorte(i + 99) * 3;
        const y = ((t * vel + sorte(i + 7) * 1200) % 1200) - 60;
        const r = 4 + sorte(i + 3) * 8;
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: r, height: r, borderRadius: "50%", background: "#fff", opacity: lerp(t, [0, 20], [0, 0.9]), boxShadow: "0 0 6px rgba(110,160,210,.5)" }} />;
      })}
    </AbsoluteFill>
  );
}

function Luzinhas({ f }: { f: number }) {
  const t = f - NATAL;
  if (t < 0) return null;
  const cores = [COR.natal, COR.gema, COR.menta, COR.ceu, COR.chiclete];
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 80, opacity: lerp(t, [0, 15], [0, 1]) }}>
      <svg width={1920} height={80} style={{ position: "absolute" }}>
        <path d="M0 20 Q 120 60 240 20 T 480 20 T 720 20 T 960 20 T 1200 20 T 1440 20 T 1680 20 T 1920 20" stroke="#2f4a3c" strokeWidth={4} fill="none" />
      </svg>
      {Array.from({ length: 16 }, (_, i) => {
        const x = 60 + i * 120;
        const y = 20 + 20 * Math.sin(((x % 240) / 240) * Math.PI);
        const brilho = 0.6 + 0.4 * Math.sin((t + i * 13) / 7);
        const c = cores[i % cores.length]!;
        return <div key={i} style={{ position: "absolute", left: x - 9, top: y + 4, width: 18, height: 26, borderRadius: "45% 45% 50% 50% / 40% 40% 60% 60%", background: c, opacity: brilho, boxShadow: `0 0 ${16 * brilho}px ${4 * brilho}px ${c}` }} />;
      })}
    </div>
  );
}

export function Diferenciais() {
  const f = useCurrentFrame();
  const noite = lerp(f, [NATAL - 10, NATAL + 10], [0, 1]);
  const x0 = 360;
  const passo = 240;
  // Celular passando de mão em mão: pula de peça em peça.
  const salto = lerp(f, [B + 20, CADA - 10], [0, 5], (t) => t);
  const iSalto = Math.min(5, Math.floor(salto));
  const fr = salto - iSalto;
  const celX = x0 + (iSalto + suave(Math.min(1, fr * 1.6))) * passo;
  const celY = 470 - Math.sin(Math.min(1, fr * 1.6) * Math.PI) * 160;
  return (
    <AbsoluteFill>
      <Fundo />
      <AbsoluteFill style={{ background: COR.noite, opacity: noite }} />
      {/* A: sem cadastro */}
      {f < B + 10 && (
        <div style={{ position: "absolute", left: 130, top: 270, width: 900, opacity: sai(f, B - 6, 14) }}>
          <Palavras texto="Sem cadastro." inicio={4} passo={5} fonte={150} alinhamento="left" />
          <Palavras texto="Direto no navegador." inicio={70} passo={5} fonte={84} cor={COR.feltro} alinhamento="left" style={{ marginTop: 18 }} />
        </div>
      )}
      {f < B + 10 && <Cadastro f={f} />}
      {/* B: celular só / cada um no seu */}
      {f >= B && f < C + 10 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 110, opacity: sai(f, C - 4, 12) }}>
          <Palavras texto="Num celular só," inicio={B + 4} passo={5} fonte={110} />
          {f >= CADA - 4 && <Palavras texto="ou cada um no seu." inicio={CADA} passo={5} fonte={110} cor={COR.feltro} />}
        </div>
      )}
      {/* C: legendas */}
      {f >= C && (
        <div style={{ position: "absolute", left: 120, top: 120, display: "grid", gap: 6 }}>
          {[
            ["Reações ao vivo.", C + 6],
            ["Placar da noite.", C + 80],
            ["E tema de Natal.", NATAL + 14],
          ].map(([t, em]) => (
            <Palavras key={t as string} texto={t as string} inicio={em as number} passo={4} fonte={88} cor={noite > 0.5 ? COR.noiteFg : COR.tinta} alinhamento="left" destaque={{ Natal: COR.natal, "Natal.": "#ff7b72" }} />
          ))}
        </div>
      )}
      <Luzinhas f={f} />
      {/* elenco */}
      {TIPOS.map((t, k) => {
        const entra = mola(f, B + k * 4, { stiffness: 220, damping: 17 });
        const temCel = f > B + 20 && f < CADA && iSalto === k && fr > 0.6;
        const h = pulo(f, CADA + k * 5, 40, 26);
        const gorroEm = NATAL + 20 + k * 8;
        const gorro = f > gorroEm;
        const coroaEm = C + 96;
        const enfeite = t === "estrela" && f > coroaEm && !gorro ? "coroa" : gorro ? "gorro" : null;
        if (f < B) return null;
        return (
          <div key={t} style={{ position: "absolute", left: x0 + k * passo - 110, top: 660 + (1 - entra) * 500 + h.y + respira(f, k * 11, 3) }}>
            <Peca tipo={t} tamanho={220} humor={temCel || (f > CADA && f < C) ? "happy" : f > NATAL ? "happy" : "neutral"} amassar={h.amassar} enfeite={enfeite} olhar={[f < CADA ? lerp(celX - (x0 + k * passo), [-400, 400], [-4, 4]) : 0, 0]} />
            {/* gorro caindo */}
            {f > gorroEm - 20 && f <= gorroEm && (
              <div style={{ position: "absolute", left: 0, top: lerp(f, [gorroEm - 20, gorroEm], [-400, 0], (q) => q * q) }}>
                <svg viewBox="0 0 64 64" width={220} height={220} style={{ overflow: "visible" }}>
                  <g transform="rotate(-8 32 5)" stroke={COR.tinta} strokeWidth={1.7} strokeLinejoin="round">
                    <path d="M20.5 6C21 -8 33 -16 46 -7C43.5 -4.5 42.5 0 43.5 6Z" fill={COR.natal} />
                    <circle cx={47} cy={-7} r={3.6} fill="#fff" />
                    <rect x={18.5} y={3} width={27} height={6.5} rx={3.25} fill="#fff" />
                  </g>
                </svg>
              </div>
            )}
            {/* cada um no seu: um celular por cabeça */}
            {f > CADA && f < C + 6 && (
              <div style={{ position: "absolute", left: 70, top: -170, transform: `scale(${mola(f, CADA + k * 5, { stiffness: 380, damping: 14 }) * sai(f, C - 6, 10)}) rotate(${(k % 2 ? 1 : -1) * 6}deg)` }}>
                <Celular largura={80} fundo={[COR.gema, COR.chiclete, COR.ceu, COR.lilas, COR.menta, COR.laranja][k]} />
              </div>
            )}
          </div>
        );
      })}
      {/* um celular só, de mão em mão */}
      {f > B + 10 && f < CADA + 4 && (
        <div style={{ position: "absolute", left: celX - 55, top: celY, transform: `rotate(${Math.sin(salto * Math.PI) * 20}deg) scale(${mola(f, B + 10, { stiffness: 300, damping: 15 }) * sai(f, CADA - 4, 8)})` }}>
          <Celular largura={110} fundo={COR.gema} />
        </div>
      )}
      {/* reações voando */}
      {f >= C &&
        Array.from({ length: 24 }, (_, i) => {
          const nasce = C + 8 + i * 4;
          const t = f - nasce;
          if (t < 0 || t > 120) return null;
          const x = 900 + sorte(i) * 900 + Math.sin(t / 9 + i) * 26;
          const y = 1100 - t * (8 + sorte(i + 5) * 4);
          if (y < 120) return null;
          return (
            <div key={i} style={{ position: "absolute", left: x, top: y, width: 110, height: 110, borderRadius: 34, background: "#fff", boxShadow: `0 6px 0 ${COR.linha}`, display: "grid", placeItems: "center", fontSize: 66, transform: `scale(${mola(f, nasce, { stiffness: 400, damping: 12 })}) rotate(${(sorte(i + 1) - 0.5) * 30}deg)`, opacity: lerp(y, [140, 380], [0, 1]) }}>
              {REACOES[i % REACOES.length]}
            </div>
          );
        })}
      <Neve f={f} />
      <Som efeito="pop" em={6} volume={0.4} />
      <Som efeito="carimbo" em={58} volume={0.9} />
      <Som efeito="whoosh" em={118} volume={0.6} />
      {[0, 1, 2, 3, 4].map((k) => (
        <Som key={k} efeito="pop" em={B + 30 + k * 26} volume={0.35} />
      ))}
      {TIPOS.map((_, k) => (
        <Som key={k} efeito="pop" em={CADA + k * 5} volume={0.3} />
      ))}
      {[0, 12, 24, 36, 48].map((q) => (
        <Som key={q} efeito="pop" em={C + 8 + q} volume={0.3} />
      ))}
      <Som efeito="plim" em={C + 96} volume={0.6} />
      <Som efeito="plim" em={NATAL + 20} volume={0.5} />
    </AbsoluteFill>
  );
}
