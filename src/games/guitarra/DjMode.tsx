"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Piece, type Mood } from "@/brand/Piece";
import type { Accessory, PieceKind } from "@/engine/core";
import { useTone } from "@/ui/play";
import { DEMO_BPM, DEMO_OFFSET_MS, DjDeck, renderDemo, type DjFx, type DjSample } from "./dj";
import { hostAudio, loadForDj } from "./host";

/* Mesa de DJ: a pessoa mixa a música ao vivo (disco, filtro, eco, loops, efeitos) e a galera de
   bonecos reage. Quanto mais na batida, mais a pista esquenta. Dá para gravar o set e compartilhar. */

export type DjSource = { kind: "demo" } | { kind: "file"; file: File };

const CROWD: { kind: PieceKind; accessory: Accessory | null }[] = [
  { kind: "bolota", accessory: "oculos" },
  { kind: "estrela", accessory: null },
  { kind: "tijolo", accessory: "chapeu" },
  { kind: "pino", accessory: null },
  { kind: "meialua", accessory: "laco" },
  { kind: "capsula", accessory: "bigode" },
  { kind: "bolota", accessory: null },
  { kind: "estrela", accessory: "chapeu" },
  { kind: "tijolo", accessory: null },
  { kind: "pino", accessory: "oculos" },
];

const LEVELS = [
  { at: 0, name: "Pista morna", emoji: "🧊" },
  { at: 25, name: "Esquentando", emoji: "🙂" },
  { at: 50, name: "Pegando fogo", emoji: "🔥" },
  { at: 80, name: "LOUCURA!", emoji: "🤯" },
] as const;
const levelOf = (h: number) => [...LEVELS].reverse().find((l) => h >= l.at)!;

const SAMPLES: { id: DjSample; label: string; emoji: string; key: string }[] = [
  { id: "buzina", label: "Buzina", emoji: "📯", key: "A" },
  { id: "sirene", label: "Sirene", emoji: "🚨", key: "S" },
  { id: "laser", label: "Laser", emoji: "🔫", key: "D" },
  { id: "palmas", label: "Palmas", emoji: "👏", key: "F" },
  { id: "galera", label: "Galera", emoji: "🙌", key: "G" },
  { id: "boom", label: "Boom", emoji: "💥", key: "H" },
];
const FXS: { id: DjFx; label: string; emoji: string; key: string; hint: string }[] = [
  { id: "build", label: "Subir e DROP", emoji: "🚀", key: "Q", hint: "2 compassos subindo e explode no 1" },
  { id: "eco", label: "Some no eco", emoji: "🌀", key: "W", hint: "a música some num eco e volta no compasso" },
  { id: "freio", label: "Freio", emoji: "🛑", key: "E", hint: "o disco para e a música volta no compasso" },
  { id: "spinback", label: "Volta o disco", emoji: "⏪", key: "R", hint: "o disco gira para trás" },
];
const ROLLS: { beats: number; label: string; key: string }[] = [
  { beats: 1, label: "1", key: "1" },
  { beats: 0.5, label: "½", key: "2" },
  { beats: 0.25, label: "¼", key: "3" },
  { beats: 0.125, label: "⅛", key: "4" },
];

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/* ---------- carregar a música ---------- */

export function DjMode({ source, onExit }: { source: DjSource; onExit: () => void }) {
  useTone("noite");
  const [deck, setDeck] = useState<{ deck: DjDeck; name: string } | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let made: DjDeck | null = null;
    const ac = hostAudio();
    (async () => {
      try {
        if (source.kind === "demo") {
          setProgress(0.3);
          const buffer = await renderDemo();
          if (!alive) return;
          made = new DjDeck(ac, buffer, DEMO_BPM, DEMO_OFFSET_MS);
          setDeck({ deck: made, name: "Batida da casa" });
        } else {
          const r = await loadForDj(source.file, (p) => alive && setProgress(p));
          if (!alive) return;
          made = new DjDeck(ac, r.buffer, r.bpm, r.offsetMs);
          setDeck({ deck: made, name: r.name });
        }
      } catch {
        if (alive) setError("Não consegui abrir essa música. Tente outro arquivo (MP3, M4A ou WAV).");
      }
    })();
    return () => {
      alive = false;
      made?.dispose();
    };
  }, [source]);

  if (error)
    return (
      <div className="mx-auto grid max-w-[560px] justify-items-center gap-4 px-4 pt-10 text-center text-white">
        <p className="text-[56px]">😵</p>
        <p>{error}</p>
        <button className="btn btn-gema" onClick={onExit}>
          Voltar
        </button>
      </div>
    );
  if (!deck)
    return (
      <div className="mx-auto grid max-w-[560px] justify-items-center gap-3 px-4 pt-14 text-center text-white" aria-live="polite">
        <p className="animate-spin text-[64px] [animation-duration:1.6s]">💿</p>
        <h1>Montando a mesa…</h1>
        <p className="text-white/70">{source.kind === "demo" ? "Criando a batida da casa" : "Ouvindo a música para achar as batidas"}</p>
        <div className="h-2 w-full max-w-[320px] overflow-hidden rounded-full bg-white/15">
          <div className="h-full bg-[var(--color-gema)] transition-[width]" style={{ width: `${Math.round(Math.max(0.05, progress) * 100)}%` }} />
        </div>
      </div>
    );
  return <DjBoard key={deck.name} deck={deck.deck} name={deck.name} onExit={onExit} />;
}

/* ---------- a mesa ---------- */

type Float = { id: number; text: string; x: number };
type SetStats = { points: number; peak: number; onBeat: number; actions: number; drops: number };

function DjBoard({ deck, name, onExit }: { deck: DjDeck; name: string; onExit: () => void }) {
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [hype, setHype] = useState(0);
  const [points, setPoints] = useState(0);
  const [pos, setPos] = useState(0);
  const [tempo, setTempo] = useState(1);
  const [floats, setFloats] = useState<Float[]>([]);
  const [dropAt, setDropAt] = useState(-1e9);
  const [rec, setRec] = useState<{ on: boolean; since: number; url: string | null; blob: Blob | null }>({ on: false, since: 0, url: null, blob: null });
  const hypeRef = useRef(0);
  const statsRef = useRef<SetStats>({ points: 0, peak: 0, onBeat: 0, actions: 0, drops: 0 });
  const lastUse = useRef<Record<string, number>>({});
  const floatId = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const crowdEls = useRef<(HTMLDivElement | null)[]>([]);
  const vinylEl = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  const touching = useRef<{ id: number; a: number; at: number; speed: number } | null>(null);

  useEffect(() => {
    deck.onEnd = () => {
      setPlaying(false);
      setEnded(true);
    };
    return () => {
      deck.onEnd = undefined;
    };
  }, [deck]);
  const recUrl = useRef<string | null>(null);
  recUrl.current = rec.url;
  useEffect(() => () => void (recUrl.current && URL.revokeObjectURL(recUrl.current)), []);
  const dropAtRef = useRef(-1e9);
  dropAtRef.current = dropAt;

  /** Cada jogada esquenta a pista; na batida vale o dobro; repetir o mesmo efeito cansa a galera. */
  const score = useCallback(
    (what: string, base: number, label?: string) => {
      const t = performance.now();
      const tired = t - (lastUse.current[what] ?? -1e9) < 2500;
      lastUse.current[what] = t;
      const onBeat = deck.msFromBeat() <= 80;
      let pts = base * (onBeat ? 2 : 1) * (tired ? 0.4 : 1);
      pts = Math.max(1, Math.round(pts));
      hypeRef.current = Math.min(100, hypeRef.current + pts * 0.9);
      const st = statsRef.current;
      st.actions++;
      if (onBeat) st.onBeat++;
      const level = levelOf(hypeRef.current);
      const gained = Math.round(pts * (1 + LEVELS.indexOf(level) * 0.5));
      st.points += gained;
      st.peak = Math.max(st.peak, hypeRef.current);
      setPoints(st.points);
      if (label !== undefined || onBeat) {
        const id = ++floatId.current;
        setFloats((f) => [...f.slice(-5), { id, text: `${label ?? ""}${onBeat ? " Na batida!" : ""} +${gained}`.trim(), x: 15 + Math.random() * 70 }]);
        window.setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1100);
      }
    },
    [deck],
  );

  const togglePlay = useCallback(() => {
    if (deck.playing) deck.pause();
    else {
      setEnded(false);
      deck.play();
    }
    setPlaying(deck.playing);
  }, [deck]);

  const doFx = useCallback(
    (id: DjFx) => {
      const ok = deck.fx(id, () => {
        // Chegou o DROP: explosão de confete e a galera pula.
        setDropAt(performance.now());
        statsRef.current.drops++;
        hypeRef.current = Math.min(100, hypeRef.current + 30);
        score("drop!", 14, "DROP!!!");
      });
      if (ok) score(id, id === "build" ? 6 : 8, FXS.find((f) => f.id === id)!.emoji);
    },
    [deck, score],
  );
  const doSample = useCallback(
    (id: DjSample) => {
      deck.sample(id);
      score(id, 4, SAMPLES.find((s) => s.id === id)!.emoji);
    },
    [deck, score],
  );
  const rollOn = useCallback(
    (beats: number) => {
      deck.rollStart(beats);
      score(`roll${beats}`, 3, "🔁");
    },
    [deck, score],
  );
  const rollOff = useCallback(() => deck.rollStop(), [deck]);

  // Teclado no computador.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const k = e.key.toUpperCase();
      if (e.key === " ") {
        e.preventDefault();
        togglePlay();
        return;
      }
      const roll = ROLLS.find((r) => r.key === k);
      if (roll) return rollOn(roll.beats);
      const fx = FXS.find((f) => f.key === k);
      if (fx) return doFx(fx.id);
      const s = SAMPLES.find((x) => x.key === k);
      if (s) doSample(s.id);
    };
    const up = (e: KeyboardEvent) => {
      if (ROLLS.some((r) => r.key === e.key.toUpperCase())) rollOff();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [togglePlay, rollOn, rollOff, doFx, doSample]);

  // Laço de cada quadro: disco girando, galera pulando na batida, luzes e barras do som.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    let scratchScore = 0;
    const freq = new Uint8Array(deck.analyser.frequencyBinCount);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = performance.now();
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const { beat, phase } = deck.beatAt();
      const bounce = deck.playing ? Math.pow(1 - phase, 2.2) : 0;
      // A empolgação baixa sozinha com o tempo: tem que manter a pista viva.
      hypeRef.current = Math.max(0, hypeRef.current - dt * (deck.playing ? 2.2 : 6));
      const h = hypeRef.current;
      // Disco.
      const tc = touching.current;
      if (tc) {
        if (t - tc.at > 60) {
          tc.speed *= 0.5;
          deck.scratchMove(Math.abs(tc.speed) < 0.06 ? 0 : tc.speed);
        }
        scratchScore += dt * Math.min(3, Math.abs(tc.speed));
        if (scratchScore > 0.8) {
          scratchScore = 0;
          score("scratch", 3, "💿");
        }
      } else if (deck.playing) angle.current += dt * 3.49 * deck.tempo;
      if (vinylEl.current) vinylEl.current.style.transform = `rotate(${angle.current}rad)`;
      // Galera.
      const amp = 3 + (h / 100) * 26;
      crowdEls.current.forEach((el, i) => {
        if (!el) return;
        const off = (i % 2) * 0.5;
        const b = deck.playing ? Math.pow(1 - ((phase + off * (h > 50 ? 1 : 0)) % 1), 2.2) : 0;
        const tilt = h > 50 ? Math.sin((beat + i) * Math.PI) * (h / 10) : 0;
        el.style.transform = `translateY(${-b * amp}px) rotate(${tilt}deg)`;
      });
      // Tela: barras do som e luzes.
      const cv = canvas.current;
      const ctx = cv?.getContext("2d");
      if (cv && ctx) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const W = Math.round(cv.clientWidth * dpr);
        const H = Math.round(cv.clientHeight * dpr);
        if (cv.width !== W || cv.height !== H) {
          cv.width = W;
          cv.height = H;
        }
        const drop = t - dropAtRef.current < 4000;
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, drop ? "#2a0640" : "#070b1a");
        g.addColorStop(1, drop ? "#5c0d4f" : "#12183a");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // Clarão na batida (mais forte com a pista quente).
        ctx.fillStyle = `rgba(255,95,210,${bounce * (0.05 + (h / 100) * 0.25) + (drop ? bounce * 0.2 : 0)})`;
        ctx.fillRect(0, 0, W, H);
        deck.analyser.getByteFrequencyData(freq);
        const bars = 40;
        const bw = W / bars;
        for (let i = 0; i < bars; i++) {
          const v = freq[Math.floor((i / bars) ** 1.5 * freq.length * 0.85)]! / 255;
          const bh = v * H * 0.75;
          const hue = 280 - (i / bars) * 120 + (drop ? 40 : 0);
          ctx.fillStyle = `hsla(${hue},95%,${55 + v * 15}%,${0.35 + v * 0.55})`;
          ctx.fillRect(i * bw + bw * 0.15, H - bh, bw * 0.7, bh);
        }
        // Luzes no teto, trocando de cor a cada batida.
        const n = 9;
        const colors = ["#ff5fd2", "#6ec1ff", "#ffc23d", "#43c59e", "#b36bff"];
        for (let i = 0; i < n; i++) {
          const on = (Math.floor(beat) + i) % 2 === 0;
          const c = colors[(Math.floor(beat) + i) % colors.length]!;
          const x = ((i + 0.5) / n) * W;
          ctx.beginPath();
          ctx.arc(x, 12 * dpr, (on ? 6 : 4) * dpr, 0, Math.PI * 2);
          ctx.fillStyle = on && deck.playing ? c : "rgba(255,255,255,0.15)";
          ctx.fill();
          if (on && deck.playing && h > 25) {
            const beam = ctx.createLinearGradient(x, 12 * dpr, x, H);
            beam.addColorStop(0, `${c}55`);
            beam.addColorStop(1, `${c}00`);
            ctx.fillStyle = beam;
            ctx.beginPath();
            const sway = Math.sin(beat * 0.5 + i) * W * 0.12;
            ctx.moveTo(x - 3 * dpr, 12 * dpr);
            ctx.lineTo(x + 3 * dpr, 12 * dpr);
            ctx.lineTo(x + sway + 40 * dpr, H);
            ctx.lineTo(x + sway - 40 * dpr, H);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
      if (t - lastUi > 200) {
        lastUi = t;
        setHype(Math.round(hypeRef.current));
        setPos(deck.position());
        statsRef.current.peak = Math.max(statsRef.current.peak, hypeRef.current);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [deck, score]);

  // Disco: girar com o dedo faz scratch (velocidade e sentido da mão).
  const vinylAngle = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  };
  const onVinylDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!deck.playing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touching.current = { id: e.pointerId, a: vinylAngle(e), at: performance.now(), speed: 0 };
    deck.scratchStart();
  };
  const onVinylMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const tc = touching.current;
    if (!tc || tc.id !== e.pointerId) return;
    const a = vinylAngle(e);
    let d = a - tc.a;
    if (d > Math.PI) d -= 2 * Math.PI;
    if (d < -Math.PI) d += 2 * Math.PI;
    const t = performance.now();
    const dt = Math.max(8, t - tc.at) / 1000;
    const speed = d / dt / 3.49;
    tc.speed = tc.speed * 0.4 + speed * 0.6;
    tc.a = a;
    tc.at = t;
    angle.current += d;
    deck.scratchMove(tc.speed);
  };
  const onVinylUp = () => {
    if (!touching.current) return;
    touching.current = null;
    deck.scratchEnd();
  };

  // Pad de efeitos: para os lados é o filtro, para cima é o eco. Soltou, volta ao normal.
  const [pad, setPad] = useState<{ x: number; y: number } | null>(null);
  const padMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    setPad({ x, y });
    deck.setFilter(x * 2 - 1);
    deck.setEcho(1 - y);
  };
  const padScore = useRef(0);
  const onPadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    padMove(e);
    padScore.current = performance.now();
  };
  const onPadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pad) return;
    padMove(e);
    if (performance.now() - padScore.current > 700) {
      padScore.current = performance.now();
      score("pad", 2);
    }
  };
  const onPadUp = () => {
    setPad(null);
    deck.setFilter(0);
    deck.setEcho(0);
  };

  const toggleRec = async () => {
    if (!rec.on) {
      if (rec.url) URL.revokeObjectURL(rec.url);
      if (deck.recordStart()) setRec({ on: true, since: performance.now(), url: null, blob: null });
      if (!deck.playing) togglePlay();
      return;
    }
    const blob = await deck.recordStop();
    setRec({ on: false, since: 0, url: blob ? URL.createObjectURL(blob) : null, blob });
  };
  const ext = rec.blob?.type.includes("mp4") ? "m4a" : rec.blob?.type.includes("ogg") ? "ogg" : "webm";
  const fileName = `set-deresenha.${ext}`;
  const share = async () => {
    if (!rec.blob) return;
    const file = new File([rec.blob], fileName, { type: rec.blob.type });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Meu set no DeResenha" }).catch(() => {});
  };

  const level = levelOf(hype);
  const dropping = performance.now() - dropAt < 2500;
  const mood: Mood = dropping ? "wow" : hype >= 25 ? "happy" : "neutral";
  const confetti = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ i, x: Math.random() * 100, d: Math.random() * 0.6, e: ["🎉", "✨", "🔥", "💥", "🎊"][i % 5]! })), [dropAt]);
  const st = statsRef.current;

  if (ended) {
    return (
      <div className="mx-auto grid max-w-[560px] gap-4 px-4 pt-4 pb-10 text-center text-white">
        <p className="text-[56px]">🎧</p>
        <h1>Fim do set!</h1>
        <p className="num text-[48px] leading-none">{st.points.toLocaleString("pt-BR")}</p>
        <p className="text-white/70">pontos de pista</p>
        <div className="grid grid-cols-3 gap-2 text-[14px]">
          <div className="rounded-[18px] bg-white/10 p-3">
            <p className="text-[24px]">{levelOf(st.peak).emoji}</p>
            <p className="font-bold">{levelOf(st.peak).name}</p>
            <p className="text-white/60">auge da pista</p>
          </div>
          <div className="rounded-[18px] bg-white/10 p-3">
            <p className="num text-[24px]">{st.actions ? Math.round((st.onBeat / st.actions) * 100) : 0}%</p>
            <p className="font-bold">na batida</p>
            <p className="text-white/60">{st.actions} jogadas</p>
          </div>
          <div className="rounded-[18px] bg-white/10 p-3">
            <p className="num text-[24px]">{st.drops}</p>
            <p className="font-bold">{st.drops === 1 ? "DROP" : "DROPs"}</p>
            <p className="text-white/60">explodidos</p>
          </div>
        </div>
        {rec.url && <RecordingCard url={rec.url} fileName={fileName} onShare={share} canShare={!!rec.blob} />}
        <button
          className="btn btn-gema"
          onClick={() => {
            statsRef.current = { points: 0, peak: 0, onBeat: 0, actions: 0, drops: 0 };
            hypeRef.current = 0;
            setPoints(0);
            togglePlay();
          }}
        >
          Tocar de novo
        </button>
        <button className="btn btn-ghost" onClick={onExit}>
          Trocar a música
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[1100px] gap-3 px-3 pt-1 pb-10 text-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-6 lg:px-4">
      {/* Pista: visual, galera e placar. */}
      <div className="grid content-start gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-[17px] font-extrabold">🎧 {name}</p>
            <p className="text-[13px] text-white/55">
              {Math.round(deck.bpm * tempo)} bpm · {mmss(pos)} / {mmss(deck.durationSec)}
            </p>
          </div>
          <div className="text-right">
            <p className="num text-[26px] leading-none">{points.toLocaleString("pt-BR")}</p>
            <p className="text-[13px] text-white/55">pontos de pista</p>
          </div>
        </div>
        <div className="relative h-[190px] overflow-hidden rounded-[24px] border-2 border-white/10 lg:h-[340px]">
          <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />
          <div className="absolute inset-x-0 bottom-1 flex items-end justify-around px-2" aria-hidden="true">
            {CROWD.map((c, i) => (
              <div key={i} ref={(el) => void (crowdEls.current[i] = el)} className={i >= 7 ? "hidden sm:block" : ""}>
                <Piece kind={c.kind} accessory={c.accessory} mood={mood} size={i % 3 === 1 ? 44 : 38} />
              </div>
            ))}
          </div>
          <AnimatePresence>
            {dropping && (
              <motion.p
                key={dropAt}
                initial={{ scale: 0.3, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                className="pointer-events-none absolute inset-x-0 top-[22%] text-center font-display text-[54px] font-black text-white drop-shadow-[0_4px_0_#b0237f] lg:text-[80px]"
              >
                DROP!!!
              </motion.p>
            )}
          </AnimatePresence>
          {dropping &&
            confetti.map((c) => (
              <motion.span
                key={`${dropAt}-${c.i}`}
                className="pointer-events-none absolute top-0 text-[22px]"
                style={{ left: `${c.x}%` }}
                initial={{ y: -30, rotate: 0 }}
                animate={{ y: 380, rotate: 360 }}
                transition={{ duration: 1.8, delay: c.d, ease: "easeIn" }}
              >
                {c.e}
              </motion.span>
            ))}
          {floats.map((f) => (
            <motion.p
              key={f.id}
              className="pointer-events-none absolute top-[40%] font-display text-[18px] font-black whitespace-nowrap text-[var(--color-gema)] drop-shadow-[0_2px_0_rgba(0,0,0,.6)]"
              style={{ left: `${f.x}%`, translateX: "-50%" }}
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: -40, opacity: 1 }}
              transition={{ duration: 0.9 }}
            >
              {f.text}
            </motion.p>
          ))}
          {!playing && (
            <button className="absolute inset-0 grid place-items-center bg-black/45" onClick={togglePlay}>
              <span className="rounded-full bg-[var(--color-gema)] px-7 py-3 font-display text-[22px] font-black text-black">▶ Soltar o som</span>
            </button>
          )}
        </div>
        {/* Termômetro da pista. */}
        <div className="grid gap-1">
          <div className="flex items-center justify-between text-[14px] font-bold">
            <span>
              {level.emoji} {level.name}
            </span>
            <span className="text-white/55">{hype}%</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-[#6ec1ff] via-[#ffc23d] to-[#ff5fd2] transition-[width] duration-200" style={{ width: `${hype}%` }} />
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
            <div className="h-full bg-white/50" style={{ width: `${(pos / deck.durationSec) * 100}%` }} />
          </div>
        </div>
        <p className="hidden text-[13px] text-white/45 lg:block">
          Teclado: Espaço toca/pausa · segure 1 2 3 4 para os loops · Q W E R efeitos · A S D F G H sons. Efeito na batida vale o dobro; repetir o mesmo cansa a galera.
        </p>
      </div>

      {/* Controles. */}
      <div className="grid content-start gap-3">
        <div className="grid grid-cols-2 gap-3">
          {/* Disco. */}
          <div className="grid justify-items-center gap-1">
            <div
              className="relative aspect-square w-full max-w-[220px] touch-none rounded-full bg-[#111] shadow-[0_0_0_6px_#2a2a35,0_10px_30px_rgba(0,0,0,.5)] select-none"
              onPointerDown={onVinylDown}
              onPointerMove={onVinylMove}
              onPointerUp={onVinylUp}
              onPointerCancel={onVinylUp}
              role="slider"
              aria-label="Disco: gire com o dedo para fazer scratch"
              aria-valuenow={Math.round(pos)}
            >
              <div ref={vinylEl} className="absolute inset-0 rounded-full" style={{ background: "repeating-radial-gradient(circle at center, #1b1b22 0 2px, #0d0d12 2px 4px)" }}>
                <div className="absolute inset-[34%] grid place-items-center rounded-full bg-gradient-to-br from-[#ff5fd2] to-[#ffc23d] text-[11px] font-black text-black/70">
                  DR
                  <span className="absolute top-[12%] left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-black/60" />
                </div>
                <div className="absolute top-[6%] left-1/2 h-[28%] w-[3px] -translate-x-1/2 rounded bg-white/25" />
              </div>
            </div>
            <p className="text-center text-[12px] text-white/55">Gire o disco: scratch</p>
          </div>
          {/* Pad de efeitos. */}
          <div className="grid justify-items-center gap-1">
            <div
              className="relative aspect-square w-full max-w-[220px] touch-none overflow-hidden rounded-[22px] border-2 border-white/15 bg-[radial-gradient(circle_at_center,#2b1650,#0e0a22)] select-none"
              onPointerDown={onPadDown}
              onPointerMove={onPadMove}
              onPointerUp={onPadUp}
              onPointerCancel={onPadUp}
              role="application"
              aria-label="Pad de efeitos: para a esquerda abafa, para a direita afina, para cima eco"
            >
              <div className="absolute inset-y-0 left-1/2 w-px bg-white/15" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-white/15" />
              <span className="absolute top-2 left-1/2 -translate-x-1/2 text-[11px] font-bold text-white/60">ECO</span>
              <span className="absolute bottom-2 left-2 text-[11px] font-bold text-white/60">abafa</span>
              <span className="absolute right-2 bottom-2 text-[11px] font-bold text-white/60">afina</span>
              {pad && (
                <div
                  className="absolute size-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff5fd2] shadow-[0_0_24px_#ff5fd2]"
                  style={{ left: `${pad.x * 100}%`, top: `${pad.y * 100}%` }}
                />
              )}
            </div>
            <p className="text-center text-[12px] text-white/55">Arraste: filtro e eco</p>
          </div>
        </div>

        <Section title="Loop (segure)">
          <div className="grid grid-cols-4 gap-2">
            {ROLLS.map((r) => (
              <button
                key={r.beats}
                className="h-14 touch-none rounded-[16px] border-b-4 border-[#3e97da] bg-[#6ec1ff] font-display text-[22px] font-black text-black/70 select-none active:translate-y-[2px] active:border-b-2"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  rollOn(r.beats);
                }}
                onPointerUp={rollOff}
                onPointerCancel={rollOff}
                onContextMenu={(e) => e.preventDefault()}
                aria-label={`Loop de ${r.label} batida`}
              >
                {r.label}
                <span className="ml-1 hidden text-[11px] text-black/45 lg:inline">{r.key}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Efeitos">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {FXS.map((f) => (
              <button
                key={f.id}
                title={f.hint}
                className={`min-h-14 rounded-[16px] border-b-4 px-2 py-2 font-display text-[15px] leading-tight font-black select-none active:translate-y-[2px] active:border-b-2 ${f.id === "build" ? "border-[#b0237f] bg-[#ff5fd2] text-white" : "border-[#7a3fc4] bg-[#b36bff] text-white"}`}
                onClick={() => doFx(f.id)}
              >
                {f.emoji} {f.label}
                <span className="ml-1 hidden text-[11px] text-white/60 lg:inline">{f.key}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Sons">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                className="grid h-16 place-items-center rounded-[16px] border-b-4 border-[#d99a12] bg-[#ffc23d] text-black/75 select-none active:translate-y-[2px] active:border-b-2"
                onPointerDown={(e) => {
                  e.preventDefault();
                  doSample(s.id);
                }}
              >
                <span className="text-[24px] leading-none">{s.emoji}</span>
                <span className="text-[12px] font-bold">
                  {s.label}
                  <span className="ml-1 hidden text-black/45 lg:inline">{s.key}</span>
                </span>
              </button>
            ))}
          </div>
        </Section>

        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-3">
          <button className="grid size-14 place-items-center rounded-full bg-[var(--color-gema)] text-[22px] font-black text-black" onClick={togglePlay} aria-label={playing ? "Pausar" : "Tocar"}>
            {playing ? "❚❚" : "▶"}
          </button>
          <label className="grid gap-1 text-[13px] text-white/70">
            <span className="flex justify-between">
              <span>Velocidade</span>
              <button className="font-bold text-white/80 underline" onClick={() => (deck.setTempo(1), setTempo(1))}>
                {Math.round(tempo * 100)}%
              </button>
            </span>
            <input
              type="range"
              min={85}
              max={115}
              value={Math.round(tempo * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                deck.setTempo(v);
                setTempo(v);
              }}
              className="accent-[#ff5fd2]"
            />
          </label>
          <button
            className={`grid h-14 min-w-14 place-items-center rounded-full px-3 font-bold ${rec.on ? "animate-pulse bg-[#ff3b3b] text-white" : "bg-white/15 text-white"}`}
            onClick={toggleRec}
            aria-label={rec.on ? "Parar de gravar" : "Gravar o set"}
          >
            {rec.on ? `■ ${mmss((performance.now() - rec.since) / 1000)}` : "⏺ Gravar"}
          </button>
        </div>
        {rec.url && !rec.on && <RecordingCard url={rec.url} fileName={fileName} onShare={share} canShare={!!rec.blob} />}
        <button className="text-[15px] font-semibold text-white/60 underline underline-offset-4" onClick={onExit}>
          Sair da mesa
        </button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-[13px] font-bold text-white/60">{title}</p>
      {children}
    </div>
  );
}

function RecordingCard({ url, fileName, onShare, canShare }: { url: string; fileName: string; onShare: () => void; canShare: boolean }) {
  const shareable = typeof navigator !== "undefined" && typeof navigator.canShare === "function";
  return (
    <div className="grid gap-2 rounded-[20px] border-2 border-white/15 bg-white/5 p-3 text-left">
      <p className="font-bold">🎙️ Seu set gravado</p>
      <audio src={url} controls className="w-full" />
      <div className="grid grid-cols-2 gap-2">
        <a className="btn btn-ghost" href={url} download={fileName}>
          Baixar
        </a>
        {shareable && canShare ? (
          <button className="btn btn-ghost" onClick={onShare}>
            Compartilhar
          </button>
        ) : null}
      </div>
    </div>
  );
}
