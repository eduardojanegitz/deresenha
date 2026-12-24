"use client";

import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { TIMINHO } from "@/content/timinho";
import { TIMINHO_EXEMPLO } from "@/content/timinho-exemplo";
import { completo, fotografar, novaCampanha, reduceCampanha, VAGA_NOME, VAGAS, verCampanha, verCarta, type AcaoCampanha, type Campanha, type CartaVista, type Modo, type Vaga } from "@/engine/timinho";
import { RARIDADES, type Raridade } from "@/engine/timinho-baralho";
import { useSound } from "@/ui/sound";
import { Campinho, type Reacao } from "./Campinho";
import { Figurinha } from "./Figurinha";
import { Pacotinho } from "./Pacotinho";
import { SOM_RARIDADE, SONS } from "./sons";

/**
 * Mesa de teste do Timinho: monta um time com o baralho de exemplo e mostra o álbum inteiro.
 * Roda toda no aparelho. No jogo de verdade, a campanha fica no servidor e só chega `verCampanha`.
 */
const FOTO = fotografar(TIMINHO_EXEMPLO);
const ALBUM = FOTO.cartas.map((c) => verCarta(FOTO, c, true));
const VAZIO = VAGAS.map((vaga) => ({ vaga, carta: null }));

/** Quanto a carta treme antes de virar: a pista da raridade. */
const TREMOR: Record<Raridade | "surpresa", { ms: number; forca: number }> = { bagre: { ms: 180, forca: 1 }, titular: { ms: 320, forca: 2 }, craque: { ms: 620, forca: 4 }, lenda: { ms: 1150, forca: 7 }, surpresa: { ms: 320, forca: 2 } };
const FORCA: Record<Raridade, number> = { bagre: 0, titular: 1, craque: 2, lenda: 3 };

type Etapa = "dado" | "rolando" | "pacote" | "virando" | "escolha" | "voando";
interface Voo {
  carta: CartaVista;
  vaga: Vaga;
  de: DOMRect;
  para: DOMRect;
}

export function Mesa() {
  const [aba, setAba] = useState<"montar" | "album">("montar");
  const [zoom, setZoom] = useState<CartaVista | null>(null);
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-8 min-[1600px]:max-w-[1640px]">
      <div className="flex items-center justify-between gap-3 pt-5 pb-2">
        <div className="min-w-0">
          <h1 className="fig-nome !text-[clamp(34px,10vw,64px)] !leading-none">{TIMINHO.name}</h1>
          <p className="muted mt-1 text-[clamp(13px,3.6vw,17px)] leading-tight font-semibold text-balance">{TIMINHO.tagline}</p>
        </div>
        <Escolha label="O que ver" value={aba} onChange={setAba} options={{ montar: "Montar", album: "Álbum" }} />
      </div>
      {aba === "montar" ? <Montagem /> : <Album abrir={setZoom} />}
      {aba === "album" && <Ampliada carta={zoom} onFechar={() => setZoom(null)} />}
    </div>
  );
}

/** Duas opções lado a lado, sem título em cima (o `ChipGroup` ocuparia uma linha a mais). */
function Escolha<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: Record<T, string> }) {
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      {(Object.keys(options) as T[]).map((k) => (
        <button key={k} className="chip" aria-pressed={value === k} onClick={() => onChange(k)}>
          {options[k]}
        </button>
      ))}
    </div>
  );
}

/* ---------- álbum ---------- */

function Album({ abrir }: { abrir: (c: CartaVista) => void }) {
  return (
    <div className="grid gap-7 pt-2">
      {RARIDADES.map((r) => (
        <section key={r}>
          <h2 className="mb-3 capitalize">{r}</h2>
          <div className="grid grid-cols-2 gap-x-3.5 gap-y-5 sm:grid-cols-3 lg:grid-cols-5 min-[1600px]:grid-cols-6">
            {ALBUM.filter((c) => c.raridade === r).map((c) => (
              <motion.button key={c.id} className="rounded-2xl text-left" whileTap={{ scale: 0.95 }} transition={{ type: "spring", stiffness: 500, damping: 20 }} onClick={() => abrir(c)} aria-label={`Ver ${c.nome} ${c.apelido}, ${r}`}>
                <Figurinha carta={c} mini inclina />
              </motion.button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** A figurinha grande na mão. Arrastar o dedo por cima inclina a carta. */
function Ampliada({ carta, onFechar, onEscalar }: { carta: CartaVista | null; onFechar: () => void; onEscalar?: () => void }) {
  const reduce = !!useReducedMotion();
  const caixa = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!carta) return;
    const antes = document.activeElement as HTMLElement | null;
    caixa.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener("keydown", tecla);
      antes?.focus?.({ preventScroll: true });
    };
  }, [carta, onFechar]);
  return (
    <AnimatePresence>
      {carta && (
        <motion.div ref={caixa} role="dialog" aria-modal="true" aria-label={`${carta.nome} ${carta.apelido}`} data-tone="noite" className="fixed inset-0 z-[56] grid place-content-center justify-items-center gap-6 px-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
          <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--color-noite-3)_88%,transparent)]" onClick={onFechar} />
          {carta.raridade === "lenda" && <div className="lenda-luz pointer-events-none absolute top-1/2 left-1/2 -mt-[380px] -ml-[340px] size-[680px]" />}
          <motion.div className="relative w-[min(78vw,440px,44dvh)] touch-none" initial={reduce ? false : { scale: 0.55, rotate: -7, y: 60 }} animate={{ scale: 1, rotate: 0, y: 0 }} transition={{ type: "spring", stiffness: 340, damping: 19 }}>
            <Figurinha carta={carta} inclina />
          </motion.div>
          <div className="relative flex w-[min(78vw,340px)] gap-3">
            {onEscalar && (
              <button className="btn btn-gema" onClick={onEscalar}>
                Escalar
              </button>
            )}
            <button className="btn btn-ghost" onClick={onFechar}>
              {onEscalar ? "Voltar" : "Fechar"}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------- montagem ---------- */

function Montagem() {
  const reduce = !!useReducedMotion();
  const { play } = useSound();
  const [modo, setModo] = useState<Modo>("raca");
  const [campanha, setCampanha] = useState<Campanha | null>(null);
  const [etapa, setEtapa] = useState<Etapa>("dado");
  const [viradas, setViradas] = useState<string[]>([]);
  const [tremendo, setTremendo] = useState<string | null>(null);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [vendo, setVendo] = useState<CartaVista | null>(null);
  const [voo, setVoo] = useState<Voo | null>(null);
  const [reacao, setReacao] = useState<Reacao>(null);
  const vagas = useRef(new Map<Vaga, HTMLElement>());
  const cartas = useRef(new Map<string, HTMLElement>());
  const relogios = useRef<number[]>([]);
  const depois = useCallback((ms: number, f: () => void) => void relogios.current.push(window.setTimeout(f, ms)), []);
  useEffect(() => () => relogios.current.forEach((t) => window.clearTimeout(t)), []);

  const fim = !!campanha && completo(campanha);
  const v = useMemo(() => campanha && verCampanha(campanha, fim), [campanha, fim]);
  const sorteio = v?.sorteio ?? null;
  const opcoes = sorteio?.opcoes ?? [];

  const faz = (c: Campanha, a: AcaoCampanha) => {
    setCampanha(reduceCampanha(c, a));
    setViradas([]);
    setEscolhida(null);
  };

  const rola = (a: "dado" | "trocar") => {
    if (etapa !== "dado" && etapa !== "escolha") return;
    const c = campanha && !completo(campanha) ? campanha : novaCampanha(FOTO, Math.floor(Math.random() * 2 ** 32), modo);
    play(SONS.dado);
    setEtapa("rolando");
    setEscolhida(null);
    if (c !== campanha) setCampanha(c);
    depois(reduce ? 0 : 620, () => {
      faz(c, { type: a });
      setEtapa("pacote");
    });
  };

  /** Vira uma por vez, da mais comum para a mais rara: o melhor fica para o fim. */
  const abriu = () => {
    setEtapa("virando");
    const ordem = [...opcoes].sort((a, b) => (a.raridade && b.raridade ? FORCA[a.raridade] - FORCA[b.raridade] : 0));
    let t = reduce ? 0 : 520;
    for (const c of ordem) {
      const { ms } = TREMOR[c.raridade ?? "surpresa"];
      if (!reduce) {
        depois(t, () => {
          setTremendo(c.id);
          play(SONS.treme);
        });
        t += ms;
      }
      depois(t, () => {
        setTremendo(null);
        setViradas((l) => [...l, c.id]);
        play(c.raridade ? SOM_RARIDADE[c.raridade] : "reveal");
        if (c.raridade === "lenda") navigator.vibrate?.([30, 40, 60]);
      });
      t += reduce ? 0 : 330;
    }
    depois(t + (reduce ? 0 : 160), () => setEtapa("escolha"));
  };

  const escala = (carta: CartaVista, vaga: Vaga) => {
    if (etapa !== "escolha" || !campanha || campanha.time[vaga]) return;
    const de = cartas.current.get(carta.id)?.getBoundingClientRect();
    const para = vagas.current.get(vaga)?.getBoundingClientRect();
    setVendo(null);
    if (reduce || !de || !para) return pousa(campanha, carta, vaga);
    setVoo({ carta, vaga, de, para });
    setEtapa("voando");
    play("tap");
  };

  const pousa = (c: Campanha, carta: CartaVista, vaga: Vaga) => {
    faz(c, { type: "escalar", carta: carta.id, vaga });
    setVoo(null);
    setEtapa("dado");
    play(SONS.cai);
    navigator.vibrate?.(12);
    if (!reduce) depois(140, () => play(SONS.pula));
    // Gostaram? Raridade boa anima; Bagre põe a mão na cabeça. No olho, ninguém entrega nada.
    const gostou: Reacao = carta.raridade === "bagre" ? "poxa" : "festa";
    depois(reduce ? 0 : 760, () => {
      setReacao(gostou);
      if (gostou === "poxa") play(SONS.poxa);
      else if (VAGAS.filter((x) => c.time[x]).length === 4) play("win");
    });
    depois(2300, () => setReacao(null));
  };

  const naVaga = (vaga: Vaga) => {
    const carta = opcoes.find((o) => o.id === escolhida);
    if (carta) escala(carta, vaga);
  };
  const soltou = (carta: CartaVista, x: number, y: number) => {
    const perto = VAGAS.filter((k) => !campanha?.time[k])
      .map((k) => {
        const r = vagas.current.get(k)!.getBoundingClientRect();
        return { k, d: Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height * 0.7)), max: r.width * 1.1 };
      })
      .sort((a, b) => a.d - b.d)[0];
    if (perto && perto.d < perto.max) escala(carta, perto.k);
    else setEscolhida(null);
  };

  const palco = etapa === "pacote" || etapa === "virando";
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-10">
      <AnimatePresence>{palco && <motion.div className="fixed inset-0 z-30 bg-[color-mix(in_srgb,var(--color-noite-3)_80%,transparent)]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} />}</AnimatePresence>
      <AnimatePresence>
        {etapa === "pacote" && sorteio && (
          <motion.div key="pacote" className="pointer-events-none fixed inset-0 z-40 grid place-content-center justify-items-center gap-7 text-white" exit={{ opacity: 1, transition: { duration: 0.32 } }}>
            <motion.p className="font-display text-center text-[clamp(20px,5.6vw,30px)] leading-tight font-extrabold" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.25 } }} exit={{ opacity: 0, transition: { duration: 0.1 } }}>
              Passe o dedo para rasgar
            </motion.p>
            <div className="pointer-events-auto w-[min(68vw,320px,42dvh)]">
              <Pacotinho epoca={sorteio.epoca} onAbrir={abriu} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="mx-auto w-full max-w-[min(100%,calc((100dvh-440px)*1.15))] min-w-[290px] sm:max-w-[520px] lg:max-w-[min(100%,calc((100dvh-190px)*1.07))]">
        <Campinho time={v?.time ?? VAZIO} alvo={etapa === "escolha" && !!escolhida} reacao={reacao} onVaga={naVaga} refVaga={(k, el) => void (el ? vagas.current.set(k, el) : vagas.current.delete(k))} />
      </div>

      <div className="relative grid min-h-[258px] content-start gap-3 lg:min-h-[440px] lg:content-center">
        {/* Fala da vez: sempre no mesmo lugar, para nada pular. */}
        <p className={`relative grid min-h-[44px] place-content-center text-center text-[17px] leading-tight font-semibold min-[1600px]:text-[24px] ${palco ? "z-40 text-white" : ""}`} aria-live="polite">
          {etapa === "virando" && sorteio?.aviso && <span>{sorteio.aviso}</span>}
          {etapa === "escolha" && (escolhida ? "Agora toque na vaga" : (sorteio?.aviso ?? "Arraste para uma vaga ou toque para ver"))}
          {(etapa === "dado" || etapa === "rolando") && (fim ? "Time fechado. Que Deus abençoe." : campanha ? `Faltam ${VAGAS.length - Object.keys(campanha.time).length} vagas` : "Sorteie uma época e abra o pacotinho")}
        </p>

        {(etapa === "dado" || etapa === "rolando") && (
          <div className="mx-auto grid w-full max-w-[420px] justify-items-center gap-3">
            <Dado rolando={etapa === "rolando"} />
            <button className="btn" disabled={etapa === "rolando"} onClick={() => rola("dado")}>
              {fim ? "Montar outro time" : "Jogar o dado"}
            </button>
            {(!campanha || fim) && <Escolha label="Modo" value={modo} onChange={setModo} options={{ raca: "Na raça", olho: "No olho" }} />}
          </div>
        )}

        {(palco || etapa === "escolha" || etapa === "voando") && (
          <div className={`relative mx-auto grid w-full max-w-[600px] grid-cols-3 gap-2.5 min-[1600px]:max-w-[760px] min-[1600px]:gap-5 ${palco || etapa === "escolha" ? "z-40" : ""}`}>
            {/* Sem pacote rasgado, as cartas ainda não existem, mas o lugar delas já está guardado. */}
            {etapa === "pacote" && <div className="col-span-3 aspect-[15/7.4]" />}
            {etapa !== "pacote" &&
              opcoes.map((c, i) => (
                <CartaNaMao
                  key={`${campanha!.troca}-${c.id}`}
                  carta={c}
                  lugar={i - 1}
                  virada={viradas.includes(c.id)}
                  treme={tremendo === c.id}
                  ligada={etapa === "escolha"}
                  escolhida={escolhida === c.id}
                  apagada={etapa === "voando" || (!!escolhida && escolhida !== c.id)}
                  some={voo?.carta.id === c.id}
                  refCarta={(el) => void (el ? cartas.current.set(c.id, el) : cartas.current.delete(c.id))}
                  onToque={() => (escolhida ? setEscolhida(escolhida === c.id ? null : c.id) : setVendo(c))}
                  onPega={() => setEscolhida(c.id)}
                  onSolta={(x, y) => soltou(c, x, y)}
                />
              ))}
          </div>
        )}
        {etapa === "escolha" && (
          <button className="btn btn-ghost btn-small justify-self-center" disabled={!v?.trocas} onClick={() => rola("trocar")}>
            {v?.trocas ? `Trocar sorteio (${v.trocas === 1 ? "resta 1" : `restam ${v.trocas}`})` : "Sem trocas"}
          </button>
        )}
      </div>

      {voo && <Voando voo={voo} onFim={() => campanha && pousa(campanha, voo.carta, voo.vaga)} />}
      <Ampliada
        carta={vendo}
        onFechar={() => setVendo(null)}
        onEscalar={() => {
          setEscolhida(vendo!.id);
          setVendo(null);
        }}
      />
    </div>
  );
}

function CartaNaMao({ carta, lugar, virada, treme, ligada, escolhida, apagada, some, refCarta, onToque, onPega, onSolta }: { carta: CartaVista; lugar: number; virada: boolean; treme: boolean; ligada: boolean; escolhida: boolean; apagada: boolean; some: boolean; refCarta: (el: HTMLElement | null) => void; onToque: () => void; onPega: () => void; onSolta: (x: number, y: number) => void }) {
  const reduce = !!useReducedMotion();
  const arrastou = useRef(false);
  const f = TREMOR[carta.raridade ?? "surpresa"].forca;
  return (
    <motion.div
      ref={refCarta}
      className="relative"
      style={{ zIndex: treme || escolhida ? 5 : 1, opacity: some ? 0 : undefined }}
      initial={reduce ? { opacity: 0 } : { x: `${-lugar * 108}%`, y: -170, scale: 0.8, rotate: 0 }}
      animate={{ x: 0, y: escolhida ? -10 : 0, scale: treme ? 1.16 : 1, rotate: lugar * 2, opacity: some ? 0 : apagada ? 0.55 : 1 }}
      transition={{ type: "spring", stiffness: 340, damping: 21 }}
    >
      {virada && carta.raridade === "lenda" && !reduce && <div className="lenda-luz pointer-events-none absolute -inset-[45%]" />}
      <motion.button
        className="relative block w-full touch-none rounded-xl text-left"
        disabled={!ligada}
        aria-label={virada ? `${carta.nome} ${carta.apelido}. Ver a figurinha` : "Figurinha virada para baixo"}
        aria-pressed={escolhida}
        drag={ligada}
        dragSnapToOrigin
        dragElastic={1}
        dragMomentum={false}
        dragTransition={{ bounceStiffness: 420, bounceDamping: 24 }}
        whileDrag={{ scale: 0.82, rotate: -4, zIndex: 9 }}
        whileTap={{ scale: 0.95 }}
        onDragStart={() => {
          arrastou.current = true;
          onPega();
        }}
        onDragEnd={(_e, info) => {
          onSolta(info.point.x - window.scrollX, info.point.y - window.scrollY);
          window.setTimeout(() => (arrastou.current = false), 0);
        }}
        onClick={() => !arrastou.current && onToque()}
        animate={treme && !reduce ? { x: [0, -f, f, -f, f, 0], rotate: [0, -f / 2, f / 2, -f / 2, f / 2, 0] } : { x: 0, rotate: 0 }}
        transition={treme ? { duration: 0.18, repeat: Infinity } : { type: "spring", stiffness: 400, damping: 24 }}
      >
        <Figurinha carta={carta} mini virada={virada} />
      </motion.button>
    </motion.div>
  );
}

/** A figurinha voa até a vaga, deita no feltro e some no impacto; quem salta é o botão. */
function Voando({ voo, onFim }: { voo: Voo; onFim: () => void }) {
  const { de, para, carta } = voo;
  const t = useMotionValue(0);
  const ref = useRef<HTMLDivElement>(null);
  const fim = useRef(onFim);
  fim.current = onFim;
  useEffect(() => {
    const dx = para.left + para.width / 2 - (de.left + de.width / 2);
    const dy = para.top + para.height * 0.72 - (de.top + de.height / 2);
    const escala = (para.width * 0.9) / de.width;
    const desenha = (p: number) => {
      if (!ref.current) return;
      const arco = Math.sin(p * Math.PI) * -60;
      ref.current.style.transform = `translate(${dx * p}px, ${dy * p + arco}px) perspective(700px) rotateX(${62 * p}deg) rotate(${-10 * Math.sin(p * Math.PI)}deg) scale(${1 + (escala - 1) * p})`;
    };
    const sai = t.on("change", desenha);
    const a = animate(t, 1, { duration: 0.42, ease: [0.5, 0, 0.8, 0.6], onComplete: () => fim.current() });
    return () => {
      sai();
      a.stop();
    };
  }, [de, para, t]);
  return (
    <div ref={ref} className="pointer-events-none fixed z-50" style={{ left: de.left, top: de.top, width: de.width }}>
      <Figurinha carta={carta} mini />
    </div>
  );
}

/** Dado com peças nas faces. Quem decide a época é a semente; ele só dá o clima. */
function Dado({ rolando }: { rolando: boolean }) {
  const reduce = !!useReducedMotion();
  return (
    <motion.div
      className="grid size-[84px] place-items-center rounded-[24px] bg-white shadow-[0_7px_0_var(--color-linha)]"
      animate={rolando && !reduce ? { rotate: [0, 200, 380, 540, 720], y: [0, -46, 0, -18, 0], x: [0, 16, -8, 5, 0] } : { rotate: 0, y: 0, x: 0 }}
      transition={rolando ? { duration: 0.6, ease: "easeOut" } : { duration: 0 }}
      aria-hidden="true"
    >
      <Piece kind="tijolo" mood={rolando ? "wow" : "happy"} size={54} hat={null} alive={!rolando} />
    </motion.div>
  );
}
