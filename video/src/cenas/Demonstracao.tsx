import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { JOGOS } from "../jogos";
import { COR, PAR, type Par } from "../marca/cores";
import { DISPLAY, UI } from "../marca/fontes";
import { Peca, type Humor, type Tipo } from "../marca/Peca";
import { Som } from "../Som";
import { COMPASSO, lerp, mola, pulo, respira, sorte, suave } from "../ui/anim";
import { Cartao, Chip, Fundo } from "../ui/componentes";

/**
 * Cena 4 (0:20–0:44): a demonstração. Um jogo por compasso (2 s), cada um com o componente
 * do app animado; depois a câmera se afasta e mostra a grade com os 33 jogos.
 */

type Clip = { nome: string; frase: string; modo: string; cor: keyof typeof PAR; peca: Tipo; humor: Humor; Visual: React.FC<{ f: number }> };

/* ---------- visuais de cada jogo (f = quadro dentro do clipe, 0–120) ---------- */

function Nota({ f }: { f: number }) {
  const vira = lerp(f, [6, 30], [180, 0], suave);
  return (
    <div style={{ display: "flex", gap: 46, alignItems: "center" }}>
      <div style={{ perspective: 1400 }}>
        <Cartao style={{ width: 360, height: 470, display: "grid", placeItems: "center", transform: `rotateY(${vira}deg) rotate(5deg)`, backfaceVisibility: "hidden" }} sombra={COR.gemaD} esp={12}>
          <div style={{ textAlign: "center" }}>
            <div style={{ font: `700 26px ${UI}`, color: COR.tinta2 }}>Sua nota secreta</div>
            <div style={{ font: `900 300px/1 ${DISPLAY}`, color: COR.tinta, fontVariantNumeric: "tabular-nums" }}>7</div>
            <div style={{ font: `600 24px ${UI}`, color: COR.tinta2 }}>Tema: comida de vó</div>
          </div>
        </Cartao>
      </div>
      <div style={{ display: "grid", gap: 18 }}>
        {[
          ["Bia", "5", "bolota"],
          ["Léo", "6", "pino"],
          ["Nina", "7", "estrela"],
        ].map(([n, v, t], k) => {
          const m = mola(f, 34 + k * 12, { stiffness: 300, damping: 17 });
          const acerto = k === 2;
          return (
            <div key={n} style={{ transform: `translateX(${(1 - m) * 160}px)`, opacity: m, display: "flex", alignItems: "center", gap: 16, background: acerto && f > 74 ? COR.ok : "#fff", color: acerto && f > 74 ? "#fff" : COR.tinta, borderRadius: 22, padding: "12px 24px 12px 14px", boxShadow: `0 6px 0 ${acerto && f > 74 ? "#17773f" : COR.linha}`, font: `800 34px ${DISPLAY}` }}>
              <Peca tipo={t as Tipo} tamanho={64} humor={acerto && f > 74 ? "happy" : "neutral"} />
              {n} chutou {v}
              {acerto && f > 74 && <span style={{ font: `900 30px ${DISPLAY}`, marginLeft: 8 }}>+100</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Quiz({ f }: { f: number }) {
  const ops = [
    ["A", "Terra", COR.gema, COR.gemaD],
    ["B", "Júpiter", COR.chiclete, COR.chicleteD],
    ["C", "Marte", COR.ceu, COR.ceuD],
    ["D", "Saturno", COR.menta, COR.mentaD],
  ] as const;
  const escolhe = 62;
  return (
    <div style={{ width: 900 }}>
      <Cartao style={{ padding: "30px 36px" }} sombra={COR.ceuD} esp={10}>
        <div style={{ display: "flex", justifyContent: "space-between", font: `700 24px ${UI}`, color: COR.tinta2 }}>
          <span>Pergunta 4 de 10</span>
          <span style={{ fontVariantNumeric: "tabular-nums" }}>{Math.max(0, Math.ceil(lerp(f, [0, escolhe], [9, 6])))} s</span>
        </div>
        <div style={{ marginTop: 12, font: `900 50px/1.12 ${DISPLAY}`, color: COR.tinta }}>Qual é o maior planeta do Sistema Solar?</div>
        <div style={{ marginTop: 20, height: 14, borderRadius: 99, background: COR.sup2, overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${lerp(f, [0, escolhe], [100, 64])}%`, background: COR.ceu, borderRadius: 99 }} />
        </div>
      </Cartao>
      <div style={{ marginTop: 26, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
        {ops.map(([l, t, c, d], k) => {
          const m = mola(f, 8 + k * 5, { stiffness: 320, damping: 18 });
          const certo = k === 1;
          const apertado = certo ? lerp(f, [escolhe - 3, escolhe, escolhe + 6], [0, 1, 0.4]) : 0;
          const apaga = !certo && f > escolhe + 10 ? 0.35 : 1;
          return (
            <div key={l} style={{ transform: `scale(${m}) translateY(${apertado * 8}px)`, opacity: apaga, height: 110, borderRadius: 26, background: certo && f > escolhe + 10 ? COR.ok : c, boxShadow: `0 ${10 * (1 - apertado)}px 0 ${certo && f > escolhe + 10 ? "#17773f" : d}`, display: "flex", alignItems: "center", gap: 20, padding: "0 28px", font: `900 42px ${DISPLAY}`, color: COR.tinta }}>
              <span style={{ width: 58, height: 58, borderRadius: 16, background: "rgba(255,255,255,.55)", display: "grid", placeItems: "center", fontSize: 32 }}>{l}</span>
              {t}
              {certo && f > escolhe + 10 && <span style={{ marginLeft: "auto", font: `900 36px ${DISPLAY}`, color: "#fff", transform: `scale(${mola(f, escolhe + 10, { stiffness: 400, damping: 12 })})` }}>+870</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Infiltrado({ f }: { f: number }) {
  const palavras = ["PRAIA", "PRAIA", "PISCINA", "PRAIA"];
  return (
    <div style={{ display: "flex", gap: 26, perspective: 1600 }}>
      {palavras.map((p, k) => {
        const vira = lerp(f, [8 + k * 12, 26 + k * 12], [180, 0], suave);
        const intruso = k === 2;
        const destaca = intruso && f > 76;
        return (
          <div key={k} style={{ position: "relative", width: 200, height: 300, transform: `rotateY(${vira}deg) translateY(${destaca ? -30 : 0}px) rotate(${(k - 1.5) * 3}deg) scale(${destaca ? 1.08 : 1})`, transformStyle: "preserve-3d" }}>
            <div style={{ position: "absolute", inset: 0, backfaceVisibility: "hidden", borderRadius: 26, background: destaca ? COR.chiclete : "#fff", boxShadow: `0 10px 0 ${destaca ? COR.chicleteD : COR.lilasD}`, display: "grid", placeItems: "center" }}>
              <div style={{ textAlign: "center" }}>
                <div style={{ font: `600 20px ${UI}`, color: COR.tinta2 }}>{["Bia", "Léo", "Caio", "Duda"][k]}</div>
                <div style={{ font: `900 38px ${DISPLAY}`, color: COR.tinta, marginTop: 8 }}>{p}</div>
              </div>
            </div>
            <div style={{ position: "absolute", inset: 0, backfaceVisibility: "hidden", transform: "rotateY(180deg)", borderRadius: 26, background: COR.noite, boxShadow: `0 10px 0 ${COR.noite3}`, display: "grid", placeItems: "center", font: `900 90px ${DISPLAY}`, color: COR.noiteLinha }}>?</div>
          </div>
        );
      })}
    </div>
  );
}

function Truco({ f }: { f: number }) {
  const grito = mola(f, 46, { stiffness: 420, damping: 13 });
  const cartas = [
    ["4", "♣", COR.tinta, -18, -40],
    ["7", "♥", COR.erro, 4, 10],
    ["A", "♠", COR.tinta, 22, -20],
  ] as const;
  return (
    <div style={{ position: "relative", width: 880, height: 600 }}>
      <div style={{ position: "absolute", inset: "60px 20px 20px", borderRadius: 300, background: COR.feltro, boxShadow: `0 18px 0 ${COR.feltroD}, inset 0 0 0 14px #8a5a2b` }} />
      {cartas.map(([v, n, c, r, dy], k) => {
        const m = mola(f, 4 + k * 9, { stiffness: 260, damping: 18 });
        return (
          <div key={k} style={{ position: "absolute", left: 250 + k * 140, top: 190 + dy, width: 140, height: 200, borderRadius: 18, background: "#fff", boxShadow: `0 6px 0 ${COR.feltroD}`, transform: `translateY(${(1 - m) * 500}px) rotate(${r * m}deg)`, display: "grid", placeItems: "center", font: `900 64px ${DISPLAY}`, color: c }}>
            {v}
            {n}
          </div>
        );
      })}
      <div style={{ position: "absolute", left: 40, top: 70, font: `800 28px ${DISPLAY}`, color: "#fff", background: "rgba(0,0,0,.25)", borderRadius: 18, padding: "8px 18px" }}>Nós 10 × 8 Eles</div>
      {f > 44 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 360, textAlign: "center", transform: `scale(${grito}) rotate(-6deg)` }}>
          <span style={{ font: `900 170px/1 ${DISPLAY}`, color: "#ffd34d", WebkitTextStroke: "8px #7a1424", paintOrder: "stroke fill", textShadow: "0 12px 0 #7a1424" }}>TRUCO!</span>
        </div>
      )}
    </div>
  );
}

function Desenha({ f }: { f: number }) {
  // Um gato torto, traço a traço.
  const tracos = [
    "M150 250 C 120 150, 300 120, 330 230 C 350 330, 170 360, 150 250 Z",
    "M165 175 L 175 105 L 215 160",
    "M270 155 L 310 95 L 318 170",
    "M200 225 q 8 -10 16 0 M262 220 q 8 -10 16 0",
    "M228 262 q 12 12 24 0",
    "M120 262 L 200 258 M118 285 L 198 272 M330 255 L 268 255 M335 280 L 270 268",
    "M330 300 C 420 300, 430 200, 380 180",
  ];
  const palpites = [
    ["batata?", 60, false],
    ["nuvem?", 72, false],
    ["GATO!", 88, true],
  ] as const;
  return (
    <div style={{ display: "flex", gap: 36, alignItems: "center" }}>
      <Cartao style={{ width: 560, height: 460, position: "relative", overflow: "hidden" }} sombra={COR.ceuD} esp={12}>
        <svg viewBox="0 0 460 380" width={560} height={460}>
          {tracos.map((d, k) => {
            const p = lerp(f, [4 + k * 9, 16 + k * 9], [0, 1]);
            return <path key={k} d={d} fill="none" stroke={COR.tinta} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />;
          })}
        </svg>
        <div style={{ position: "absolute", left: 22, top: 18, font: `700 22px ${UI}`, color: COR.tinta2 }}>Meia-Lua está desenhando…</div>
      </Cartao>
      <div style={{ display: "grid", gap: 16 }}>
        {palpites.map(([t, em, ok]) => {
          const m = mola(f, em, { stiffness: 320, damping: 15 });
          return (
            <div key={t} style={{ transform: `scale(${m})`, transformOrigin: "0 50%", background: ok ? COR.ok : "#fff", color: ok ? "#fff" : COR.tinta, borderRadius: 22, padding: "14px 26px", font: `800 36px ${DISPLAY}`, boxShadow: `0 6px 0 ${ok ? "#17773f" : COR.linha}`, textDecoration: ok ? "none" : "line-through", textDecorationThickness: 4 }}>
              {t}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Guitarra({ f }: { f: number }) {
  const trilhas = [
    [COR.gema, COR.gemaD, "D"],
    [COR.chiclete, COR.chicleteD, "F"],
    [COR.ceu, COR.ceuD, "J"],
    [COR.menta, COR.mentaD, "K"],
  ] as const;
  const alvo = 470;
  return (
    <div style={{ position: "relative", width: 640, height: 600, borderRadius: 34, background: COR.noite, boxShadow: `0 12px 0 ${COR.noite3}`, overflow: "hidden", transform: "perspective(1200px) rotateX(14deg)" }}>
      {trilhas.map(([c, d, tecla], k) => {
        const x = 40 + k * 145;
        return (
          <div key={k}>
            <div style={{ position: "absolute", left: x + 55, top: 0, bottom: 0, width: 10, background: "rgba(255,255,255,.07)", borderRadius: 9 }} />
            {Array.from({ length: 6 }, (_, n) => {
              const nasce = n * 22 + k * 7 + (sorte(k * 9 + n) > 0.5 ? 11 : 0);
              const y = (f - nasce) * 9 - 60;
              if (y < -80 || y > alvo + 10) return null;
              return <div key={n} style={{ position: "absolute", left: x + 10, top: y, width: 100, height: 40, borderRadius: 20, background: c, boxShadow: `0 6px 0 ${d}` }} />;
            })}
            <div style={{ position: "absolute", left: x + 5, top: alvo, width: 110, height: 70, borderRadius: 22, border: `5px solid ${c}`, display: "grid", placeItems: "center", font: `900 34px ${DISPLAY}`, color: c }}>{tecla}</div>
          </div>
        );
      })}
      <div style={{ position: "absolute", right: 24, top: 22, font: `900 44px ${DISPLAY}`, color: COR.gema, fontVariantNumeric: "tabular-nums" }}>x{Math.floor(lerp(f, [0, 120], [12, 31]))}</div>
      {f > 50 && <div style={{ position: "absolute", left: 0, right: 0, top: 220, textAlign: "center", font: `900 70px ${DISPLAY}`, color: "#fff", transform: `scale(${mola(f, 50, { stiffness: 420, damping: 12 })}) rotate(-5deg)` }}>Perfeito!</div>}
    </div>
  );
}

function Digitacao({ f }: { f: number }) {
  const frase = "A turma chegou e o jogo começou";
  const n = Math.floor(lerp(f, [6, 100], [0, frase.length]));
  const corredores: [Tipo, number][] = [
    ["capsula", 1],
    ["bolota", 0.82],
    ["pino", 0.7],
    ["estrela", 0.9],
  ];
  return (
    <div style={{ width: 960 }}>
      <Cartao style={{ padding: "26px 32px", font: `800 44px/1.2 ${DISPLAY}` }} sombra={COR.ceuD} esp={10}>
        <span style={{ color: COR.feltro }}>{frase.slice(0, n)}</span>
        <span style={{ display: "inline-block", width: 5, height: 46, background: COR.tinta, verticalAlign: "-6px", opacity: Math.floor(f / 10) % 2 ? 1 : 0.2 }} />
        <span style={{ color: COR.linha }}>{frase.slice(n)}</span>
      </Cartao>
      <div style={{ marginTop: 30, display: "grid", gap: 10 }}>
        {corredores.map(([t, v], k) => {
          const x = lerp(f, [0, 120], [0, 760 * v], (q) => q);
          const h = pulo(f, (k * 9) % 18, 12, 18);
          const h2 = pulo(f, ((k * 9) % 18) + 18, 12, 18);
          return (
            <div key={t} style={{ position: "relative", height: 96, borderRadius: 20, background: "rgba(255,255,255,.92)", borderRight: `10px dashed ${COR.tinta}` }}>
              <div style={{ position: "absolute", left: 10 + x, top: 6 + h.y + h2.y }}>
                <Peca tipo={t} tamanho={84} humor={k === 0 ? "happy" : "neutral"} amassar={h.amassar * h2.amassar} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Bingo({ f }: { f: number }) {
  const casas = ["Flamengo", "Brasil", "Goleiro", "Copa 2002", "Santos", "Argentina", "Atacante", "Libertadores", "Palmeiras", "Portugal", "Zagueiro", "Champions", "Corinthians", "França", "Meia", "Brasileirão"];
  const marca = [0, 5, 10, 15, 2, 7];
  const linha = 66;
  return (
    <div style={{ display: "flex", gap: 34, alignItems: "center" }}>
      <div style={{ display: "grid", justifyItems: "center", gap: 12 }}>
        <div style={{ width: 170, height: 170, borderRadius: "50%", background: COR.mentaT, border: `8px solid #fff`, boxShadow: `0 8px 0 ${COR.mentaD}`, display: "grid", placeItems: "center", font: `900 66px ${DISPLAY}`, color: COR.mentaD }}>RA</div>
        <div style={{ font: `800 30px ${DISPLAY}`, color: COR.tinta }}>R. Andrade</div>
        <div style={{ display: "flex", gap: 6, font: `400 34px ${UI}` }}>❤️❤️🤍</div>
      </div>
      <div style={{ position: "relative" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 150px)", gap: 12, padding: 18, borderRadius: 30, background: "#fff", boxShadow: `0 10px 0 ${COR.mentaD}` }}>
          {casas.map((c, k) => {
            const ordem = marca.indexOf(k);
            const em = ordem >= 0 ? 6 + ordem * 11 : 999;
            const m = mola(f, em, { stiffness: 380, damping: 15 });
            const diag = k % 5 === 0;
            const cheio = ordem >= 0 && f >= em;
            return (
              <div key={c} style={{ height: 104, borderRadius: 18, background: cheio ? (diag && f > linha ? COR.gema : COR.menta) : COR.sup2, display: "grid", placeItems: "center", textAlign: "center", padding: 6, font: `800 ${c.length > 10 ? 19 : 22}px/1.1 ${UI}`, color: COR.tinta, transform: `scale(${cheio ? 0.9 + 0.1 * m : 1})` }}>
                {c}
              </div>
            );
          })}
        </div>
        {f > linha && (
          <div style={{ position: "absolute", left: 0, right: 0, top: 160, textAlign: "center", transform: `scale(${mola(f, linha, { stiffness: 420, damping: 12 })}) rotate(-8deg)` }}>
            <span style={{ font: `900 150px/1 ${DISPLAY}`, color: COR.creme, WebkitTextStroke: `14px ${COR.noite}`, paintOrder: "stroke fill", textShadow: `8px 10px 0 ${COR.noite}` }}>BINGO!</span>
          </div>
        )}
      </div>
    </div>
  );
}

/** Ordem alternando as cores; a narração (src/narracao.json, d1–d8) segue esta ordem. */
const CLIPES: Clip[] = [
  { nome: "Jogo da Nota", frase: "Dê uma nota, esconda uma nota, adivinhe a nota.", modo: "Num celular só ou cada um no seu", cor: "gema", peca: "tijolo", humor: "happy", Visual: Nota },
  { nome: "Quiz Relâmpago", frase: "Acertou rápido, pontuou mais.", modo: "Cada um no seu celular", cor: "ceu", peca: "capsula", humor: "wow", Visual: Quiz },
  { nome: "Infiltrado", frase: "Todo mundo tem a mesma palavra. Quase todo mundo.", modo: "Num celular só ou cada um no seu", cor: "lilas", peca: "pino", humor: "sus", Visual: Infiltrado },
  { nome: "Truco", frase: "TRUCO! Seis! Nove! Doze! Corre ou aceita?", modo: "Cada um no seu celular", cor: "menta", peca: "tijolo", humor: "wow", Visual: Truco },
  { nome: "Desenha Aí", frase: "Desenho ruim, risada garantida.", modo: "Cada um no seu celular", cor: "ceu", peca: "meialua", humor: "happy", Visual: Desenha },
  { nome: "Duelo de guitarra", frase: "X1 de guitarra: quem ganha fica, quem perde leva tomate.", modo: "Cada um no seu celular", cor: "chiclete", peca: "estrela", humor: "wow", Visual: Guitarra },
  { nome: "Corrida de digitação", frase: "Quem digita mais rápido chega primeiro.", modo: "Cada um no seu celular", cor: "ceu", peca: "capsula", humor: "happy", Visual: Digitacao },
  { nome: "Bingo da Bola", frase: "Aparece o craque, você acha a casa dele na cartela.", modo: "Sozinho ou com a turma", cor: "menta", peca: "bolota", humor: "happy", Visual: Bingo },
];

function ClipeJogo({ clip, n }: { clip: Clip; n: number }) {
  const f = useCurrentFrame();
  const par: Par = PAR[clip.cor];
  const entra = mola(f, 0, { stiffness: 200, damping: 20 });
  const giro = lerp(f, [0, 120], [-16, -6]);
  const h = pulo(f, 40, 70, 30);
  return (
    <AbsoluteFill>
      <Fundo cor={par.t} ponto="rgba(20,36,30,.07)" />
      {/* número grande ao fundo, como uma camada de profundidade */}
      <div style={{ position: "absolute", right: -40, bottom: -150, font: `900 620px/1 ${DISPLAY}`, color: par.c, opacity: 0.35, transform: `translateX(${lerp(f, [0, 120], [60, -20])}px)` }}>{n}</div>
      <div style={{ position: "absolute", left: 110, top: 150, width: 640 }}>
        <div style={{ transform: `translateX(${(1 - entra) * -120}px)`, opacity: entra }}>
          <Chip ativo escala={1.1}>
            {clip.modo}
          </Chip>
        </div>
        <div style={{ marginTop: 26, font: `900 ${clip.nome.length > 14 ? 104 : 124}px/0.98 ${DISPLAY}`, color: COR.tinta, letterSpacing: "-0.025em", transform: `translateY(${(1 - mola(f, 3, { stiffness: 260, damping: 16 })) * 120}px)` }}>{clip.nome}</div>
        <div style={{ marginTop: 22, font: `500 34px/1.35 ${UI}`, color: COR.tinta2, opacity: lerp(f, [12, 24], [0, 1]) }}>{clip.frase}</div>
      </div>
      <div style={{ position: "absolute", left: 120, bottom: 70 + -h.y, transform: `translateY(${(1 - entra) * 300}px)` }}>
        <Peca tipo={clip.peca} tamanho={190} humor={clip.humor} amassar={h.amassar} />
      </div>
      <AbsoluteFill style={{ perspective: 2000 }}>
        <div style={{ position: "absolute", left: 800, top: 0, width: 1060, height: 1080, display: "grid", placeItems: "center", transform: `translateX(${(1 - entra) * 900}px) rotateY(${giro}deg) rotateX(4deg) translateY(${respira(f, 0, 6)}px) scale(1.1)` }}>
          <clip.Visual f={f} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

function Grade() {
  const f = useCurrentFrame();
  const cam = lerp(f, [0, 150], [0, 1], suave);
  const escala = lerp(cam, [0, 1], [2.7, 0.94]);
  const conta = Math.round(lerp(f, [20, 120], [0, JOGOS.length], suave));
  const escurece = lerp(f, [120, 150], [0, 1]);
  return (
    <AbsoluteFill style={{ background: COR.noite }}>
      <AbsoluteFill style={{ perspective: 1800 }}>
        <div style={{ position: "absolute", left: 64, top: 120, width: 1792, display: "grid", justifyContent: "center", gridTemplateColumns: "repeat(9, 1fr)", gap: 16, transform: `scale(${escala}) rotateX(${lerp(cam, [0, 1], [0, 14])}deg)`, transformOrigin: `${lerp(cam, [0, 1], [120, 896])}px ${lerp(cam, [0, 1], [120, 420])}px` }}>
          {JOGOS.map((j, k) => {
            const m = mola(f, 2 + k * 2.2, { stiffness: 260, damping: 18 });
            const par = PAR[j.cor];
            return (
              <div key={j.nome} style={{ height: 196, borderRadius: 26, background: par.t, boxShadow: `0 8px 0 ${par.d}`, display: "grid", justifyItems: "center", alignContent: "center", gap: 8, padding: 10, transform: `rotateY(${(1 - m) * 90}deg) scale(${0.8 + 0.2 * m})`, opacity: m }}>
                <Peca tipo={j.peca} tamanho={92} humor={k % 3 === 0 ? "happy" : "neutral"} atrasoPiscar={k * 23} />
                <div style={{ font: `800 ${j.nome.length > 14 ? 18 : 22}px/1.1 ${DISPLAY}`, color: COR.tinta, textAlign: "center" }}>{j.nome}</div>
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
      <AbsoluteFill style={{ background: `rgba(6,42,32,${0.72 * escurece})` }} />
      <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", opacity: lerp(f, [100, 130], [0, 1]) }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 30, transform: `scale(${lerp(mola(f, 110, { stiffness: 200, damping: 14 }), [0, 1], [0.6, 1])})` }}>
          <span style={{ font: `900 360px/1 ${DISPLAY}`, color: COR.gema, fontVariantNumeric: "tabular-nums", textShadow: `0 16px 0 ${COR.gemaD}` }}>{conta}</span>
          <span style={{ font: `900 150px/1 ${DISPLAY}`, color: COR.creme }}>jogos.</span>
        </div>
        <div style={{ marginTop: 26, font: `600 42px ${UI}`, color: COR.noiteFg, opacity: lerp(f, [200, 230], [0, 1]) }}>Pra roda de amigos, família, firma e churrasco de domingo.</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

export function Demonstracao() {
  return (
    <AbsoluteFill>
      {CLIPES.map((c, i) => (
        <Sequence key={c.nome} from={i * COMPASSO} durationInFrames={COMPASSO} name={c.nome}>
          <ClipeJogo clip={c} n={i + 1} />
          <Som efeito="whoosh" em={0} volume={0.35} />
        </Sequence>
      ))}
      <Sequence from={CLIPES.length * COMPASSO} name="Todos os jogos">
        <Grade />
        <Som efeito="whoosh" em={0} volume={0.6} />
        <Som efeito="carimbo" em={110} volume={0.7} />
      </Sequence>
      {/* efeitos dentro dos clipes */}
      <Sequence from={0} layout="none">
        <Som efeito="plim" em={74} volume={0.5} />
        <Som efeito="toque" em={COMPASSO + 62} volume={0.7} />
        <Som efeito="plim" em={COMPASSO + 72} volume={0.5} />
        <Som efeito="pop" em={2 * COMPASSO + 76} volume={0.6} />
        <Som efeito="carimbo" em={3 * COMPASSO + 46} volume={0.8} />
        <Som efeito="plim" em={4 * COMPASSO + 88} volume={0.5} />
        <Som efeito="pop" em={5 * COMPASSO + 50} volume={0.6} />
        {Array.from({ length: 14 }, (_, i) => (
          <Som key={i} efeito="tecla" em={6 * COMPASSO + 6 + i * 7} volume={0.5} />
        ))}
        <Som efeito="carimbo" em={7 * COMPASSO + 66} volume={0.8} />
      </Sequence>
    </AbsoluteFill>
  );
}
