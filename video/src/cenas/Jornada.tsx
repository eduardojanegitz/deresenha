import { AbsoluteFill, useCurrentFrame } from "remotion";
import { COR, PAR } from "../marca/cores";
import { DISPLAY, UI } from "../marca/fontes";
import { Peca, TIPOS, type Tipo } from "../marca/Peca";
import { Som } from "../Som";
import { lerp, mola, pulo, respira, sai, suave } from "../ui/anim";
import { Botao, Cartao, Celular, Fundo } from "../ui/componentes";

/**
 * Cena 5 (0:44–0:56): a jornada no Modo Sala. Alguém cria a sala (código R7KM), a turma entra
 * pelo código e escolhe a peça, contagem 3-2-1 em todos os celulares e, no fim, o placar da noite.
 */
const CODIGO = "R7KM";
const LADRILHOS = [PAR.gema, PAR.chiclete, PAR.ceu, PAR.menta];
const TURMA: { nome: string; tipo: Tipo }[] = [
  { nome: "Bia", tipo: "bolota" },
  { nome: "Léo", tipo: "pino" },
  { nome: "Nina", tipo: "estrela" },
];
const CRIA = 70;
const ENTRAM = 200;
const CONTA = 430;
const PLACAR = 560;

function Passo({ n, texto, em, ate }: { n: number; texto: string; em: number; ate: number }) {
  const f = useCurrentFrame();
  const m = mola(f, em, { stiffness: 240, damping: 18 });
  const s = sai(f, ate, 12);
  if (f < em || f > ate + 12) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 70, display: "flex", justifyContent: "center", opacity: s }}>
      <div style={{ display: "flex", alignItems: "center", gap: 22, transform: `translateY(${(1 - m) * -80}px)` }}>
        <span style={{ width: 84, height: 84, borderRadius: 26, background: COR.tinta, color: COR.gema, display: "grid", placeItems: "center", font: `900 52px ${DISPLAY}` }}>{n}</span>
        <span style={{ font: `900 78px/1 ${DISPLAY}`, color: COR.tinta, letterSpacing: "-0.02em" }}>{texto}</span>
      </div>
    </div>
  );
}

function Contagem({ f, tamanho }: { f: number; tamanho: number }) {
  if (f < CONTA) return null;
  const k = Math.floor((f - CONTA) / 20);
  const txt = k < 3 ? String(3 - k) : "Valendo!";
  const m = mola(f, CONTA + Math.min(k, 3) * 20, { stiffness: 420, damping: 14 });
  return (
    <div style={{ position: "absolute", inset: 0, background: COR.noite, display: "grid", placeItems: "center", zIndex: 5 }}>
      <span style={{ font: `900 ${k < 3 ? tamanho : tamanho * 0.34}px/1 ${DISPLAY}`, color: k < 3 ? COR.creme : COR.gema, transform: `scale(${m})` }}>{txt}</span>
    </div>
  );
}

function TelaAnfitriao({ f }: { f: number }) {
  const aperto = lerp(f, [CRIA - 4, CRIA, CRIA + 8], [0, 1, 0]);
  const criada = f > CRIA + 14;
  return (
    <div style={{ position: "absolute", inset: 0, padding: "90px 26px 30px", display: "flex", flexDirection: "column" }}>
      {!criada ? (
        <>
          <div style={{ font: `900 46px/1.05 ${DISPLAY}`, color: COR.tinta }}>Cada um no seu celular</div>
          <div style={{ marginTop: 14, font: `500 22px/1.4 ${UI}`, color: COR.tinta2 }}>Uma pessoa cria a sala e a turma entra pelo código.</div>
          <div style={{ flex: 1, display: "grid", placeItems: "center" }}>
            <Peca tipo="meialua" tamanho={180} humor="wow" />
          </div>
          <Botao par={{ c: COR.feltro, d: COR.feltroD, texto: "#fff" }} altura={80} fonte={30} apertado={aperto}>
            Criar sala
          </Botao>
        </>
      ) : (
        <>
          <div style={{ font: `700 22px ${UI}`, color: COR.tinta2, textAlign: "center" }}>Código da sala</div>
          <div style={{ marginTop: 12, display: "flex", justifyContent: "center", gap: 10, perspective: 600 }}>
            {CODIGO.split("").map((c, k) => (
              <div key={k} style={{ width: 80, height: 100, borderRadius: 20, background: LADRILHOS[k]!.c, boxShadow: `0 6px 0 ${LADRILHOS[k]!.d}`, display: "grid", placeItems: "center", font: `900 62px ${DISPLAY}`, color: COR.tinta, transform: `rotateX(${lerp(f, [CRIA + 18 + k * 8, CRIA + 34 + k * 8], [90, 0], suave)}deg)` }}>
                {c}
              </div>
            ))}
          </div>
          <div style={{ marginTop: 26, font: `800 26px ${DISPLAY}`, color: COR.tinta }}>Na sala</div>
          <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
            {[{ nome: "Rafa (você)", tipo: "meialua" as Tipo }, ...TURMA].map((p, k) => {
              const em = k === 0 ? CRIA + 20 : ENTRAM + 110 + (k - 1) * 22;
              const m = mola(f, em, { stiffness: 300, damping: 17 });
              if (f < em) return null;
              return (
                <div key={p.nome} style={{ display: "flex", alignItems: "center", gap: 12, background: "#fff", borderRadius: 18, padding: "6px 14px 6px 8px", boxShadow: `0 4px 0 ${COR.linha}`, transform: `translateX(${(1 - m) * 200}px)`, opacity: m }}>
                  <Peca tipo={p.tipo} tamanho={52} humor="happy" />
                  <span style={{ font: `800 24px ${DISPLAY}`, color: COR.tinta }}>{p.nome}</span>
                  <span style={{ marginLeft: "auto", font: `700 18px ${UI}`, color: COR.ok }}>pronto ✓</span>
                </div>
              );
            })}
          </div>
          <div style={{ flex: 1 }} />
          <Botao par={{ c: COR.gema, d: COR.gemaD }} altura={72} fonte={28} apertado={lerp(f, [CONTA - 6, CONTA - 2, CONTA + 4], [0, 1, 0])}>
            Começar
          </Botao>
        </>
      )}
      <Contagem f={f} tamanho={240} />
    </div>
  );
}

function TelaConvidado({ f, k }: { f: number; k: number }) {
  const p = TURMA[k]!;
  const base = ENTRAM + 20 + k * 22;
  const digitado = CODIGO.slice(0, Math.floor(lerp(f, [base, base + 36], [0, 4])));
  const escolhe = base + 60;
  const sel = TIPOS.indexOf(p.tipo);
  return (
    <div style={{ position: "absolute", inset: 0, padding: "70px 18px 22px", display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ font: `900 30px/1.05 ${DISPLAY}`, color: COR.tinta }}>Entrar numa sala</div>
      <div style={{ height: 62, borderRadius: 16, border: `3px solid ${f < escolhe ? COR.tinta : COR.linha}`, background: "#fff", display: "flex", alignItems: "center", padding: "0 14px", font: `900 36px ${DISPLAY}`, letterSpacing: "0.18em", color: COR.tinta, boxShadow: f < escolhe ? `0 0 0 4px ${COR.gema}` : "none" }}>
        {digitado}
        {f < escolhe && <span style={{ width: 3, height: 34, background: COR.tinta, opacity: Math.floor(f / 10) % 2 ? 1 : 0 }} />}
      </div>
      <div style={{ font: `700 18px ${UI}`, color: COR.tinta2, marginTop: 4 }}>Sua peça</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
        {TIPOS.map((t, i) => {
          const ativo = f > escolhe && i === sel;
          return (
            <div key={t} style={{ height: 78, borderRadius: 16, background: ativo ? COR.tinta : "#fff", display: "grid", placeItems: "center", boxShadow: `0 4px 0 ${ativo ? "#000" : COR.linha}`, transform: `scale(${ativo ? 1 + 0.08 * mola(f, escolhe, { stiffness: 400, damping: 10 }) : 1})` }}>
              <Peca tipo={t} tamanho={54} humor={ativo ? "happy" : "neutral"} />
            </div>
          );
        })}
      </div>
      <div style={{ font: `900 44px ${DISPLAY}`, color: COR.tinta, textAlign: "center", marginTop: 6, opacity: lerp(f, [escolhe + 6, escolhe + 14], [0, 1]) }}>{p.nome}</div>
      <div style={{ flex: 1 }} />
      <Botao par={{ c: COR.feltro, d: COR.feltroD, texto: "#fff" }} altura={60} fonte={24} style={{ padding: 0 }}>
        Entrar
      </Botao>
      <Contagem f={f} tamanho={180} />
    </div>
  );
}

function Placar({ f }: { f: number }) {
  const linhas = [
    { nome: "Nina", tipo: "estrela" as Tipo, pts: 7 },
    { nome: "Bia", tipo: "bolota" as Tipo, pts: 5 },
    { nome: "Rafa", tipo: "meialua" as Tipo, pts: 3 },
    { nome: "Léo", tipo: "pino" as Tipo, pts: 1 },
  ];
  const coroa = PLACAR + 60;
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <Cartao style={{ width: 900, padding: "40px 48px", transform: `translateY(${(1 - mola(f, PLACAR - 18, { stiffness: 200, damping: 18 })) * 900}px) rotate(-1.5deg)` }} sombra={COR.linha} esp={12}>
        <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
          <div style={{ font: `900 60px ${DISPLAY}`, color: COR.tinta }}>Placar da noite</div>
          <div style={{ font: `600 22px ${UI}`, color: COR.tinta2 }}>3 partidas</div>
        </div>
        <div style={{ marginTop: 20, display: "grid", gap: 14 }}>
          {linhas.map((l, k) => {
            const m = mola(f, PLACAR + 12 + k * 8, { stiffness: 300, damping: 18 });
            const lider = k === 0;
            const h = lider ? pulo(f, coroa + 8, 40, 26) : { y: 0, amassar: 1 };
            return (
              <div key={l.nome} style={{ display: "flex", alignItems: "center", gap: 20, padding: "10px 22px", borderRadius: 22, background: lider ? COR.gemaT : COR.giz, transform: `translateX(${(1 - m) * 300}px)`, opacity: m }}>
                <span style={{ width: 40, font: `900 34px ${DISPLAY}`, color: COR.tinta2 }}>{k + 1}º</span>
                <div style={{ transform: `translateY(${h.y}px)`, position: "relative" }}>
                  <Peca tipo={l.tipo} tamanho={84} humor={lider ? "happy" : "neutral"} enfeite={lider && f > coroa ? "coroa" : null} amassar={h.amassar} />
                  {lider && f > coroa - 30 && f <= coroa && (
                    <div style={{ position: "absolute", left: 0, top: lerp(f, [coroa - 30, coroa], [-300, 0], (t) => t * t) }}>
                      <svg viewBox="0 0 64 64" width={84} height={84} style={{ overflow: "visible" }}>
                        <path d="M21 7V-4L26.5 1.5L32 -7L37.5 1.5L43 -4V7Z" fill={COR.gema} stroke={COR.tinta} strokeWidth={1.8} strokeLinejoin="round" />
                      </svg>
                    </div>
                  )}
                </div>
                <span style={{ font: `800 38px ${DISPLAY}`, color: COR.tinta }}>{l.nome}</span>
                <span style={{ marginLeft: "auto", font: `900 42px ${DISPLAY}`, color: COR.tinta, fontVariantNumeric: "tabular-nums" }}>{l.pts}</span>
              </div>
            );
          })}
        </div>
      </Cartao>
    </AbsoluteFill>
  );
}

export function Jornada() {
  const f = useCurrentFrame();
  const anfitriao = mola(f, 0, { stiffness: 160, damping: 19 });
  const somem = lerp(f, [PLACAR - 20, PLACAR], [0, 1], suave);
  // O celular de quem cria vai do centro para a esquerda quando a turma chega.
  const xAnf = lerp(f, [ENTRAM - 10, ENTRAM + 30], [720, 150], suave);
  const dedo = lerp(f, [CRIA - 28, CRIA - 2], [0, 1], suave);
  return (
    <AbsoluteFill>
      <Fundo />
      <Passo n={1} texto="Alguém cria a sala." em={20} ate={ENTRAM - 10} />
      <Passo n={2} texto="A turma entra pelo código." em={ENTRAM + 4} ate={CONTA - 6} />
      <Passo n={3} texto="Valendo!" em={CONTA} ate={PLACAR - 14} />
      <div style={{ position: "absolute", left: xAnf, top: 215 + (1 - anfitriao) * 900 + somem * 1100, transform: `rotate(${-2 + respira(f, 0, 0.6)}deg)` }}>
        <Celular largura={400}>
          <TelaAnfitriao f={f} />
        </Celular>
      </div>
      {/* dedo que toca em Criar sala */}
      {f < CRIA + 16 && (
        <div style={{ position: "absolute", left: lerp(dedo, [0, 1], [1300, 920]), top: lerp(dedo, [0, 1], [1100, 925]), width: 84, height: 84, marginLeft: -42, marginTop: -42, borderRadius: "50%", background: "rgba(255,255,255,.55)", border: `6px solid ${COR.tinta}`, opacity: dedo }} />
      )}
      {TURMA.map((_, k) => {
        const m = mola(f, ENTRAM + k * 10, { stiffness: 180, damping: 18 });
        if (f < ENTRAM) return null;
        return (
          <div key={k} style={{ position: "absolute", left: 640 + k * 380, top: 270 + (1 - m) * 1000 + somem * 1100 + k * 18, transform: `rotate(${(k - 1) * 3 + respira(f, k * 20, 0.6)}deg)` }}>
            <Celular largura={320}>
              <TelaConvidado f={f} k={k} />
            </Celular>
          </div>
        );
      })}
      {f >= PLACAR - 20 && <Placar f={f} />}
      <Som efeito="whoosh" em={4} volume={0.5} />
      <Som efeito="toque" em={CRIA} volume={0.8} />
      {CODIGO.split("").map((_, k) => (
        <Som key={k} efeito="pop" em={CRIA + 18 + k * 8} volume={0.45} />
      ))}
      <Som efeito="whoosh" em={ENTRAM} volume={0.5} />
      {TURMA.map((_, k) => (
        <Som key={k} efeito="pop" em={ENTRAM + 80 + k * 22} volume={0.45} />
      ))}
      {[0, 20, 40].map((q) => (
        <Som key={q} efeito="tique" em={CONTA + q} volume={0.7} />
      ))}
      <Som efeito="carimbo" em={CONTA + 60} volume={0.8} />
      <Som efeito="whoosh" em={PLACAR - 8} volume={0.5} />
      <Som efeito="plim" em={PLACAR + 60} volume={0.6} />
    </AbsoluteFill>
  );
}
