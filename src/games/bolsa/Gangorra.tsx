"use client";

import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Disguise, Piece, type Mood } from "@/brand/Piece";
import type { Side } from "@/engine/bolsa-preco";
import type { Accessory, PieceKind } from "@/engine/core";
import { useSound } from "@/ui/sound";
import { Coin } from "./Moedas";
import { SIDE_UI } from "./util";

/** Uma peça em cima da tábua. */
export interface Rider {
  n: number;
  side: Side;
  /** Forma do disfarce. */
  piece: PieceKind;
  amount: number;
  /** Quem é de verdade: só a própria peça ou, depois do resultado, todas. */
  real: { name: string; piece: PieceKind; accessory: Accessory | null; me: boolean } | null;
}
/** pregao: apostas abertas; treme e caiu: a revelação; final: caretas de quem ganhou e perdeu. */
export type Stage = "pregao" | "treme" | "caiu" | "final";

const TILT = 15;
const FALL = 23;
const SHOWN = 5;
const SHOUTS: Record<Side, string[]> = { vai: ["Tô dentro!", "Vai sim!", "Certeza!", "Bota mais!"], nao: ["Nem a pau!", "Duvido!", "Não vai não!", "Tá maluco?"] };

/**
 * A cotação da Bolsa: uma gangorra apoiada na cabeça do Pino. Serve do cartão do lobby à TV:
 * tudo é medido em `em`, e a letra acompanha a largura do lugar onde ela está.
 */
export function Gangorra({ chance, riders, lean = null, stage = "pregao", result = null, still = false, label = true }: { chance: number; riders: Rider[]; /** Chance se a aposta que está no dedo entrar. */ lean?: number | null; stage?: Stage; result?: Side | null; /** Sem gritos nem correria (cartão pequeno). */ still?: boolean; label?: boolean }) {
  const reduce = useReducedMotion();
  const { play } = useSound();
  const newest = riders.reduce((m, r) => Math.max(m, r.n), 0);
  const seen = useRef(newest);
  const [shout, setShout] = useState<{ n: number; text: string } | null>(null);
  const [scared, setScared] = useState(false);
  const fell = stage === "caiu" || stage === "final";

  // Inclinação: o lado mais pesado desce. No resultado, quem errou despenca.
  const goal = fell && result ? (result === "vai" ? FALL : -FALL) : stage === "treme" ? 0 : (-((lean ?? chance) - 50) / 50) * TILT;
  const angle = useMotionValue(goal);
  const landing = newest > seen.current;
  useEffect(() => {
    if (reduce) return angle.set(goal);
    // Aposta nova: a tábua só cede quando a peça cai em cima dela.
    const run = animate(angle, goal, fell ? { type: "spring", stiffness: 190, damping: 9 } : { type: "spring", stiffness: 75, damping: lean === null ? 5.5 : 12, delay: landing ? 0.32 : 0 });
    return () => run.stop();
    // `landing` só vale no instante em que a cotação muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goal, reduce, fell, angle]);
  // As placas ficam penduradas: seguem a gravidade, com atraso, e balançam.
  const level = useTransform(angle, (a) => -a);
  const swing = useSpring(level, { stiffness: 60, damping: 4 });
  const hang = reduce ? level : swing;

  // Chegou aposta: alguém grita e um mensageiro corre com o papelzinho.
  useEffect(() => {
    if (newest <= seen.current) return;
    seen.current = newest;
    if (still || stage !== "pregao") return;
    const r = riders.find((x) => x.n === newest);
    if (!r) return;
    setShout({ n: r.n, text: SHOUTS[r.side][r.n % 4]! });
    const a = window.setTimeout(() => play("creak"), 330);
    const b = window.setTimeout(() => setShout(null), 1900);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newest]);

  // Virada: o favorito trocou, e todo mundo leva o susto junto.
  const lead = chance === 50 ? 0 : chance > 50 ? 1 : -1;
  const led = useRef(lead);
  useEffect(() => {
    const was = led.current;
    if (lead !== 0) led.current = lead;
    if (still || stage !== "pregao" || lead === 0 || was === 0 || was === lead) return;
    const a = window.setTimeout(() => {
      setScared(true);
      play("panic");
    }, 420);
    const b = window.setTimeout(() => setScared(false), 1700);
    return () => {
      window.clearTimeout(a);
      window.clearTimeout(b);
      setScared(false);
    };
  }, [lead, still, stage, play]);

  const moodOf = (side: Side): Mood => {
    if (stage === "treme") return "wow";
    if (stage === "caiu") return side === result ? "wow" : "sweat";
    if (stage === "final") return side === result ? "happy" : "broke";
    if (scared) return "wow";
    const mine = side === "vai" ? chance : 100 - chance;
    return mine > 85 ? "happy" : mine < 15 ? "sweat" : "neutral";
  };
  const pino: Mood = scared || fell ? "wow" : stage === "treme" ? "sweat" : lean !== null ? "wow" : "sus";
  const pct = Math.round(chance);

  return (
    <div className="w-full [container-type:inline-size]" role="img" aria-label={result && fell ? `Deu ${SIDE_UI[result].label}` : `Gangorra: ${pct}% acham que vai`}>
      <div className={`relative select-none ${stage === "treme" && !reduce ? "gangorra-treme" : ""}`} style={{ fontSize: "calc(100cqw / 22)", height: label ? "19.2em" : riders.length ? "13.4em" : "9em" }} aria-hidden="true">
        {/* O quadro da cotação, pendurado no teto do pregão. */}
        {label && (
          <div className="absolute top-0 left-1/2 z-0 grid w-[11.4em] -translate-x-1/2 justify-items-center rounded-b-[1.1em] bg-[var(--color-noite-3)] pt-[.5em] pb-[.6em] shadow-[0_.3em_0_var(--color-noite-linha)]">
            <i className="absolute bottom-full left-[1.6em] h-[1.3em] w-[.22em] bg-[var(--color-noite-linha)]" />
            <i className="absolute right-[1.6em] bottom-full h-[1.3em] w-[.22em] bg-[var(--color-noite-linha)]" />
            <motion.span key={pct} className="letreiro text-[3.7em]" initial={reduce || still ? false : { scale: 1.22 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 13 }}>
              {pct}%
            </motion.span>
            <span className="-mt-[.1em] text-[1.05em] font-bold">acham que vai</span>
          </div>
        )}

        <Crowd scared={scared && !reduce} />
        {/* O chão do pregão, com papelzinho pisado. */}
        <div className="absolute inset-x-[1em] bottom-0 h-[1.1em] rounded-[.55em] bg-[var(--color-noite-3)]" />
        {[2.6, 6.8, 14.4, 18.7].map((x, i) => (
          <i key={x} className="absolute bottom-[.55em] h-[.42em] w-[.8em] rounded-[.08em] bg-white/70" style={{ left: `${x}em`, rotate: `${[-14, 9, -6, 21][i]}deg` }} />
        ))}
        <AnimatePresence>
          {shout && !reduce && (
            <motion.div key={shout.n} className="absolute bottom-[.8em] left-0" initial={{ x: "-3em" }} animate={{ x: "24em" }} transition={{ duration: 1.7, ease: "linear" }} exit={{ opacity: 0 }}>
              <span className="mensageiro block size-[2em] [&>svg]:size-full">
                <Piece kind={(["bolota", "capsula", "tijolo"] as const)[shout.n % 3]!} mood="wow" />
              </span>
              <i className="absolute -top-[.7em] left-[1.5em] h-[1.1em] w-[.9em] rotate-12 rounded-[.1em] bg-white shadow-[0_.12em_0_rgba(0,0,0,.25)]" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* O Pino é o apoio. */}
        <span className="absolute bottom-[.5em] left-1/2 block size-[6.4em] -translate-x-1/2 [&>svg]:size-full">
          <Piece kind="pino" mood={pino} alive hat={null} />
        </span>

        <motion.div className="absolute bottom-[6.1em] left-[1em] h-[.95em] w-[20em]" style={{ rotate: angle, transformOrigin: "50% 100%" }}>
          {(["vai", "nao"] as const).map((side) => {
            const left = side === "vai";
            const all = riders.filter((r) => r.side === side);
            // Muita gente: ficam as mais novas, e a minha nunca some.
            const shown = all.filter((r) => r.real?.me).slice(-1);
            for (const r of [...all].reverse()) if (shown.length < SHOWN && !shown.includes(r)) shown.push(r);
            shown.sort((a, b) => a.n - b.n);
            // Quem aposta mais é maior: 10 é miudinha, 500 enche a tábua. Com muita gente, todas encolhem.
            const raw = shown.map((r) => 2.9 + Math.min(1, Math.log10(Math.max(1, r.amount / 10)) / 1.7) * 1.5);
            const fit = Math.min(1, 9.4 / raw.reduce((t, v) => t + v * 0.88, 0));
            const spots = raw.map((v, i) => ({ size: v * fit, x: 1.1 + raw.slice(0, i).reduce((t, w) => t + w * fit * 0.88, 0) }));
            return (
              <div key={side}>
                {/* A placa balança pendurada na ponta. */}
                <motion.div className="absolute top-[.5em] z-0 grid w-[6.4em] justify-items-center" style={{ [left ? "left" : "right"]: "-.9em", rotate: hang, transformOrigin: "50% 0" }} animate={{ opacity: fell ? 0 : 1 }}>
                  <i className="h-[1em] w-[3.4em] border-x-[.16em] border-[var(--fg-2)]" />
                  <b className="font-display w-full rounded-[.45em] py-[.28em] text-center text-[1.35em] leading-none font-black whitespace-nowrap text-[var(--color-tinta)]" style={{ background: SIDE_UI[side].c, boxShadow: `0 .22em 0 ${SIDE_UI[side].d}` }}>
                    {SIDE_UI[side].label}
                  </b>
                </motion.div>
                <i className={`absolute top-0 h-full w-1/2 ${left ? "left-0 rounded-l-[.45em]" : "right-0 rounded-r-[.45em]"}`} style={{ background: SIDE_UI[side].c, boxShadow: `0 .34em 0 ${SIDE_UI[side].d}` }} />
                <AnimatePresence initial={false}>
                  {shown.map((r, i) => {
                    const { size, x } = spots[i]!;
                    const bare = !!r.real && (r.real.me || stage === "final");
                    return (
                      <motion.div
                        key={r.n}
                        className="absolute bottom-[calc(100%-.12em)]"
                        style={{ [left ? "right" : "left"]: `calc(50% + ${x}em)`, width: `${size}em`, height: `${size}em`, zIndex: i, transformOrigin: "50% 100%" }}
                        initial={reduce ? { opacity: 0 } : { y: "-9em", rotate: left ? -30 : 30, opacity: 0 }}
                        animate={{ y: "0em", rotate: 0, opacity: 1 }}
                        exit={reduce ? { opacity: 0 } : { y: "-5em", x: left ? "-6em" : "6em", rotate: left ? -220 : 220, opacity: 0, transition: { duration: 0.55 } }}
                        transition={reduce ? { duration: 0.12 } : { y: { type: "spring", stiffness: 260, damping: 15 }, rotate: { duration: 0.34 }, opacity: { duration: 0.1 } }}
                      >
                        <motion.span
                          key={bare ? "real" : "disfarce"}
                          className={`block size-full [&>svg]:size-full ${scared && !reduce ? "susto" : ""}`}
                          style={{ animationDelay: `${i * 30}ms` }}
                          initial={reduce || !bare || r.real?.me ? false : { scale: 0.3, rotate: -160 }}
                          animate={{ scale: 1, rotate: 0 }}
                          transition={{ type: "spring", stiffness: 320, damping: 14 }}
                        >
                          <Piece kind={bare ? r.real!.piece : r.piece} accessory={bare ? r.real!.accessory : null} disguised={!bare} mood={moodOf(side)} alive blinkDelay={(r.n % 7) * 0.7} />
                        </motion.span>
                        {bare && !r.real!.me && !reduce && (
                          <motion.span className="pointer-events-none absolute inset-0" initial={{ y: 0, rotate: 0, opacity: 1 }} animate={{ y: "5em", rotate: left ? -140 : 140, opacity: 0 }} transition={{ duration: 0.9, ease: "easeIn" }}>
                            <Disguise kind={r.piece} />
                          </motion.span>
                        )}
                        {stage === "pregao" && r.real?.me && !still && <Tag>você</Tag>}
                        {stage === "final" && r.real && shown.length <= 3 && <Tag>{r.real.me ? "você" : r.real.name}</Tag>}
                        {shout?.n === r.n && (
                          <motion.b className="absolute bottom-[104%] left-1/2 z-10 -translate-x-1/2 rounded-[.7em] bg-white px-[.6em] py-[.25em] text-[1em] whitespace-nowrap text-[var(--color-tinta)]" initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: reduce ? 0 : 0.38, type: "spring", stiffness: 500, damping: 18 }}>
                            {shout.text}
                          </motion.b>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
                {all.length > shown.length && (
                  <b className={`num absolute bottom-[calc(100%+.2em)] text-[1.05em] ${left ? "left-0" : "right-0"}`}>+{all.length - shown.length}</b>
                )}
              </div>
            );
          })}
          <i className="absolute top-[-.12em] left-1/2 size-[1.2em] -translate-x-1/2 rounded-full bg-[var(--color-lilas)] shadow-[0_.25em_0_var(--color-lilas-d)]" />
        </motion.div>

        {stage === "final" && result && !reduce && <Rain side={result} />}
      </div>
    </div>
  );
}

const Tag = ({ children }: { children: React.ReactNode }) => <b className="absolute bottom-[102%] left-1/2 max-w-[5.5em] -translate-x-1/2 truncate rounded-full bg-[var(--color-tinta)] px-[.5em] py-[.06em] text-[.86em] text-white">{children}</b>;

/** A turma do fundo, só em silhueta, com os papéis para o alto. */
function Crowd({ scared }: { scared: boolean }) {
  const eyes = (x: number, y: number) => <path d={`M${x - 4} ${y}v3.4M${x + 4} ${y}v3.4`} stroke="var(--color-noite-3)" strokeWidth="2.6" strokeLinecap="round" />;
  const paper = (x: number, y: number, r: number) => <rect x={x} y={y} width="7" height="9" rx="1.2" transform={`rotate(${r} ${x} ${y})`} fill="var(--color-noite-linha)" />;
  const people = [
    <><path d="M31 44l8-17" />{paper(35, 17, 14)}<circle cx="20" cy="50" r="15" />{eyes(20, 45)}</>,
    <><rect x="42" y="42" width="27" height="40" rx="8" />{eyes(56, 51)}</>,
    <><path d="M77 46l-7-19" />{paper(65, 18, -12)}<rect x="74" y="30" width="19" height="50" rx="9.5" />{eyes(83.5, 41)}</>,
    <><path d="M143 46l8-17" />{paper(148, 20, 16)}<circle cx="135" cy="47" r="14" />{eyes(135, 42)}</>,
    <><path d="M170 30q4-6 8 0l13 34q0 14-6 16h-22q-7-2-6-16Z" />{eyes(174, 50)}</>,
    <><path d="M190 46l-6-15" />{paper(179, 22, -10)}<rect x="188" y="37" width="25" height="42" rx="9" />{eyes(200.5, 46)}</>,
  ];
  return (
    <svg viewBox="0 0 220 80" className="absolute inset-x-0 bottom-[.7em] w-full overflow-visible" fill="var(--color-noite-2)" stroke="none">
      {people.map((p, i) => (
        <g key={i} className={scared ? "susto" : "plateia"} style={{ transformBox: "fill-box", animationDelay: scared ? `${i * 25}ms` : `${i * -0.73}s` }} stroke="var(--color-noite-2)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          {p}
        </g>
      ))}
    </svg>
  );
}

/** Chuva de moedas só em cima do lado que acertou. */
function Rain({ side }: { side: Side }) {
  return (
    <div className={`pointer-events-none absolute top-0 bottom-0 w-1/2 ${side === "vai" ? "left-0" : "right-0"}`}>
      {Array.from({ length: 26 }, (_, i) => (
        <motion.span key={i} className="absolute top-0 size-[1.3em]" style={{ left: `${(i * 37) % 88}%` }} initial={{ y: "-4em", opacity: 0, rotate: 0 }} animate={{ y: "17em", opacity: [0, 1, 1, 1, 0], rotate: (i % 2 ? 1 : -1) * 260 }} transition={{ duration: 1.05 + (i % 5) * 0.12, delay: (i * 83) % 1500 / 1000, ease: "easeIn" }}>
          <Coin />
        </motion.span>
      ))}
    </div>
  );
}
