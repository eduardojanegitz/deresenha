"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Piece, type Mood } from "@/brand/Piece";
import type { Accessory, PieceKind } from "@/engine/core";
import { useTone } from "@/ui/play";
import { DEMO_OFFSET_MS, DEMOS, DjMixer, renderDemo, type DemoId, type DjDeck, type DjMasterFx, type DjPad, type DjSample, type EqBand } from "./dj";
import { hostAudio, loadForDj } from "./host";

/* Mesa de DJ: duas músicas (discos A e B), crossfader, SYNC, EQ, marcações, loops, scratch e
   efeitos. A galera de bonecos reage: quanto mais na batida (e mais redondinha a mixagem), mais a
   pista esquenta. Dá para gravar o set e compartilhar. */

export type DjSource = { files: File[] };
/** Na Batalha de DJ (Modo Sala): a galera manda reações e o placar vai para a sala. */
export interface DjRoomLink {
  /** Placar parcial da mesa, chamado a cada segundo. */
  onLive: (live: { points: number; peak: number; drops: number; mixes: number; onBeat: number }) => void;
  /** Contadores da galera (sobem quando chegam 🔥, 🍅 e pedidos de DROP). */
  crowd: { fire: number; tomato: number; drop: number };
  /** "Terminar o set" (vai para a nota da galera). */
  onFinish: () => void;
  /** Painel da sala (tempo, pedidos de música) no topo da mesa. */
  top?: React.ReactNode;
}
type Pick = { kind: "demo"; id: DemoId } | { kind: "file"; file: File };
type Loaded = { buffer: AudioBuffer; bpm: number; offsetMs: number; name: string };

async function loadPick(pick: Pick, onProgress?: (p: number) => void): Promise<Loaded> {
  if (pick.kind === "demo") {
    const buffer = await renderDemo(pick.id);
    return { buffer, bpm: DEMOS[pick.id].bpm, offsetMs: DEMO_OFFSET_MS, name: DEMOS[pick.id].name };
  }
  return loadForDj(pick.file, onProgress);
}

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
  { id: "tamborzao", label: "Tamborzão", emoji: "🥁", key: "J" },
  { id: "grave", label: "Grave", emoji: "🔊", key: "K" },
];
type Hit = "build" | "eco" | "freio" | "spinback";
const HITS: { id: Hit; label: string; emoji: string; key: string; hint: string }[] = [
  { id: "build", label: "Subir e DROP", emoji: "🚀", key: "Q", hint: "2 compassos subindo e explode no 1" },
  { id: "eco", label: "Some no eco", emoji: "🌀", key: "W", hint: "a música some num eco e volta no compasso" },
  { id: "freio", label: "Freio", emoji: "🛑", key: "E", hint: "o disco para e a música volta no compasso" },
  { id: "spinback", label: "Volta o disco", emoji: "⏪", key: "R", hint: "o disco gira para trás" },
];
const TOGGLES: { id: DjMasterFx; label: string; emoji: string; key: string; hint: string }[] = [
  { id: "reverb", label: "Estádio", emoji: "🏟️", key: "T", hint: "reverb: som de lugar enorme" },
  { id: "flanger", label: "Avião", emoji: "✈️", key: "Y", hint: "flanger: o som de avião passando" },
  { id: "lofi", label: "Rádio velho", emoji: "📻", key: "U", hint: "lo-fi: som chiado de rádio antigo" },
  { id: "gate", label: "Picotar", emoji: "✂️", key: "I", hint: "corta o som no ritmo" },
  { id: "karaoke", label: "Sem voz", emoji: "🎤", key: "O", hint: "tira a voz do meio da música (funciona melhor em músicas com voz centralizada)" },
];
const ROLLS: { beats: number; label: string; key: string }[] = [
  { beats: 1, label: "1", key: "1" },
  { beats: 0.5, label: "½", key: "2" },
  { beats: 0.25, label: "¼", key: "3" },
  { beats: 0.125, label: "⅛", key: "4" },
];
const LOOPS = [
  { beats: 4, label: "1 compasso" },
  { beats: 8, label: "2 compassos" },
];
const PADS: { id: DjPad; label: string; key: string }[] = [
  { id: "bumbo", label: "Bumbo", key: "5" },
  { id: "caixa", label: "Caixa", key: "6" },
  { id: "chimbal", label: "Chimbal", key: "7" },
  { id: "aberto", label: "Chimbal aberto", key: "8" },
  { id: "aro", label: "Aro", key: "9" },
  { id: "ee", label: "Êêê", key: "0" },
  { id: "oo", label: "Ôôô", key: "-" },
  { id: "acorde", label: "Acorde", key: "=" },
];
const PAD_COLORS = ["#ff5fd2", "#ff8a3d", "#ffc23d", "#43c59e", "#6ec1ff", "#b36bff", "#ff6b9a", "#5be0d0"];
/** Falas prontas (voz do próprio aparelho). */
const CALLS = ["Solta o som, DJ!", "Mãos pro alto!", "Três, dois, um!", "Que resenha!"];
const CUE_KEYS = ["Z", "X", "C", "V"];
const CUE_COLORS = ["#ff5fd2", "#ffc23d", "#43c59e", "#b36bff"];
const DECK_COLOR = ["#ff5fd2", "#6ec1ff"] as const;
const DECK_NAME = ["A", "B"] as const;
const EQ_BANDS: { id: EqBand; label: string; short: string }[] = [
  { id: "high", label: "Agudo", short: "Agu." },
  { id: "mid", label: "Médio", short: "Méd." },
  { id: "low", label: "Grave", short: "Grave" },
];

const mmss = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, "0")}`;

/* ---------- carregar as músicas ---------- */

export function DjMode({ source, onExit, room }: { source: DjSource; onExit: () => void; room?: DjRoomLink }) {
  useTone("noite");
  const [mixer, setMixer] = useState<DjMixer | null>(null);
  const [pendingB, setPendingB] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    const m = new DjMixer(hostAudio());
    const [f0, f1] = source.files;
    const picks: [Pick, Pick] = [f0 ? { kind: "file", file: f0 } : { kind: "demo", id: "casa" }, f1 ? { kind: "file", file: f1 } : { kind: "demo", id: f0 ? "casa" : "baile" }];
    const label = (p: Pick) => (p.kind === "demo" ? DEMOS[p.id].name : p.file.name);
    (async () => {
      // O disco A primeiro (a mesa já abre); o B chega logo depois, sem segurar ninguém.
      try {
        const a = await loadPick(picks[0], (v) => alive && setProgress(v));
        if (!alive) return;
        m.load(0, a.buffer, a.bpm, a.offsetMs, a.name);
        setMixer(m);
      } catch {
        if (alive) setError("Não consegui abrir essa música. Tente outro arquivo (MP3, M4A ou WAV).");
        return;
      }
      setPendingB(label(picks[1]));
      try {
        const b = await loadPick(picks[1]);
        if (alive) m.load(1, b.buffer, b.bpm, b.offsetMs, b.name);
      } catch {
        /* o disco B fica vazio; dá para trocar a música nele */
      }
      if (alive) setPendingB(null);
    })();
    return () => {
      alive = false;
      m.dispose();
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
  if (!mixer)
    return (
      <div className="mx-auto grid max-w-[560px] justify-items-center gap-3 px-4 pt-14 text-center text-white" aria-live="polite">
        <p className="animate-spin text-[64px] [animation-duration:1.6s]">💿</p>
        <h1>Montando a mesa…</h1>
        <p className="text-white/70">{source.files.length ? "Ouvindo a música para achar as batidas" : "Criando a batida da casa"}</p>
        <div className="h-2 w-full max-w-[320px] overflow-hidden rounded-full bg-white/15">
          <div className="h-full bg-[var(--color-gema)] transition-[width]" style={{ width: `${Math.round(Math.max(0.08, progress) * 100)}%` }} />
        </div>
      </div>
    );
  return <DjBoard mixer={mixer} pendingB={pendingB} onExit={onExit} room={room} />;
}

/* ---------- a mesa ---------- */

type Float = { id: number; text: string; x: number };
type SetStats = { points: number; peak: number; onBeat: number; actions: number; drops: number; mixes: number };
const freshStats = (): SetStats => ({ points: 0, peak: 0, onBeat: 0, actions: 0, drops: 0, mixes: 0 });

function DjBoard({ mixer, pendingB, onExit, room }: { mixer: DjMixer; pendingB: string | null; onExit: () => void; room?: DjRoomLink }) {
  const [, force] = useReducer((x: number) => x + 1, 0);
  const [version, setVersion] = useState(0);
  const [act, setAct] = useState<0 | 1>(0);
  const [ended, setEnded] = useState(false);
  const [hype, setHype] = useState(0);
  const [points, setPoints] = useState(0);
  const [floats, setFloats] = useState<Float[]>([]);
  const [dropAt, setDropAt] = useState(-1e9);
  const [loading, setLoading] = useState<[string | null, string | null]>([null, null]);
  const [rec, setRec] = useState<{ on: boolean; since: number; url: string | null; blob: Blob | null }>({ on: false, since: 0, url: null, blob: null });
  const hypeRef = useRef(0);
  const statsRef = useRef<SetStats>(freshStats());
  const lastUse = useRef<Record<string, number>>({});
  const floatId = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const waves = useRef<(HTMLCanvasElement | null)[]>([null, null]);
  const crowdEls = useRef<(HTMLDivElement | null)[]>([]);
  const vinylEl = useRef<HTMLDivElement>(null);
  const angle = useRef(0);
  const touching = useRef<{ id: number; a: number; at: number; speed: number } | null>(null);
  const actRef = useRef(act);
  actRef.current = act;
  const [mixState, setMixState] = useState<"ok" | "torto" | null>(null);
  const [telao, setTelao] = useState(false);
  const crowdPose = useRef<{ y: number; tilt: number }[]>(CROWD.map(() => ({ y: 0, tilt: 0 })));
  const video = useRef<{ canvas: HTMLCanvasElement; imgs: (HTMLImageElement | null)[]; recorder: MediaRecorder; chunks: Blob[]; since: number } | null>(null);
  const [vid, setVid] = useState<{ on: boolean; url: string | null; blob: Blob | null }>({ on: false, url: null, blob: null });
  const hudRef = useRef({ points: 0, level: "", emoji: "", dropAt: -1e9 });

  const deckOf = (i: 0 | 1) => mixer.decks[i];
  const active = mixer.decks[act];

  const pop = useCallback((text: string) => {
    const id = ++floatId.current;
    setFloats((f) => [...f.slice(-5), { id, text, x: 15 + Math.random() * 70 }]);
    window.setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), 1100);
  }, []);

  useEffect(() => {
    for (const d of mixer.decks) {
      if (!d) continue;
      d.onEnd = () => {
        force();
        // A música acabou: o set continua (dá para soltar o outro disco ou trocar a música).
        if (!mixer.decks.some((x) => x?.playing)) pop(`💿 O disco ${DECK_NAME[d.index]} acabou: solte o outro!`);
      };
    }
  }, [mixer, version, pendingB, pop]);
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
      const lead = mixer.lead();
      const onBeat = !!lead?.playing && lead.msFromBeat() <= 80;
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
      if (label !== undefined || onBeat) pop(`${label ?? ""}${onBeat ? " Na batida!" : ""} +${gained}`.trim());
    },
    [mixer, pop],
  );

  /** Tocar/pausar. Se o outro disco já toca, este entra na próxima batida dele (sem atravessar). */
  const togglePlay = useCallback(
    (i: 0 | 1) => {
      const d = mixer.decks[i];
      if (!d) return;
      if (d.playing) d.pause();
      else {
        setEnded(false);
        const other = mixer.decks[1 - i];
        if (other?.playing) {
          const off = d.offsetMs / 1000;
          const from = Math.max(0, off + Math.round((d.position() - off) / d.beatSec) * d.beatSec);
          d.playAt(mixer.ac.currentTime + other.untilNext(1, 0.05), from);
          score(`play${i}`, 3, "▶");
        } else d.play();
      }
      force();
    },
    [mixer, score],
  );

  const sync = useCallback(
    (i: 0 | 1) => {
      const d = mixer.decks[i];
      const other = mixer.decks[1 - i];
      if (!d || !other) return;
      if (d.playing && other.playing) d.sync(other);
      else d.syncTempo(other);
      score(`sync${i}`, 5, "🔗 SYNC");
      force();
    },
    [mixer, score],
  );

  const cue = useCallback(
    (i: 0 | 1, k: number) => {
      const d = mixer.decks[i];
      if (!d) return;
      const r = d.cue(k);
      if (r === "jump") score(`cue${i}${k}`, 5, "📍");
      force();
    },
    [mixer, score],
  );

  const hit = useCallback(
    (id: Hit) => {
      let ok = false;
      if (id === "build")
        ok = mixer.build(() => {
          // Chegou o DROP: explosão de confete e a galera pula.
          setDropAt(performance.now());
          statsRef.current.drops++;
          hypeRef.current = Math.min(100, hypeRef.current + 30);
          score("drop!", 14, "DROP!!!");
        });
      else if (id === "eco") ok = mixer.echoOut();
      else ok = !!mixer.decks[actRef.current]?.stopFx(id);
      if (ok) score(id, id === "build" ? 6 : 8, HITS.find((f) => f.id === id)!.emoji);
    },
    [mixer, score],
  );
  const toggleFx = useCallback(
    (id: DjMasterFx) => {
      const on = !mixer.fxOn[id];
      mixer.setFx(id, on);
      if (on) score(id, 5, TOGGLES.find((t) => t.id === id)!.emoji);
      force();
    },
    [mixer, score],
  );
  const doSample = useCallback(
    (id: DjSample) => {
      mixer.sample(id);
      score(id, 4, SAMPLES.find((s) => s.id === id)!.emoji);
    },
    [mixer, score],
  );
  const rollOn = useCallback(
    (beats: number) => {
      mixer.decks[actRef.current]?.rollStart(beats);
      score(`roll${beats}`, 3, "🔁");
    },
    [mixer, score],
  );
  const rollOff = useCallback(() => {
    const d = mixer.decks[actRef.current];
    if (d && d.looping === null) d.rollStop();
  }, [mixer]);
  const loopToggle = (beats: number) => {
    const d = mixer.decks[act];
    if (!d) return;
    const was = d.looping === beats;
    d.loopToggle(beats);
    if (!was) score(`loop${beats}`, 4, "🔁");
    force();
  };

  const setX = useCallback(
    (x: number) => {
      mixer.cancelAutomix();
      mixer.setCrossfader(x);
      force();
    },
    [mixer],
  );
  const automix = useCallback((bars = 4) => {
    const to: 0 | 1 = mixer.xfade < 0.5 ? 1 : 0;
    const ok = mixer.automix(() => {
      statsRef.current.mixes++;
      hypeRef.current = Math.min(100, hypeRef.current + 20);
      score("mixou", 12, "🎚️ Mixou!");
      setAct(to);
      force();
    }, bars);
    if (ok) {
      score(bars >= 4 ? "automix" : "automix-rapido", 4, bars >= 4 ? "🎚️" : "⚡");
      setAct(to);
    } else pop("Toque um disco e tenha música no outro");
    force();
  }, [mixer, score, pop]);
  /** Corte seco: o som pula na hora para o outro disco. */
  const cutTo = useCallback(() => {
    const to: 0 | 1 = mixer.xfade < 0.5 ? 1 : 0;
    const ok = mixer.cut(() => {
      setAct(to);
      force();
    });
    if (ok) score("corte", 4, `✂️ Corte para o ${DECK_NAME[to]}`);
    else pop("Tenha música no outro disco");
    force();
  }, [mixer, score, pop]);

  const eqKill = (i: 0 | 1, band: EqBand) => {
    const d = mixer.decks[i];
    if (!d) return;
    const kill = d.eq[band] > -0.98;
    d.setEq(band, kill ? -1 : 0);
    if (kill) score(`kill${i}${band}`, 4, band === "low" ? "🫥 Sem grave" : "✂️");
    force();
  };

  // Trocar a música de um disco.
  const loadInto = async (i: 0 | 1, pick: Pick) => {
    setLoading((l) => (i === 0 ? [pick.kind === "demo" ? DEMOS[pick.id].name : pick.file.name, l[1]] : [l[0], pick.kind === "demo" ? DEMOS[pick.id].name : pick.file.name]));
    try {
      const r = await loadPick(pick);
      mixer.load(i, r.buffer, r.bpm, r.offsetMs, r.name);
      setVersion((v) => v + 1);
    } catch {
      pop("Não consegui abrir essa música");
    } finally {
      setLoading((l) => (i === 0 ? [null, l[1]] : [l[0], null]));
    }
  };

  const padFlash = useRef<(HTMLButtonElement | null)[]>([]);
  const hitPad = useCallback(
    (id: DjPad) => {
      mixer.pad(id);
      const el = padFlash.current[PADS.findIndex((x) => x.id === id)];
      el?.animate([{ filter: "brightness(1.8)", transform: "scale(.94)" }, { filter: "none", transform: "none" }], { duration: 180 });
      score(`pad-${id}`, 1);
    },
    [mixer, score],
  );
  const recordBeat = () => {
    if (mixer.padRecord()) pop("⏺ Toque os pads: 1 compasso!");
    else pop("Solte o som primeiro");
    force();
  };
  const say = (text: string) => {
    if (typeof speechSynthesis === "undefined") return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "pt-BR";
    u.rate = 1.05;
    u.pitch = 0.7;
    u.volume = 1;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
    score(`fala-${text}`, 4, "🗣️");
  };
  // Grito gravado no microfone: toque para gravar (até 4 s), toque de novo para parar.
  const [shoutRec, setShoutRec] = useState<number | null>(null);
  const shoutStop = useRef<(() => void) | null>(null);
  const recordShout = async (i: number) => {
    if (shoutRec !== null) {
      shoutStop.current?.();
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true } });
    } catch {
      pop("Sem acesso ao microfone");
      return;
    }
    const r = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    r.onstop = async () => {
      stream.getTracks().forEach((t) => t.stop());
      setShoutRec(null);
      shoutStop.current = null;
      try {
        const buf = await mixer.ac.decodeAudioData(await new Blob(chunks, { type: r.mimeType }).arrayBuffer());
        mixer.shouts[i] = trimSilence(mixer.ac, buf);
        pop("📣 Grito gravado!");
      } catch {
        pop("Não deu para gravar, tente de novo");
      }
      force();
    };
    const timer = window.setTimeout(() => r.state === "recording" && r.stop(), 4000);
    shoutStop.current = () => {
      window.clearTimeout(timer);
      if (r.state === "recording") r.stop();
    };
    r.start();
    setShoutRec(i);
  };

  // Teclado no computador.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
      const k = e.key.toUpperCase();
      const a = actRef.current;
      if (e.key === " ") {
        e.preventDefault();
        return togglePlay(a);
      }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        return setX(mixer.xfade + (e.key === "ArrowLeft" ? -0.1 : 0.1));
      }
      if (k === "N") return setAct((x) => (1 - x) as 0 | 1);
      if (k === "M") return automix(4);
      if (k === "B") return automix(1);
      if (e.key === "," || e.code === "Comma") return cutTo();
      if (k === "L") return sync(a);
      const ci = CUE_KEYS.indexOf(k);
      if (ci >= 0) return cue(a, ci);
      const roll = ROLLS.find((r) => r.key === k);
      if (roll) return rollOn(roll.beats);
      const h = HITS.find((f) => f.key === k);
      if (h) return hit(h.id);
      const tg = TOGGLES.find((f) => f.key === k);
      if (tg) return toggleFx(tg.id);
      const s = SAMPLES.find((x) => x.key === k);
      if (s) return doSample(s.id);
      const pd = PADS.find((x) => x.key === e.key);
      if (pd) hitPad(pd.id);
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
  }, [mixer, togglePlay, setX, automix, cutTo, sync, cue, rollOn, rollOff, hit, toggleFx, doSample, hitPad]);

  // Laço de cada quadro: discos girando, ondas, galera pulando, luzes e barras do som.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastUi = 0;
    let lastMixCheck = 0;
    let lastMixPop = 0;
    let scratchScore = 0;
    const freq = new Uint8Array(mixer.analyser.frequencyBinCount);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = performance.now();
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      const lead = mixer.lead();
      const playing = !!lead?.playing;
      const { beat, phase } = lead ? lead.beatAt() : { beat: 0, phase: 0 };
      const bounce = playing ? Math.pow(1 - phase, 2.2) : 0;
      // A empolgação baixa sozinha com o tempo: tem que manter a pista viva.
      hypeRef.current = Math.max(0, hypeRef.current - dt * (playing ? 2.2 : 6));
      // As duas músicas soando juntas: batidas juntas esquentam, atravessadas esfriam.
      const [A, B] = mixer.decks;
      if (t - lastMixCheck > 500) {
        lastMixCheck = t;
        const both = A?.playing && B?.playing && mixer.xfade > 0.15 && mixer.xfade < 0.85 && A.volume > 0.2 && B.volume > 0.2;
        if (both) {
          let d = Math.abs(A.beatAt().phase - B.beatAt().phase);
          d = Math.min(d, 1 - d);
          const sameTempo = Math.abs(A.liveBpm - B.liveBpm) < 0.6;
          const ok = sameTempo && d < 0.05;
          setMixState(ok ? "ok" : "torto");
          if (ok) {
            hypeRef.current = Math.min(100, hypeRef.current + 0.9);
            statsRef.current.points += 2;
            setPoints(statsRef.current.points);
          } else hypeRef.current = Math.max(0, hypeRef.current - 2.5);
          if (t - lastMixPop > 4000) {
            lastMixPop = t;
            pop(ok ? "🤝 Batidas juntas!" : "🚂 Atravessou! Aperte SYNC");
          }
        } else setMixState(null);
      }
      const h = hypeRef.current;
      // Disco do deck escolhido.
      const deck = mixer.decks[actRef.current];
      const tc = touching.current;
      if (tc && deck) {
        if (t - tc.at > 60) {
          tc.speed *= 0.5;
          deck.scratchMove(Math.abs(tc.speed) < 0.06 ? 0 : tc.speed);
        }
        scratchScore += dt * Math.min(3, Math.abs(tc.speed));
        if (scratchScore > 0.8) {
          scratchScore = 0;
          score("scratch", 3, "💿");
        }
      } else if (deck?.playing) angle.current += dt * 3.49 * deck.tempo;
      if (vinylEl.current) vinylEl.current.style.transform = `rotate(${angle.current}rad)`;
      // Galera.
      const amp = 3 + (h / 100) * 26;
      crowdEls.current.forEach((el, i) => {
        if (!el) return;
        const off = (i % 2) * 0.5;
        const b = playing ? Math.pow(1 - ((phase + off * (h > 50 ? 1 : 0)) % 1), 2.2) : 0;
        const tilt = h > 50 ? Math.sin((beat + i) * Math.PI) * (h / 10) : 0;
        el.style.transform = `translateY(${-b * amp}px) rotate(${tilt}deg)`;
        crowdPose.current[i] = { y: -b * amp, tilt };
      });
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const fit = (cv: HTMLCanvasElement) => {
        const W = Math.round(cv.clientWidth * dpr);
        const H = Math.round(cv.clientHeight * dpr);
        if (cv.width !== W || cv.height !== H) {
          cv.width = W;
          cv.height = H;
        }
        return [W, H] as const;
      };
      // Ondas de cada disco: a música passando, com as batidas e as marcações.
      for (const i of [0, 1] as const) {
        const cv = waves.current[i];
        const d = mixer.decks[i];
        const ctx = cv?.getContext("2d");
        if (!cv || !ctx) continue;
        const [W, H] = fit(cv);
        ctx.fillStyle = "#0b0d1c";
        ctx.fillRect(0, 0, W, H);
        if (!d) continue;
        const pos = d.position();
        const span = 3; // segundos de cada lado
        const pxPerSec = W / (span * 2);
        const color = DECK_COLOR[i];
        // Batidas e compassos.
        const first = Math.ceil(d.beatAt(pos - span).beat);
        const lastB = Math.floor(d.beatAt(pos + span).beat);
        for (let b = first; b <= lastB; b++) {
          const s = (b * d.beatSec * 1000 + d.offsetMs) / 1000;
          const x = W / 2 + (s - pos) * pxPerSec;
          ctx.fillStyle = b % 4 === 0 ? "rgba(255,255,255,.35)" : "rgba(255,255,255,.1)";
          ctx.fillRect(x, 0, b % 4 === 0 ? 2 * dpr : dpr, H);
        }
        ctx.fillStyle = color;
        const step = Math.max(1, Math.round(dpr));
        for (let x = 0; x < W; x += step * 2) {
          const s = pos + (x - W / 2) / pxPerSec;
          if (s < 0 || s > d.durationSec) continue;
          const v = d.peaks[Math.floor(s * 100)] ?? 0;
          const hh = Math.max(dpr, v * H * 0.9);
          ctx.globalAlpha = x < W / 2 ? 0.45 : 0.95;
          ctx.fillRect(x, (H - hh) / 2, step * 1.4, hh);
        }
        ctx.globalAlpha = 1;
        d.cues.forEach((c, k) => {
          if (c === null || c === undefined) return;
          const x = W / 2 + (c - pos) * pxPerSec;
          if (x < -10 || x > W + 10) return;
          ctx.fillStyle = CUE_COLORS[k]!;
          ctx.fillRect(x - dpr, 0, 2 * dpr, H);
          ctx.beginPath();
          ctx.moveTo(x - 6 * dpr, 0);
          ctx.lineTo(x + 6 * dpr, 0);
          ctx.lineTo(x, 8 * dpr);
          ctx.fill();
        });
        ctx.fillStyle = "#fff";
        ctx.fillRect(W / 2 - dpr, 0, 2 * dpr, H);
      }
      // Pista: barras do som e luzes.
      const cv = canvas.current;
      const ctx = cv?.getContext("2d");
      if (cv && ctx) {
        const [W, H] = fit(cv);
        const drop = t - dropAtRef.current < 4000;
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, drop ? "#2a0640" : "#070b1a");
        g.addColorStop(1, drop ? "#5c0d4f" : "#12183a");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        // Clarão na batida (mais forte com a pista quente).
        ctx.fillStyle = `rgba(255,95,210,${bounce * (0.05 + (h / 100) * 0.25) + (drop ? bounce * 0.2 : 0)})`;
        ctx.fillRect(0, 0, W, H);
        mixer.analyser.getByteFrequencyData(freq);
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
          ctx.fillStyle = on && playing ? c : "rgba(255,255,255,0.15)";
          ctx.fill();
          if (on && playing && h > 25) {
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
      // Vídeo do set: pista, galera e placar num quadro só (o que vai para o arquivo).
      const vr = video.current;
      if (vr && cv) {
        const vc = vr.canvas;
        const g2 = vc.getContext("2d")!;
        const VW = vc.width;
        const VH = vc.height;
        g2.drawImage(cv, 0, 0, VW, VH);
        const n = CROWD.length;
        const size = VH * 0.2;
        vr.imgs.forEach((img, i) => {
          if (!img) return;
          const pose = crowdPose.current[i]!;
          const x = ((i + 0.5) / n) * VW;
          g2.save();
          g2.translate(x, VH - size / 2 - 10 + pose.y * (VH / 250));
          g2.rotate((pose.tilt * Math.PI) / 180);
          g2.drawImage(img, -size / 2, -size / 2, size, size);
          g2.restore();
        });
        const hud = hudRef.current;
        g2.fillStyle = "#fff";
        g2.font = "900 34px system-ui, sans-serif";
        g2.textAlign = "left";
        g2.fillText("🎧 DJ no DeResenha", 28, 56);
        g2.font = "700 24px system-ui, sans-serif";
        g2.fillText(`${hud.emoji} ${hud.level}`, 28, 92);
        g2.textAlign = "right";
        g2.font = "900 44px system-ui, sans-serif";
        g2.fillText(hud.points.toLocaleString("pt-BR"), VW - 28, 60);
        g2.font = "700 20px system-ui, sans-serif";
        g2.fillText("pontos de pista", VW - 28, 88);
        if (t - hud.dropAt < 2500) {
          g2.textAlign = "center";
          g2.font = `900 ${Math.round(VH * 0.18)}px system-ui, sans-serif`;
          g2.fillStyle = "#b0237f";
          g2.fillText("DROP!!!", VW / 2 + 4, VH * 0.42 + 6);
          g2.fillStyle = "#fff";
          g2.fillText("DROP!!!", VW / 2, VH * 0.42);
        }
      }
      if (t - lastUi > 200) {
        lastUi = t;
        setHype(Math.round(hypeRef.current));
        statsRef.current.peak = Math.max(statsRef.current.peak, hypeRef.current);
        force();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [mixer, score, pop]);

  // Disco: girar com o dedo faz scratch (velocidade e sentido da mão).
  const vinylAngle = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
  };
  const onVinylDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!active?.playing) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    touching.current = { id: e.pointerId, a: vinylAngle(e), at: performance.now(), speed: 0 };
    active.scratchStart();
  };
  const onVinylMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const tc = touching.current;
    if (!tc || tc.id !== e.pointerId || !active) return;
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
    active.scratchMove(tc.speed);
  };
  const onVinylUp = () => {
    if (!touching.current) return;
    touching.current = null;
    for (const d of mixer.decks) d?.scratchEnd();
  };

  // Pad de efeitos: para os lados é o filtro, para cima é o eco. Soltou, volta ao normal.
  const [pad, setPad] = useState<{ x: number; y: number } | null>(null);
  const padMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
    setPad({ x, y });
    mixer.setFilter(x * 2 - 1);
    mixer.setEcho(1 - y);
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
    mixer.setFilter(0);
    mixer.setEcho(0);
  };

  const toggleRec = async () => {
    if (!rec.on) {
      if (rec.url) URL.revokeObjectURL(rec.url);
      if (mixer.recordStart()) setRec({ on: true, since: performance.now(), url: null, blob: null });
      if (!mixer.decks.some((d) => d?.playing)) togglePlay(act);
      return;
    }
    const blob = await mixer.recordStop();
    setRec({ on: false, since: 0, url: blob ? URL.createObjectURL(blob) : null, blob });
  };
  const ext = rec.blob?.type.includes("mp4") ? "m4a" : rec.blob?.type.includes("ogg") ? "ogg" : "webm";
  const fileName = `set-deresenha.${ext}`;
  const share = async () => {
    if (!rec.blob) return;
    const file = new File([rec.blob], fileName, { type: rec.blob.type });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Meu set no DeResenha" }).catch(() => {});
  };
  /** Foto de cada boneco (SVG com as cores já resolvidas), para desenhar no vídeo. */
  const crowdImages = () =>
    crowdEls.current.map((el) => {
      const svg = el?.querySelector("svg");
      if (!svg || !el?.offsetParent) return null;
      const clone = svg.cloneNode(true) as SVGSVGElement;
      const src = [svg, ...svg.querySelectorAll("*")];
      const dst = [clone, ...clone.querySelectorAll("*")];
      src.forEach((node, k) => {
        const cs = getComputedStyle(node as Element);
        const d = dst[k] as SVGElement;
        if (cs.fill && cs.fill !== "none") d.setAttribute("fill", cs.fill);
        if (cs.stroke && cs.stroke !== "none") d.setAttribute("stroke", cs.stroke);
      });
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clone.outerHTML)}`;
      return img;
    });
  const toggleVideo = () => {
    const v = video.current;
    if (v) {
      v.recorder.stop();
      return;
    }
    const vc = document.createElement("canvas");
    vc.width = 1280;
    vc.height = 720;
    if (typeof vc.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      pop("Este aparelho não grava vídeo");
      return;
    }
    const stream = new MediaStream([...vc.captureStream(30).getVideoTracks(), ...mixer.outputStream().getAudioTracks()]);
    const types = ["video/mp4;codecs=avc1,mp4a", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
    const type = types.find((m) => MediaRecorder.isTypeSupported(m));
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 3_000_000 } : undefined);
    } catch {
      pop("Este aparelho não grava vídeo");
      return;
    }
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      video.current = null;
      stream.getVideoTracks().forEach((t) => t.stop());
      const blob = chunks.length ? new Blob(chunks, { type: recorder.mimeType || "video/webm" }) : null;
      setVid((old) => {
        if (old.url) URL.revokeObjectURL(old.url);
        return { on: false, url: blob ? URL.createObjectURL(blob) : null, blob };
      });
    };
    video.current = { canvas: vc, imgs: crowdImages(), recorder, chunks, since: performance.now() };
    recorder.start(500);
    setVid((old) => ({ ...old, on: true }));
    if (!mixer.decks.some((d) => d?.playing)) togglePlay(act);
  };
  const vidUrl = useRef<string | null>(null);
  vidUrl.current = vid.url;
  useEffect(
    () => () => {
      video.current?.recorder.stop();
      if (vidUrl.current) URL.revokeObjectURL(vidUrl.current);
    },
    [],
  );
  const vidExt = vid.blob?.type.includes("mp4") ? "mp4" : "webm";
  const shareVideo = async () => {
    if (!vid.blob) return;
    const file = new File([vid.blob], `set-deresenha.${vidExt}`, { type: vid.blob.type });
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: "Meu set no DeResenha" }).catch(() => {});
  };
  // Telão: só a pista na tela inteira (para espelhar na TV); o teclado continua mixando.
  const pistaEl = useRef<HTMLDivElement>(null);
  const openTelao = () => {
    setTelao(true);
    void document.documentElement.requestFullscreen?.().catch(() => {});
  };
  const closeTelao = useCallback(() => {
    setTelao(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, []);
  useEffect(() => {
    if (!telao) return;
    const onFs = () => !document.fullscreenElement && setTelao(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeTelao();
    document.addEventListener("fullscreenchange", onFs);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      window.removeEventListener("keydown", onKey);
    };
  }, [telao, closeTelao]);

  const finish = async () => {
    if (room) return room.onFinish();
    if (video.current) video.current.recorder.stop();
    for (const d of mixer.decks) d?.pause();
    if (rec.on) await toggleRec();
    setEnded(true);
  };

  // Batalha de DJ: o placar da mesa vai para a sala a cada segundo...
  const roomRef = useRef(room);
  roomRef.current = room;
  useEffect(() => {
    if (!room) return;
    const id = window.setInterval(() => {
      const st = statsRef.current;
      roomRef.current?.onLive({ points: st.points, peak: Math.round(st.peak), drops: st.drops, mixes: st.mixes, onBeat: st.actions ? Math.round((st.onBeat / st.actions) * 100) : 0 });
    }, 1000);
    return () => window.clearInterval(id);
  }, [!!room]); // eslint-disable-line react-hooks/exhaustive-deps
  // ...e o que a galera manda esquenta (ou esfria) a pista.
  const seenCrowd = useRef(room?.crowd ?? { fire: 0, tomato: 0, drop: 0 });
  const crowdNow = room?.crowd;
  useEffect(() => {
    if (!crowdNow) return;
    const old = seenCrowd.current;
    seenCrowd.current = crowdNow;
    const fire = crowdNow.fire - old.fire;
    const tomato = crowdNow.tomato - old.tomato;
    const drop = crowdNow.drop - old.drop;
    if (fire > 0) {
      hypeRef.current = Math.min(100, hypeRef.current + fire * 2);
      pop(`🔥 x${fire} da galera`);
    }
    if (tomato > 0) {
      hypeRef.current = Math.max(0, hypeRef.current - tomato * 3);
      pop(`🍅 x${tomato}! Capricha!`);
    }
    if (drop > 0) pop("🙌 A galera quer DROP! (Q)");
  }, [crowdNow?.fire, crowdNow?.tomato, crowdNow?.drop]); // eslint-disable-line react-hooks/exhaustive-deps

  const level = levelOf(hype);
  hudRef.current = { points, level: level.name, emoji: level.emoji, dropAt };
  const dropping = performance.now() - dropAt < 2500;
  const mood: Mood = dropping ? "wow" : mixState === "torto" ? "sus" : hype >= 25 ? "happy" : "neutral";
  const confetti = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ i, x: Math.random() * 100, d: Math.random() * 0.6, e: ["🎉", "✨", "🔥", "💥", "🎊"][i % 5]! })), [dropAt]);
  const st = statsRef.current;
  const anyPlaying = mixer.decks.some((d) => d?.playing);
  const lead = mixer.lead();
  const auto = mixer.automixing;
  const xTarget = mixer.xfade < 0.5 ? 1 : 0;

  if (ended) {
    return (
      <div className="mx-auto grid max-w-[560px] gap-4 px-4 pt-4 pb-10 text-center text-white">
        <p className="text-[56px]">🎧</p>
        <h1>Fim do set!</h1>
        <p className="num text-[48px] leading-none">{st.points.toLocaleString("pt-BR")}</p>
        <p className="text-white/70">pontos de pista</p>
        <div className="grid grid-cols-2 gap-2 text-[14px] sm:grid-cols-4">
          <Stat big={levelOf(st.peak).emoji} title={levelOf(st.peak).name} sub="auge da pista" />
          <Stat big={`${st.actions ? Math.round((st.onBeat / st.actions) * 100) : 0}%`} title="na batida" sub={`${st.actions} jogadas`} />
          <Stat big={String(st.drops)} title={st.drops === 1 ? "DROP" : "DROPs"} sub="explodidos" />
          <Stat big={String(st.mixes)} title={st.mixes === 1 ? "mixagem" : "mixagens"} sub="de uma para outra" />
        </div>
        {rec.url && <RecordingCard url={rec.url} fileName={fileName} onShare={share} canShare={!!rec.blob} />}
        <button
          className="btn btn-gema"
          onClick={() => {
            statsRef.current = freshStats();
            hypeRef.current = 0;
            setPoints(0);
            setEnded(false);
            const d = mixer.decks[act];
            if (d) {
              d.seek(0, false);
              togglePlay(act);
            }
          }}
        >
          Tocar de novo
        </button>
        <button className="btn btn-ghost" onClick={onExit}>
          Sair da mesa
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[1240px] gap-3 px-3 pt-1 pb-10 text-white lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-6 lg:px-4">
      {/* Esquerda: pista, discos e mixer. */}
      <div className="grid content-start gap-3">
        {room?.top}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-[17px] font-extrabold">🎧 Mesa de DJ</p>
            <p className="text-[13px] text-white/55">
              {lead ? `${Math.round(lead.liveBpm)} bpm · tocando ${lead.name}` : "Solte o som"}
            </p>
          </div>
          <div className="text-right">
            <p className="num text-[26px] leading-none">{points.toLocaleString("pt-BR")}</p>
            <p className="text-[13px] text-white/55">pontos de pista</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button className="h-10 rounded-full bg-white/10 text-[14px] font-bold" onClick={openTelao} title="Só a pista na tela inteira, para espelhar na TV">
            📺 Modo telão
          </button>
          <button
            className={`h-10 rounded-full text-[14px] font-bold disabled:opacity-40 ${vid.on ? "animate-pulse bg-[#ff3b3b] text-white" : "bg-white/10"}`}
            disabled={!!room}
            onClick={toggleVideo}
            title="Grava um vídeo da pista com o som do set"
          >
            {vid.on ? `■ Parar vídeo · ${mmss((performance.now() - (video.current?.since ?? performance.now())) / 1000)}` : "🎬 Gravar vídeo"}
          </button>
        </div>
        {vid.url && !vid.on && (
          <div className="grid gap-2 rounded-[20px] border-2 border-white/15 bg-white/5 p-3">
            <p className="font-bold">🎬 Vídeo do seu set</p>
            <video src={vid.url} controls playsInline className="w-full rounded-[12px]" />
            <div className="grid grid-cols-2 gap-2">
              <a className="btn btn-ghost" href={vid.url} download={`set-deresenha.${vidExt}`}>
                Baixar
              </a>
              {typeof navigator !== "undefined" && typeof navigator.canShare === "function" ? (
                <button className="btn btn-ghost" onClick={() => void shareVideo()}>
                  Compartilhar
                </button>
              ) : null}
            </div>
          </div>
        )}
        <div
          ref={pistaEl}
          className={telao ? "fixed inset-0 z-[80] overflow-hidden bg-black" : "relative h-[170px] overflow-hidden rounded-[24px] border-2 border-white/10 lg:h-[250px]"}
        >
          {telao && (
            <>
              <div className="pointer-events-none absolute top-4 left-5 z-10 text-white drop-shadow-[0_2px_0_rgba(0,0,0,.6)]">
                <p className="font-display text-[clamp(20px,3vw,40px)] font-black">🎧 {lead?.name ?? "Mesa de DJ"}</p>
                <p className="text-[clamp(14px,2vw,26px)] font-bold">
                  {level.emoji} {level.name} · {lead ? `${Math.round(lead.liveBpm)} bpm` : ""}
                </p>
              </div>
              <div className="pointer-events-none absolute top-4 right-5 z-10 text-right text-white drop-shadow-[0_2px_0_rgba(0,0,0,.6)]">
                <p className="num text-[clamp(28px,5vw,64px)] leading-none">{points.toLocaleString("pt-BR")}</p>
                <p className="text-[clamp(12px,1.6vw,20px)] font-bold">pontos de pista</p>
              </div>
              <button className="absolute right-4 bottom-4 z-20 rounded-full bg-black/50 px-4 py-2 text-[14px] font-bold text-white/80" onClick={closeTelao}>
                Sair do telão
              </button>
            </>
          )}
          <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden="true" />
          <div className="absolute inset-x-0 bottom-1 flex items-end justify-around px-2" aria-hidden="true">
            {CROWD.map((c, i) => (
              <div key={i} ref={(el) => void (crowdEls.current[i] = el)} className={i >= 7 ? "hidden sm:block" : ""}>
                <Piece kind={c.kind} accessory={c.accessory} mood={mood} size={telao ? Math.round(Math.min(i % 3 === 1 ? 130 : 110, window.innerWidth / (i % 3 === 1 ? 10 : 12))) : i % 3 === 1 ? 42 : 36} />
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
                className="pointer-events-none absolute inset-x-0 top-[18%] text-center font-display text-[54px] font-black text-white drop-shadow-[0_4px_0_#b0237f] lg:text-[76px]"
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
                animate={{ y: 300, rotate: 360 }}
                transition={{ duration: 1.8, delay: c.d, ease: "easeIn" }}
              >
                {c.e}
              </motion.span>
            ))}
          {floats.map((f) => (
            <motion.p
              key={f.id}
              className="pointer-events-none absolute top-[38%] font-display text-[18px] font-black whitespace-nowrap text-[var(--color-gema)] drop-shadow-[0_2px_0_rgba(0,0,0,.6)]"
              style={{ left: `${f.x}%`, translateX: "-50%" }}
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: -40, opacity: 1 }}
              transition={{ duration: 0.9 }}
            >
              {f.text}
            </motion.p>
          ))}
          {!anyPlaying && (
            <button className="absolute inset-0 grid place-items-center bg-black/45" onClick={() => togglePlay(act)}>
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
            <span className={mixState === "ok" ? "text-[#43c59e]" : mixState === "torto" ? "text-[#ff6b6b]" : "text-white/55"}>
              {mixState === "ok" ? "🤝 batidas juntas" : mixState === "torto" ? "🚂 atravessando" : `${hype}%`}
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-gradient-to-r from-[#6ec1ff] via-[#ffc23d] to-[#ff5fd2] transition-[width] duration-200" style={{ width: `${hype}%` }} />
          </div>
        </div>

        {/* Os dois discos. */}
        <div className="grid grid-cols-2 gap-2 lg:gap-3">
          {([0, 1] as const).map((i) => (
            <DeckPanel
              key={i}
              index={i}
              deck={deckOf(i)}
              selected={act === i}
              loading={loading[i] ?? (i === 1 ? pendingB : null)}
              onSelect={() => setAct(i)}
              canvasRef={(el) => void (waves.current[i] = el)}
              onPlay={() => togglePlay(i)}
              onSync={() => sync(i)}
              onCue={(k) => cue(i, k)}
              onClearCues={() => {
                deckOf(i)?.cues.fill(null);
                force();
              }}
              onEq={(band, v) => {
                deckOf(i)?.setEq(band, v);
                force();
              }}
              onKill={(band) => eqKill(i, band)}
              onVolume={(v) => {
                deckOf(i)?.setVolume(v);
                force();
              }}
              onTempo={(v) => {
                deckOf(i)?.setTempo(v);
                force();
              }}
              onKey={(k) => {
                deckOf(i)?.setKey(k);
                if (k !== 0) score(`tom${i}`, 3, "🎼");
                force();
              }}
              onSeek={(f) => {
                const d = deckOf(i);
                if (d) d.seek(f * d.durationSec);
                force();
              }}
              onLoad={(p) => void loadInto(i, p)}
            />
          ))}
        </div>

        {/* Crossfader e mixagem automática. */}
        <div className="grid gap-2 rounded-[20px] border-2 border-white/10 bg-white/5 p-3">
          <div className="flex items-center gap-3">
            <span className="font-display text-[18px] font-black" style={{ color: DECK_COLOR[0] }}>
              A
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(mixer.xfade * 100)}
              onChange={(e) => setX(Number(e.target.value) / 100)}
              onDoubleClick={() => setX(0.5)}
              aria-label="Crossfader: para a esquerda só o disco A, para a direita só o disco B"
              className="dj-xfader w-full accent-white"
            />
            <span className="font-display text-[18px] font-black" style={{ color: DECK_COLOR[1] }}>
              B
            </span>
          </div>
          <button
            className="min-h-12 rounded-[16px] border-b-4 border-[#2f8f72] bg-[#43c59e] px-3 font-display text-[16px] font-black text-black/75 select-none active:translate-y-[2px] active:border-b-2 disabled:opacity-60"
            onClick={() => automix(4)}
            disabled={!!auto}
            title="A outra música entra no compasso, no mesmo andamento, e o crossfader passa sozinho em 4 compassos, trocando os graves no meio"
          >
            {auto ? `🎚️ Passando para o ${DECK_NAME[1 - auto.from]}… ${Math.round(auto.progress * 100)}%` : `🎚️ Passar para o ${DECK_NAME[xTarget]} como DJ`}
            <span className="ml-1 hidden text-[11px] text-black/45 lg:inline">M</span>
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              className="min-h-11 rounded-[14px] border-b-4 border-[#b08a1d] bg-[var(--color-gema)] px-2 font-display text-[15px] font-black text-black/75 select-none active:translate-y-[2px] active:border-b-2 disabled:opacity-60"
              onClick={() => automix(1)}
              disabled={!!auto}
              title="Mesma passagem, mas em 1 compasso só: a outra música entra já na próxima batida"
            >
              ⚡ Passar rápido
              <span className="ml-1 hidden text-[11px] text-black/45 lg:inline">B</span>
            </button>
            <button
              className="min-h-11 rounded-[14px] border-b-4 border-[#a8325a] bg-[var(--color-chiclete)] px-2 font-display text-[15px] font-black text-black/75 select-none active:translate-y-[2px] active:border-b-2"
              onClick={cutTo}
              title="O som pula na hora para o outro disco. O de antes segue tocando mudo, para cortar de volta"
            >
              ✂️ Corte seco
              <span className="ml-1 hidden text-[11px] text-black/45 lg:inline">,</span>
            </button>
          </div>
        </div>
        <p className="hidden text-[13px] leading-relaxed text-white/45 lg:block">
          Teclado: Espaço toca/pausa o disco escolhido · N troca de disco · L SYNC · Z X C V marcações · segure 1 2 3 4 para os loops · Q W E R efeitos · T Y U I O ligam efeitos · A a K sons · 5 a = bateria · ← → crossfader · M passa para o outro disco devagar (4 compassos) · B passa rápido (1 compasso) · vírgula corta na hora. Na batida vale o dobro; repetir o mesmo cansa a galera; duas músicas atravessadas esfriam a pista.
        </p>
      </div>

      {/* Direita: o disco nas mãos e os efeitos. */}
      <div className="grid content-start gap-3">
        <div className="grid grid-cols-2 gap-1 rounded-full bg-white/10 p-1" role="tablist" aria-label="Disco nas mãos">
          {([0, 1] as const).map((i) => (
            <button
              key={i}
              role="tab"
              aria-selected={act === i}
              className={`rounded-full py-2 font-display text-[15px] font-black ${act === i ? "text-black" : "text-white/70"}`}
              style={act === i ? { background: DECK_COLOR[i] } : undefined}
              onClick={() => setAct(i)}
            >
              Disco {DECK_NAME[i]}
              <span className="ml-1 hidden text-[11px] opacity-60 lg:inline">N</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {/* Disco. */}
          <div className="grid justify-items-center gap-1">
            <div
              className="relative aspect-square w-full max-w-[220px] touch-none rounded-full bg-[#111] select-none"
              style={{ boxShadow: `0 0 0 6px ${DECK_COLOR[act]}55, 0 10px 30px rgba(0,0,0,.5)` }}
              onPointerDown={onVinylDown}
              onPointerMove={onVinylMove}
              onPointerUp={onVinylUp}
              onPointerCancel={onVinylUp}
              role="slider"
              aria-label={`Disco ${DECK_NAME[act]}: gire com o dedo para fazer scratch`}
              aria-valuenow={Math.round(active?.position() ?? 0)}
            >
              <div ref={vinylEl} className="absolute inset-0 rounded-full" style={{ background: "repeating-radial-gradient(circle at center, #1b1b22 0 2px, #0d0d12 2px 4px)" }}>
                <div className="absolute inset-[34%] grid place-items-center rounded-full text-[15px] font-black text-black/70" style={{ background: `linear-gradient(135deg, ${DECK_COLOR[act]}, #ffc23d)` }}>
                  {DECK_NAME[act]}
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

        <Section title={`Loop no disco ${DECK_NAME[act]} (segure ou deixe ligado)`}>
          <div className="grid grid-cols-4 gap-2">
            {ROLLS.map((r) => (
              <button
                key={r.beats}
                className="h-12 touch-none rounded-[16px] border-b-4 border-[#3e97da] bg-[#6ec1ff] font-display text-[22px] font-black text-black/70 select-none active:translate-y-[2px] active:border-b-2"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  rollOn(r.beats);
                }}
                onPointerUp={rollOff}
                onPointerCancel={rollOff}
                onContextMenu={(e) => e.preventDefault()}
                aria-label={`Loop de ${r.label} batida enquanto segura`}
              >
                {r.label}
                <span className="ml-1 hidden text-[11px] text-black/45 lg:inline">{r.key}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {LOOPS.map((l) => {
              const on = active?.looping === l.beats;
              return (
                <button
                  key={l.beats}
                  className={`h-11 rounded-[14px] border-2 font-bold select-none ${on ? "animate-pulse border-[#6ec1ff] bg-[#6ec1ff] text-black" : "border-[#6ec1ff]/60 text-[#9ed6ff]"}`}
                  aria-pressed={on}
                  onClick={() => loopToggle(l.beats)}
                >
                  🔁 {l.label}
                </button>
              );
            })}
          </div>
        </Section>

        <Section title="Efeitos">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {HITS.map((f) => (
              <button
                key={f.id}
                title={f.hint}
                className={`min-h-14 rounded-[16px] border-b-4 px-2 py-2 font-display text-[15px] leading-tight font-black select-none active:translate-y-[2px] active:border-b-2 ${f.id === "build" ? "border-[#b0237f] bg-[#ff5fd2] text-white" : "border-[#7a3fc4] bg-[#b36bff] text-white"}`}
                onClick={() => hit(f.id)}
              >
                {f.emoji} {f.label}
                <span className="ml-1 hidden text-[11px] text-white/60 lg:inline">{f.key}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {TOGGLES.map((f) => {
              const on = mixer.fxOn[f.id];
              return (
                <button
                  key={f.id}
                  title={f.hint}
                  aria-pressed={on}
                  className={`grid min-h-14 place-items-center rounded-[16px] border-2 px-1 py-1.5 text-[13px] leading-tight font-bold select-none ${on ? "border-[#b36bff] bg-[#b36bff] text-white shadow-[0_0_18px_#b36bff]" : "border-[#b36bff]/50 text-white/80"}`}
                  onClick={() => toggleFx(f.id)}
                >
                  <span className="text-[20px] leading-none">{f.emoji}</span>
                  <span>
                    {f.label}
                    <span className="ml-1 hidden text-[10px] opacity-60 lg:inline">{f.key}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </Section>

        <Section title="Sons">
          <div className="grid grid-cols-4 gap-2">
            {SAMPLES.map((s) => (
              <button
                key={s.id}
                className="grid h-16 place-items-center rounded-[16px] border-b-4 border-[#d99a12] bg-[#ffc23d] text-black/75 select-none active:translate-y-[2px] active:border-b-2"
                onPointerDown={(e) => {
                  e.preventDefault();
                  doSample(s.id);
                }}
              >
                <span className="text-[22px] leading-none">{s.emoji}</span>
                <span className="text-[12px] font-bold">
                  {s.label}
                  <span className="ml-1 hidden text-black/45 lg:inline">{s.key}</span>
                </span>
              </button>
            ))}
          </div>
        </Section>

        <Section title="Bateria (cai sempre no ritmo)">
          <div className="grid grid-cols-4 gap-2">
            {PADS.map((pd, k) => (
              <button
                key={pd.id}
                ref={(el) => void (padFlash.current[k] = el)}
                className="grid h-16 touch-none place-items-center rounded-[14px] text-[13px] leading-tight font-black text-black/75 select-none"
                style={{ background: PAD_COLORS[k], boxShadow: `inset 0 -4px 0 rgba(0,0,0,.25)` }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  hitPad(pd.id);
                }}
                onContextMenu={(e) => e.preventDefault()}
              >
                {pd.label}
                <span className="hidden text-[10px] text-black/45 lg:inline">{pd.key}</span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2">
            {mixer.padRec ? (
              <div className="relative grid h-11 place-items-center overflow-hidden rounded-[14px] border-2 border-[#ff3b3b] font-bold">
                <div className="absolute inset-y-0 left-0 bg-[#ff3b3b]/40" style={{ width: `${Math.round((mixer.padRecProgress() ?? 0) * 100)}%` }} />
                <span className="relative">⏺ Gravando… {mixer.padRec.events.length} toques</span>
              </div>
            ) : (
              <button className="h-11 rounded-[14px] border-2 border-white/25 font-bold" onClick={recordBeat}>
                {mixer.padLoop.length ? `🔁 Batida tocando (${mixer.padLoop.length}) · gravar outra` : "⏺ Gravar batida (1 compasso)"}
              </button>
            )}
            <button
              className="h-11 rounded-[14px] bg-white/10 px-3 font-bold disabled:opacity-40"
              disabled={!mixer.padLoop.length && !mixer.padRec}
              onClick={() => {
                mixer.padClear();
                force();
              }}
              aria-label="Apagar a batida gravada"
            >
              🗑️
            </button>
          </div>
        </Section>

        <Section title="Falas e gritos">
          <div className="grid grid-cols-2 gap-2">
            {CALLS.map((c) => (
              <button key={c} className="min-h-11 rounded-[14px] bg-white/10 px-2 py-1.5 text-[13px] font-bold" onClick={() => say(c)}>
                🗣️ {c}
              </button>
            ))}
            {[0, 1].map((i) => {
              const has = !!mixer.shouts[i];
              const recording = shoutRec === i;
              return (
                <div key={i} className="grid grid-cols-[1fr_auto] gap-1">
                  <button
                    className={`min-h-11 rounded-[14px] px-2 text-[13px] font-bold ${recording ? "animate-pulse bg-[#ff3b3b] text-white" : has ? "bg-[#ffc23d] text-black/80" : "border-2 border-dashed border-white/30"}`}
                    onClick={() => (has && !recording ? (mixer.playShout(i), score(`grito${i}`, 5, "📣")) : void recordShout(i))}
                  >
                    {recording ? "● Gravando… toque para parar" : has ? `📣 Seu grito ${i + 1}` : `🎙️ Gravar grito ${i + 1}`}
                  </button>
                  {has && !recording && (
                    <button className="rounded-[14px] bg-white/10 px-2 text-[13px]" onClick={() => void recordShout(i)} aria-label={`Regravar o grito ${i + 1}`}>
                      ↺
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-[12px] text-white/45">As falas usam a voz do aparelho e não entram na gravação; os gritos entram (e pegam eco e filtro).</p>
        </Section>

        <div className="grid grid-cols-2 gap-2">
          <button
            className={`grid h-14 place-items-center rounded-full px-3 font-bold disabled:opacity-40 ${rec.on ? "animate-pulse bg-[#ff3b3b] text-white" : "bg-white/15 text-white"}`}
            disabled={!!room}
            title={room ? "Na batalha, grave pelo modo sozinho" : undefined}
            onClick={toggleRec}
            aria-label={rec.on ? "Parar de gravar" : "Gravar o set"}
          >
            {rec.on ? `■ Parar · ${mmss((performance.now() - rec.since) / 1000)}` : "⏺ Gravar o set"}
          </button>
          <button className="h-14 rounded-full bg-white/15 px-3 font-bold text-white" onClick={() => void finish()}>
            🏁 Terminar o set
          </button>
        </div>
        {rec.url && !rec.on && <RecordingCard url={rec.url} fileName={fileName} onShare={share} canShare={!!rec.blob} />}
        {!room && (
          <button className="text-[15px] font-semibold text-white/60 underline underline-offset-4" onClick={onExit}>
            Sair da mesa
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------- um disco na tela ---------- */

function DeckPanel(props: {
  index: 0 | 1;
  deck: DjDeck | null;
  selected: boolean;
  loading: string | null;
  onSelect: () => void;
  canvasRef: (el: HTMLCanvasElement | null) => void;
  onPlay: () => void;
  onSync: () => void;
  onCue: (k: number) => void;
  onClearCues: () => void;
  onEq: (band: EqBand, v: number) => void;
  onKill: (band: EqBand) => void;
  onVolume: (v: number) => void;
  onTempo: (v: number) => void;
  onKey: (k: number) => void;
  onSeek: (f: number) => void;
  onLoad: (p: Pick) => void;
}) {
  const { index, deck, selected, loading } = props;
  const color = DECK_COLOR[index];
  const [menu, setMenu] = useState(false);
  const pos = deck?.position() ?? 0;
  return (
    <div
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2 rounded-[20px] border-2 bg-white/5 p-2 lg:p-3"
      style={{ borderColor: selected ? color : "rgba(255,255,255,.1)" }}
      onPointerDown={props.onSelect}
    >
      <div className="flex items-center justify-between gap-1">
        <p className="font-display text-[18px] leading-none font-black" style={{ color }}>
          {DECK_NAME[index]}
        </p>
        <p className="num min-w-0 truncate text-[12px] text-white/55">{deck ? `${deck.liveBpm.toFixed(1)} bpm · ${mmss(pos)}` : "—"}</p>
        <button className="shrink-0 rounded-full bg-white/10 px-2 py-1 text-[12px] font-bold" onClick={() => setMenu((m) => !m)} aria-expanded={menu}>
          Trocar
        </button>
      </div>
      <p className="-mt-1 truncate text-[13px] font-bold">{loading ? "carregando…" : (deck?.name ?? "vazio")}</p>
      {menu && (
        <div className="grid gap-1 rounded-[14px] bg-black/40 p-2 text-[13px]">
          {(Object.keys(DEMOS) as DemoId[]).map((id) => (
            <button
              key={id}
              className="rounded-[10px] bg-white/10 px-2 py-1.5 text-left font-bold"
              onClick={() => {
                setMenu(false);
                props.onLoad({ kind: "demo", id });
              }}
            >
              🎶 {DEMOS[id].name}
            </button>
          ))}
          <label className="cursor-pointer rounded-[10px] bg-white/10 px-2 py-1.5 font-bold">
            📱 Do meu aparelho
            <input
              type="file"
              accept="audio/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                setMenu(false);
                if (f) props.onLoad({ kind: "file", file: f });
              }}
            />
          </label>
        </div>
      )}
      <canvas ref={props.canvasRef} className="block h-14 w-full min-w-0 rounded-[10px] lg:h-16" aria-hidden="true" />
      <div
        className="h-2 cursor-pointer overflow-hidden rounded-full bg-white/10"
        role="slider"
        aria-label={`Posição da música no disco ${DECK_NAME[index]}`}
        aria-valuenow={Math.round(pos)}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          props.onSeek((e.clientX - r.left) / r.width);
        }}
      >
        <div className="h-full" style={{ width: `${deck ? (pos / deck.durationSec) * 100 : 0}%`, background: color }} />
      </div>
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <button
          className="grid size-11 place-items-center rounded-full text-[18px] font-black text-black"
          style={{ background: color }}
          onClick={props.onPlay}
          aria-label={deck?.playing ? `Pausar o disco ${DECK_NAME[index]}` : `Tocar o disco ${DECK_NAME[index]}`}
        >
          {deck?.playing ? "❚❚" : "▶"}
        </button>
        <button className="rounded-[14px] border-2 font-display text-[15px] font-black" style={{ borderColor: color, color }} onClick={props.onSync} title="Mesmo andamento e batidas juntas com o outro disco">
          🔗 SYNC <span className="hidden text-[10px] opacity-60 lg:inline">L</span>
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[0, 1, 2, 3].map((k) => {
          const set = deck?.cues[k] !== null && deck?.cues[k] !== undefined;
          return (
            <button
              key={k}
              className="h-9 rounded-[10px] text-[13px] font-black"
              style={set ? { background: CUE_COLORS[k], color: "rgba(0,0,0,.75)" } : { border: `2px dashed ${CUE_COLORS[k]}88`, color: `${CUE_COLORS[k]}` }}
              onClick={() => props.onCue(k)}
              title={set ? "Pula para esta marcação" : "Marca este ponto da música"}
              aria-label={set ? `Pular para a marcação ${k + 1}` : `Marcar o ponto ${k + 1}`}
            >
              {set ? k + 1 : "+"}
            </button>
          );
        })}
      </div>
      {deck?.cues.some((c) => c !== null) && (
        <button className="justify-self-start text-[11px] text-white/50 underline" onClick={props.onClearCues}>
          apagar marcações
        </button>
      )}
      <div className="grid gap-1">
        {EQ_BANDS.map((b) => {
          const v = deck?.eq[b.id] ?? 0;
          const killed = v <= -0.98;
          return (
            <div key={b.id} className="grid grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-1 text-[11px] lg:grid-cols-[44px_minmax(0,1fr)_auto] font-bold text-white/70">
              <span>
                <span className="lg:hidden">{b.short}</span>
                <span className="hidden lg:inline">{b.label}</span>
              </span>
              <input
                type="range"
                min={-100}
                max={50}
                value={Math.round(v * 100)}
                onChange={(e) => props.onEq(b.id, Number(e.target.value) / 100)}
                onDoubleClick={() => props.onEq(b.id, 0)}
                aria-label={`${b.label} do disco ${DECK_NAME[index]}`}
                className="w-full min-w-0"
                style={{ accentColor: color }}
              />
              <button
                className={`rounded-[8px] px-1.5 py-0.5 text-[11px] ${killed ? "bg-[#ff3b3b] text-white" : "bg-white/10"}`}
                onClick={() => props.onKill(b.id)}
                aria-pressed={killed}
                title={`Corta todo o ${b.label.toLowerCase()} (toque de novo para voltar)`}
              >
                ✂️
              </button>
            </div>
          );
        })}
      </div>
      <label className="grid grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-1 text-[11px] lg:grid-cols-[44px_minmax(0,1fr)_auto] font-bold text-white/70">
        <span>Vol.</span>
        <input type="range" min={0} max={100} value={Math.round((deck?.volume ?? 1) * 100)} onChange={(e) => props.onVolume(Number(e.target.value) / 100)} className="w-full min-w-0" style={{ accentColor: color }} />
        <span className="num w-7 text-right">{Math.round((deck?.volume ?? 1) * 100)}</span>
      </label>
      <label className="grid grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-1 text-[11px] lg:grid-cols-[44px_minmax(0,1fr)_auto] font-bold text-white/70">
        <span>Veloc.</span>
        <input
          type="range"
          min={80}
          max={120}
          step={0.5}
          value={Math.round((deck?.tempo ?? 1) * 200) / 2}
          onChange={(e) => props.onTempo(Number(e.target.value) / 100)}
          onDoubleClick={() => props.onTempo(1)}
          className="w-full min-w-0"
          style={{ accentColor: color }}
        />
        <span className="num w-7 text-right">{Math.round((deck?.tempo ?? 1) * 100)}</span>
      </label>
      <div className="grid grid-cols-[34px_auto_1fr_auto] items-center gap-1 text-[11px] font-bold text-white/70 lg:grid-cols-[44px_auto_1fr_auto]">
        <span>Tom</span>
        <button className="size-7 rounded-full bg-white/10 text-[15px]" onClick={() => props.onKey((deck?.key ?? 0) - 1)} aria-label="Baixar o tom">
          −
        </button>
        <span className="num text-center text-[13px]" style={{ color: deck?.key ? color : undefined }}>
          {deck?.key ? (deck.key > 0 ? `+${deck.key}` : deck.key) : "original"}
        </span>
        <button className="size-7 rounded-full bg-white/10 text-[15px]" onClick={() => props.onKey((deck?.key ?? 0) + 1)} aria-label="Subir o tom">
          +
        </button>
      </div>
    </div>
  );
}

/** Tira o silêncio do começo e do fim do grito (para ele sair na hora do toque). */
function trimSilence(ac: AudioContext, buf: AudioBuffer): AudioBuffer {
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]!));
  const th = Math.max(0.02, peak * 0.08);
  let a = 0;
  while (a < d.length && Math.abs(d[a]!) < th) a++;
  let b = d.length - 1;
  while (b > a && Math.abs(d[b]!) < th) b--;
  a = Math.max(0, a - Math.round(buf.sampleRate * 0.01));
  b = Math.min(d.length - 1, b + Math.round(buf.sampleRate * 0.15));
  if (b - a < buf.sampleRate * 0.05) return buf;
  const out = ac.createBuffer(buf.numberOfChannels, b - a, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(a, b), c);
  // Normaliza: grito baixinho também sai forte.
  const g = peak > 0 ? Math.min(4, 0.9 / peak) : 1;
  for (let c = 0; c < out.numberOfChannels; c++) {
    const ch = out.getChannelData(c);
    for (let i = 0; i < ch.length; i++) ch[i] = ch[i]! * g;
  }
  return out;
}

function Stat({ big, title, sub }: { big: string; title: string; sub: string }) {
  return (
    <div className="rounded-[18px] bg-white/10 p-3">
      <p className="num text-[24px]">{big}</p>
      <p className="font-bold">{title}</p>
      <p className="text-white/60">{sub}</p>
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
