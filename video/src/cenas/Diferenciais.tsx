import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COR } from "../marca/cores";
import { DISPLAY, UI } from "../marca/fontes";
import { Peca, TIPOS, type Enfeite } from "../marca/Peca";
import { Som } from "../Som";
import { lerp, mola, pulo, respira, sai, sorte, suave } from "../ui/anim";
import { Botao, Cartao, Celular, Fundo, Palavras } from "../ui/componentes";

/**
 * Cena 6 (0:56–1:08): os diferenciais, em tipografia cinética.
 * Sem cadastro (o formulário leva um carimbo), direto no navegador, num celular só passando
 * de mão em mão ou cada um no seu, reações ao vivo, placar da noite e os visuais do site.
 */
const REACOES = ["😂", "🔥", "😱", "👏", "💀", "😍", "🤡", "🎉"];
const B = 150; // celular de mão em mão
const CADA = 300; // cada um no seu
const C = 390; // reações, placar, visuais
const VISUAL = 510;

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

/** O visual do site inteiro muda (src/brand/seasons.ts): fundo, o que cai na tela e o enfeite das peças. */
const VISUAIS: { nome: string; fundo: string; enfeite: Enfeite; cai: string[]; forma: "redondo" | "papel" }[] = [
  { nome: "Natal", fundo: "#124a33", enfeite: "gorro", cai: ["#ffffff", "#e3f1ff"], forma: "redondo" },
  { nome: "Carnaval", fundo: "#541467", enfeite: "plumas", cai: [COR.chiclete, COR.gema, COR.menta, COR.ceu], forma: "papel" },
  { nome: "Festa Junina", fundo: "#60301a", enfeite: "palha", cai: [COR.laranja, COR.gema], forma: "redondo" },
  { nome: "Halloween", fundo: "#32204f", enfeite: "bruxa", cai: [COR.laranja, COR.lilas], forma: "papel" },
  { nome: "Praia", fundo: "#0c5467", enfeite: "escuros", cai: [COR.ceu, COR.menta], forma: "redondo" },
];
const TROCA = 40;

function Caindo({ t, visual }: { t: number; visual: (typeof VISUAIS)[number] }) {
  return (
    <AbsoluteFill>
      {Array.from({ length: 60 }, (_, i) => {
        const x = sorte(i) * 1920 + Math.sin((t + i * 30) / 40) * 30;
        const y = ((t * (2 + sorte(i + 99) * 3) + sorte(i + 7) * 1200) % 1200) - 60;
        const r = 7 + sorte(i + 3) * 11;
        const papel = visual.forma === "papel";
        return <div key={i} style={{ position: "absolute", left: x, top: y, width: r * (papel ? 1.7 : 1), height: r, borderRadius: papel ? 3 : "50%", background: visual.cai[i % visual.cai.length], opacity: 0.85, transform: `rotate(${papel ? t * 3 + i * 40 : 0}deg)` }} />;
      })}
    </AbsoluteFill>
  );
}

export function Diferenciais() {
  const f = useCurrentFrame();
  const v = f < VISUAL ? -1 : Math.min(VISUAIS.length - 1, Math.floor((f - VISUAL) / TROCA));
  const visual = v < 0 ? null : VISUAIS[v]!;
  const trocou = VISUAL + v * TROCA;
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
      {/* cada visual abre em círculo por cima do anterior */}
      {VISUAIS.map((x, k) => {
        const em = VISUAL + k * TROCA;
        return f < em ? null : <AbsoluteFill key={x.nome} style={{ background: x.fundo, clipPath: `circle(${lerp(f, [em, em + 16], [0, 125], suave)}% at 50% 75%)` }} />;
      })}
      {visual && <Caindo t={f - VISUAL} visual={visual} />}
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
            ["A cara da festa.", VISUAL + 6],
          ].map(([t, em]) => (
            <Palavras key={t as string} texto={t as string} inicio={em as number} passo={4} fonte={88} cor={visual ? COR.noiteFg : COR.tinta} alinhamento="left" />
          ))}
        </div>
      )}
      {/* nome do visual no alto, à direita: longe dos chapéus */}
      {visual && (
        <div key={visual.nome} style={{ position: "absolute", right: 130, top: 170, background: COR.gema, boxShadow: `0 14px 0 ${COR.gemaD}`, borderRadius: 40, padding: "22px 56px", font: `900 104px/1.1 ${DISPLAY}`, color: COR.tinta, transform: `rotate(3deg) scale(${lerp(mola(f, trocou, { stiffness: 420, damping: 14 }), [0, 1], [0.7, 1])})` }}>{visual.nome}</div>
      )}
      {/* elenco */}
      {TIPOS.map((t, k) => {
        const entra = mola(f, B + k * 4, { stiffness: 220, damping: 17 });
        const temCel = f > B + 20 && f < CADA && iSalto === k && fr > 0.6;
        const h = pulo(f, CADA + k * 5, 40, 26);
        const hv = visual ? pulo(f, trocou + k * 2, 44, 26) : { y: 0, amassar: 1 };
        const coroaEm = C + 96;
        const enfeite = visual ? visual.enfeite : t === "estrela" && f > coroaEm ? "coroa" : null;
        if (f < B) return null;
        return (
          <div key={t} style={{ position: "absolute", left: x0 + k * passo - 110, top: 660 + (1 - entra) * 500 + h.y + hv.y + respira(f, k * 11, 3) }}>
            <Peca tipo={t} tamanho={220} humor={temCel || (f > CADA && f < C) ? "happy" : visual ? "happy" : "neutral"} amassar={h.amassar * hv.amassar} enfeite={enfeite} olhar={[f < CADA ? lerp(celX - (x0 + k * passo), [-400, 400], [-4, 4]) : 0, 0]} />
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
          if (y < 120 || visual) return null;
          return (
            <div key={i} style={{ position: "absolute", left: x, top: y, width: 110, height: 110, borderRadius: 34, background: "#fff", boxShadow: `0 6px 0 ${COR.linha}`, display: "grid", placeItems: "center", fontSize: 66, transform: `scale(${mola(f, nasce, { stiffness: 400, damping: 12 })}) rotate(${(sorte(i + 1) - 0.5) * 30}deg)`, opacity: lerp(y, [140, 380], [0, 1]) }}>
              {REACOES[i % REACOES.length]}
            </div>
          );
        })}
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
      {VISUAIS.map((x, k) => (
        <Som key={x.nome} efeito="pop" em={VISUAL + k * TROCA} volume={0.55} />
      ))}
    </AbsoluteFill>
  );
}
