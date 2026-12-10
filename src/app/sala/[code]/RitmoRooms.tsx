"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import type { Player } from "@/engine/core";
import { digitaNorm, digitaPpm, digitaRanking, digitaWords, type DigitaView } from "@/engine/digita";
import { encodeNotes, GUITAR_GOOD_MS, GUITAR_LANES, GUITAR_PERFECT_MS, GUITAR_POINTS, guitarMult, guitarRanking, songChart, type GuitarraView, type GuitarSong } from "@/engine/guitarra";
import { hasSong, hostAudio, playSong, prepareSong, setSpeakerDelay, songQueue, speakerDelay, stopSong } from "@/games/guitarra/host";
import type { RoomView } from "@/rooms/room";
import { Progress, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { Shell, useCommon, type Common } from "./ExtraRooms";
import { EndScreen, finder } from "./FestaRooms";
import type { Room } from "./RoomScreen";

/* Duelo de guitarra (X1 de ritmo) e Corrida de digitação. Motores em src/engine/guitarra.ts
   e src/engine/digita.ts. Os dois julgam a jogada no próprio aparelho, na hora, e mandam o
   placar parcial para a sala a cada segundo; o relógio é o do servidor (room.serverNow). */

/** Relógio da sala, sem tique-taque: avisa o servidor quando o prazo passa. */
export function useRoomClock(view: RoomView, room: Room) {
  const [now, setNow] = useState(() => room.serverNow());
  const sent = useRef<number | null>(null);
  const roomRef = useRef(room);
  roomRef.current = room;
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = roomRef.current.serverNow();
      setNow(t);
      const deadline = view.deadline;
      if (!deadline) return;
      const grace = view.me === view.hostId ? 300 : 2500;
      if (t - deadline > grace && sent.current !== deadline) {
        sent.current = deadline;
        roomRef.current.act({ type: "time-up" }, { quiet: true });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [view.deadline, view.me, view.hostId]);
  return now;
}

/** Ação de jogo com identidade estável (o useCommon cria uma função nova a cada desenho da tela,
    o que reiniciaria os temporizadores que mandam o placar). */
export function useGame({ view, room }: Common) {
  const { game } = useCommon({ view, room });
  const ref = useRef(game);
  ref.current = game;
  return useCallback((a: { type: string } & Record<string, unknown>, quiet = false) => ref.current(a, quiet), []);
}

/** Emojis subindo quando um contador aumenta (torcida, tomates). */
function useBurst(count: number) {
  const [items, setItems] = useState<{ id: number; x: number }[]>([]);
  const last = useRef(count);
  const seq = useRef(0);
  useEffect(() => {
    const diff = Math.min(8, count - last.current);
    last.current = count;
    if (diff <= 0) return;
    const add = Array.from({ length: diff }, () => ({ id: ++seq.current, x: Math.round(Math.random() * 80 + 10) }));
    setItems((cur) => [...cur.slice(-16), ...add]);
    const ids = new Set(add.map((a) => a.id));
    const t = window.setTimeout(() => setItems((cur) => cur.filter((i) => !ids.has(i.id))), 1600);
    return () => window.clearTimeout(t);
  }, [count]);
  return items;
}

function Burst({ count, emoji }: { count: number; emoji: string }) {
  const items = useBurst(count);
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {items.map((i) => (
        <motion.span key={i.id} className="absolute bottom-0 text-[28px]" style={{ left: `${i.x}%` }} initial={{ y: 0, opacity: 1, scale: 0.6 }} animate={{ y: -140, opacity: 0, scale: 1.3 }} transition={{ duration: 1.4, ease: "easeOut" }}>
          {emoji}
        </motion.span>
      ))}
    </div>
  );
}

/* ====================================================================== */
/* Duelo de guitarra                                                       */
/* ====================================================================== */

const LANE = [
  { c: "#43c59e", d: "#24a07b", name: "verde" },
  { c: "#ff6f91", d: "#d94a70", name: "rosa" },
  { c: "#ffc23d", d: "#d99a12", name: "amarela" },
  { c: "#6ec1ff", d: "#3e97da", name: "azul" },
];
const KEY_LANE: Record<string, number> = { d: 0, f: 1, j: 2, k: 3, "1": 0, "2": 1, "3": 2, "4": 3, arrowleft: 0, arrowdown: 1, arrowup: 2, arrowright: 3 };
const KEY_LABEL = ["D", "F", "J", "K"];
/** Quanto tempo antes a nota aparece no topo da pista (ms). */
const LOOKAHEAD = { facil: 1800, medio: 1500, dificil: 1250 } as const;
const LEVEL_NAME = { facil: "Fácil", medio: "Médio", dificil: "Pesado" } as const;

/** Banda de bolso: bateria, baixo e guitarra distorcida, tudo sintetizado na hora (sem arquivos). */
class Band {
  ac: AudioContext;
  out: GainNode;
  noise: AudioBuffer;
  curve: Float32Array<ArrayBuffer>;
  constructor() {
    this.ac = new AudioContext();
    const comp = this.ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.out = this.ac.createGain();
    this.out.gain.value = 0.85;
    this.out.connect(comp).connect(this.ac.destination);
    const len = this.ac.sampleRate;
    this.noise = this.ac.createBuffer(1, len, len);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) {
      const x = (i / 1023) * 2 - 1;
      this.curve[i] = ((1 + 30) * x) / (1 + 30 * Math.abs(x));
    }
  }
  resume() {
    if (this.ac.state === "suspended") void this.ac.resume();
  }
  setMuted(m: boolean) {
    this.out.gain.value = m ? 0 : 0.85;
  }
  private env(t: number, peak: number, dur: number) {
    const g = this.ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    return g;
  }
  private noiseHit(t: number, type: BiquadFilterType, freq: number, peak: number, dur: number) {
    const src = this.ac.createBufferSource();
    src.buffer = this.noise;
    const f = this.ac.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    src.connect(f).connect(this.env(t, peak, dur));
    src.start(t);
    src.stop(t + dur + 0.02);
  }
  kick(t: number) {
    const o = this.ac.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.14);
    o.connect(this.env(t, 0.9, 0.22));
    o.start(t);
    o.stop(t + 0.25);
  }
  snare(t: number) {
    this.noiseHit(t, "bandpass", 1800, 0.45, 0.16);
    const o = this.ac.createOscillator();
    o.type = "triangle";
    o.frequency.value = 190;
    o.connect(this.env(t, 0.25, 0.08));
    o.start(t);
    o.stop(t + 0.1);
  }
  hat(t: number, accent = false) {
    this.noiseHit(t, "highpass", 7500, accent ? 0.22 : 0.11, accent ? 0.06 : 0.035);
  }
  bass(t: number, semis: number, dur: number) {
    const o = this.ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = 55 * 2 ** (semis / 12);
    const f = this.ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 420;
    o.connect(f).connect(this.env(t, 0.32, dur));
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  lead(t: number, semis: number, perfect: boolean) {
    const freq = 220 * 2 ** (semis / 12);
    const shaper = this.ac.createWaveShaper();
    shaper.curve = this.curve;
    const f = this.ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = perfect ? 3400 : 2200;
    const pre = this.ac.createGain();
    pre.gain.value = 0.5;
    pre.connect(shaper).connect(f).connect(this.env(t, 0.2, 0.5));
    for (const cents of [-8, 8]) {
      const o = this.ac.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = freq;
      o.detune.value = cents;
      o.connect(pre);
      o.start(t);
      o.stop(t + 0.55);
    }
    // Quinta por baixo: o "power chord" que todo mundo reconhece.
    const p = this.ac.createOscillator();
    p.type = "square";
    p.frequency.value = freq * 1.5;
    const pg = this.ac.createGain();
    pg.gain.value = 0.25;
    p.connect(pg).connect(pre);
    p.start(t);
    p.stop(t + 0.55);
  }
  clunk(t: number) {
    const o = this.ac.createOscillator();
    o.type = "square";
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.12);
    const f = this.ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 600;
    o.connect(f).connect(this.env(t, 0.18, 0.14));
    o.start(t);
    o.stop(t + 0.16);
  }
  close() {
    void this.ac.close();
  }
}

type Stats = { score: number; combo: number; best: number; hits: number; perfect: number; misses: number };
const zeroStats = (): Stats => ({ score: 0, combo: 0, best: 0, hits: 0, perfect: 0, misses: 0 });
type Judge = { text: string; tone: "ok" | "bom" | "erro"; at: number };

/** A pista da música da rodada, com identidade estável (o objeto da música muda a cada consulta). */
function useSongChart(song: GuitarSong, level: GuitarraView["config"]["level"]) {
  const { seed, kind, classic } = song;
  const key = song.custom?.key;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => songChart(song, level), [seed, kind, classic, key, level]);
}

export function GuitarraRoom({ view, room }: Common) {
  const s = view.match!.state as GuitarraView;
  const now = useRoomClock(view, room);
  useTone(s.phase === "end" ? null : "noite");
  const host = view.me === view.hostId && s.song.kind === "minha" && s.phase === "play" && s.song.custom ? <HostSongPlayer key={s.song.custom.key} room={room} songKey={s.song.custom.key} startAt={s.startAt} durationMs={s.song.custom.durationMs} /> : null;
  let body: React.ReactNode;
  if (s.phase === "end") {
    body = <EndScreen view={view} room={room} title={s.config.mode === "x1" ? "Quem manda na guitarra" : "Banda campeã da noite"} players={s.players} scores={s.scores} unit={s.config.mode === "x1" ? "duelos" : "pts"} />;
  } else if (s.phase === "result") {
    body = <GuitarResult view={view} room={room} s={s} now={now} />;
  } else if (s.phase === "pick") {
    body = <GuitarPick key={s.round} view={view} room={room} s={s} />;
  } else if (s.duelists.includes(s.me)) {
    return (
      <>
        {host}
        <GuitarStage key={`${s.round}-${s.song.seed}`} view={view} room={room} s={s} />
      </>
    );
  } else {
    body = <DuelWatch view={view} room={room} s={s} now={now} />;
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}-${s.duelists.includes(s.me)}`}>
      {host}
      <div className="mx-auto grid w-full max-w-[640px] gap-5">{body}</div>
    </Shell>
  );
}

/** "Sua música": quem comanda escolhe o arquivo; o aparelho dele cria as notas e manda para a sala. */
function GuitarPick({ view, room, s }: Common & { s: GuitarraView }) {
  const { amHost } = useCommon({ view, room });
  const game = useGame({ view, room });
  const who = finder(s.players);
  const [queued, setQueued] = useState<string[]>(() => songQueue.list());
  const [work, setWork] = useState<{ name: string; p: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [delay, setDelay] = useState(() => speakerDelay());
  const busy = useRef(false);
  const [tick, setTick] = useState(0);
  useEffect(() => songQueue.subscribe(() => setQueued(songQueue.list())), []);

  // Pega o próximo arquivo da fila, cria as notas e manda para a sala.
  useEffect(() => {
    if (!amHost || busy.current || queued.length === 0) return;
    const file = songQueue.next();
    if (!file) return;
    busy.current = true;
    setError(null);
    const name = file.name;
    setWork({ name, p: 0 });
    void (async () => {
      try {
        const song = await prepareSong(file, s.config.level, (p) => setWork({ name, p }));
        if (song.durationMs < 15_000) throw new Error("curta");
        if (song.notes.length < 8) throw new Error("vazia");
        const ok = await game({ type: "song", name: song.name, key: song.key, notes: encodeNotes(song.notes), durationMs: song.durationMs, bpm: song.bpm, beatOffset: song.beatOffset });
        if (!ok) setError("A sala não aceitou essa música. Tente outra.");
      } catch (e) {
        const msg = e instanceof Error ? e.message : "";
        setError(msg === "curta" ? "Essa música é curta demais (precisa de pelo menos 15 segundos)." : msg === "vazia" ? "Não achei batidas nessa música. Tente outra." : "Não consegui abrir esse arquivo. Tente um MP3 ou M4A.");
      } finally {
        busy.current = false;
        setWork(null);
        setTick((n) => n + 1);
      }
    })();
  }, [amHost, queued, tick, game, s.config.level]);

  const players = s.duelists.map((id) => (id === s.me ? "você" : who(id).name));
  const lineup = s.config.mode === "x1" && players.length === 2 ? `${players[0]} contra ${players[1]}` : "todo mundo junto";
  if (!amHost) {
    const host = s.players.find((p) => p.id === view.hostId);
    return (
      <div className="grid justify-items-center gap-3 text-center">
        <p className="text-[56px]">🎧</p>
        <h1>{host ? `${host.name} está escolhendo a música…` : "Escolhendo a música…"}</h1>
        <p className="muted">
          Música {s.round} de {s.config.rounds}: {lineup}.
        </p>
        <p className="muted text-[15px]">O som sai do aparelho de quem comanda a sala. Chega perto da caixa!</p>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <div className="text-center">
        <p className="font-display text-[15px] font-extrabold text-[var(--fg-2)]">
          Música {s.round} de {s.config.rounds}: {lineup}
        </p>
        <h1 className="mt-1">Escolha a música</h1>
      </div>
      <p className="text-center text-[16px]">
        O som toca <b>só neste aparelho</b>: ligue numa caixa de som. O jogo ouve a música e cria as notas. Dá para escolher várias de uma vez, que elas entram na fila.
      </p>
      {work ? (
        <div className="grid gap-2 rounded-[22px] border-2 border-[var(--line)] bg-[var(--card)] p-4" aria-live="polite">
          <p className="truncate font-semibold">🎸 {work.name}</p>
          <p className="muted text-[15px]">Ouvindo a música e criando as notas…</p>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--line)]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(work.p * 100)}>
            <div className="h-full bg-[var(--color-gema)] transition-[width]" style={{ width: `${Math.round(work.p * 100)}%` }} />
          </div>
        </div>
      ) : (
        <label className="btn btn-gema cursor-pointer">
          Escolher música do aparelho
          <input
            type="file"
            accept="audio/*"
            multiple
            className="sr-only"
            onChange={(e) => {
              hostAudio(); // o toque da pessoa libera o som no navegador
              if (e.target.files?.length) songQueue.add(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      )}
      {error && (
        <p className="text-center font-semibold text-[var(--color-chiclete)]" role="alert">
          {error}
        </p>
      )}
      {queued.length > 0 && (
        <div className="grid gap-1">
          <p className="font-display text-[15px] font-extrabold">Na fila</p>
          <ol className="grid gap-1 text-[15px]">
            {queued.map((n, i) => (
              <li key={`${i}-${n}`} className="truncate">
                {i + 1}. {n}
              </li>
            ))}
          </ol>
        </div>
      )}
      <DelayControl value={delay} onChange={(v) => (setSpeakerDelay(v), setDelay(v))} />
    </div>
  );
}

/** Atraso da caixa de som: caixa Bluetooth faz o som sair depois das notas. */
function DelayControl({ value, onChange, compact = false }: { value: number; onChange: (v: number) => void; compact?: boolean }) {
  return (
    <div className={`flex items-center justify-center gap-x-2 gap-y-1 ${compact ? "" : "flex-wrap"} ${compact ? "text-[13px]" : "text-[15px]"}`}>
      <span className={compact ? "" : "muted w-full text-center"} title={compact ? "Atraso da caixa de som" : undefined}>{compact ? "🔊" : "Notas chegando antes do som (caixa Bluetooth)? Aumente o atraso:"}</span>
      <button className={`grid place-items-center rounded-full font-bold ${compact ? "size-8 bg-white/15" : "size-11 border-2 border-[var(--line)] bg-[var(--card)] text-[20px]"}`} aria-label="Diminuir atraso" onClick={() => onChange(Math.max(0, value - 25))}>
        −
      </button>
      <span className="num w-[64px] text-center whitespace-nowrap">{value} ms</span>
      <button className={`grid place-items-center rounded-full font-bold ${compact ? "size-8 bg-white/15" : "size-11 border-2 border-[var(--line)] bg-[var(--card)] text-[20px]"}`} aria-label="Aumentar atraso" onClick={() => onChange(Math.min(600, value + 25))}>
        +
      </button>
    </div>
  );
}

/** Toca a música no aparelho de quem comanda, no tempo da sala, com ajuste de atraso na hora. */
function HostSongPlayer({ room, songKey, startAt, durationMs }: { room: Room; songKey: string; startAt: number; durationMs: number }) {
  const roomRef = useRef(room);
  roomRef.current = room;
  const [delay, setDelay] = useState(() => speakerDelay());
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (!hasSong(songKey)) {
      setMissing(true);
      return;
    }
    playSong(songKey, startAt, () => roomRef.current.serverNow(), durationMs);
    return () => stopSong();
  }, [songKey, startAt, durationMs, delay]);
  return (
    <div className="fixed top-2 left-1/2 z-40 max-w-[calc(100vw-140px)] -translate-x-1/2 rounded-full border-2 border-white/15 bg-black/75 px-2 py-0.5 text-white backdrop-blur">
      {missing ? <p className="px-2 py-1 text-[13px] whitespace-nowrap">🔇 A página recarregou: rodada sem som</p> : <DelayControl compact value={delay} onChange={(v) => (setSpeakerDelay(v), setDelay(v))} />}
    </div>
  );
}

const pct = (a: number, b: number) => (a + b > 0 ? (a / (a + b)) * 100 : 50);
const accuracy = (l: { hits: number; misses: number }) => (l.hits + l.misses > 0 ? Math.round((l.hits / (l.hits + l.misses)) * 100) : 100);

/** Barra de cabo de guerra do X1: quanto maior o placar, mais a barra puxa para o seu lado. */
function TugBar({ left, right, leftColor = "var(--color-gema)", rightColor = "var(--color-chiclete)" }: { left: number; right: number; leftColor?: string; rightColor?: string }) {
  const p = pct(left, right);
  return (
    <div className="relative h-4 overflow-hidden rounded-full border-2 border-white/15 bg-black/30" role="img" aria-label={`${left} a ${right}`}>
      <div className="absolute inset-y-0 left-0 transition-[width] duration-500" style={{ width: `${p}%`, background: leftColor }} />
      <div className="absolute inset-y-0 right-0 transition-[width] duration-500" style={{ width: `${100 - p}%`, background: rightColor }} />
      <div className="absolute inset-y-[-2px] w-1 -translate-x-1/2 rounded-full bg-white transition-[left] duration-500" style={{ left: `${p}%` }} />
    </div>
  );
}

function GuitarStage({ view, room, s }: Common & { s: GuitarraView }) {
  const game = useGame({ view, room });
  const { muted } = useSound();
  const who = finder(s.players);
  const chart = useSongChart(s.song, s.config.level);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stats = useRef<Stats>(zeroStats());
  const judged = useRef<Uint8Array>(new Uint8Array(chart.notes.length));
  const missPtr = useRef(0);
  const flashes = useRef<number[]>([-1e9, -1e9, -1e9, -1e9]);
  const held = useRef<boolean[]>([false, false, false, false]);
  const rings = useRef<{ lane: number; at: number; perfect: boolean }[]>([]);
  const band = useRef<Band | null>(null);
  const judge = useRef<Judge | null>(null);
  const [hud, setHud] = useState<{ st: Stats; j: Judge | null; t: number }>({ st: zeroStats(), j: null, t: -9999 });
  const sentVersion = useRef(-1);
  const version = useRef(0);
  const doneSent = useRef(false);
  const startAt = s.startAt;
  // O objeto da sala muda a cada consulta; o relógio fica num ref para os laços não reiniciarem.
  const roomRef = useRef(room);
  roomRef.current = room;
  const songNow = useCallback(() => roomRef.current.serverNow() - startAt, [startAt]);

  // Áudio: nasce aqui (a pessoa já tocou na tela antes, no lobby), e some ao sair.
  useEffect(() => {
    try {
      band.current = new Band();
    } catch {
      band.current = null;
    }
    return () => band.current?.close();
  }, []);
  useEffect(() => band.current?.setMuted(muted), [muted]);

  // Bateria e baixo, agendados um pouquinho à frente no relógio do áudio. Na "Sua música" quem
  // toca é o arquivo, no aparelho de quem comanda; aqui fica só a pista.
  useEffect(() => {
    if (!chart.backing) return;
    const six = chart.stepMs;
    const ms = chart.measureSteps;
    const total = chart.measures * ms;
    let next = 0;
    const id = window.setInterval(() => {
      const b = band.current;
      if (!b || b.ac.state !== "running") return;
      const t = songNow();
      while (next < total && next * six < t + 220) {
        const at = next * six;
        if (at >= t - 30) {
          const when = b.ac.currentTime + Math.max(0, (at - t) / 1000);
          const m = Math.floor(next / ms);
          const slot = next % ms;
          const root = chart.roots[m * 2 + (slot >= ms / 2 ? 1 : 0)] ?? 0;
          if (m === 0) {
            if (slot % chart.beatSteps === 0) b.hat(when, true);
          } else if (ms === 16) {
            if (slot === 0 || slot === 8 || slot === 10) b.kick(when);
            if (slot === 4 || slot === 12) b.snare(when);
            if (slot % 2 === 0) b.hat(when, slot % 4 === 0);
            if (slot === 0 || slot === 6 || slot === 8 || slot === 14) b.bass(when, root, (six * 2) / 1000);
          } else if (chart.beatSteps === 6) {
            // 6/8: bumbo no 1, caixa no 4, baixo galopando.
            if (slot === 0 || slot === 10) b.kick(when);
            if (slot === 6) b.snare(when);
            if (slot % 2 === 0) b.hat(when, slot % 6 === 0);
            if (slot === 0 || slot === 4 || slot === 6 || slot === 10) b.bass(when, root, (six * 2) / 1000);
          } else {
            // 3/4: bumbo no 1, caixa no 2 e no 3.
            if (slot === 0 || slot === 6) b.kick(when);
            if (slot === 4 || slot === 8) b.snare(when);
            if (slot % 2 === 0) b.hat(when, slot % 4 === 0);
            if (slot === 0 || slot === 4 || slot === 8) b.bass(when, root, (six * 2) / 1000);
          }
        }
        next++;
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [chart, songNow]);

  const press = useCallback(
    (lane: number) => {
      band.current?.resume();
      held.current[lane] = true;
      const t = songNow();
      flashes.current[lane] = t;
      if (t < -200 || t > chart.durationMs) return;
      const notes = chart.notes;
      let found = -1;
      let gap = Infinity;
      for (let i = missPtr.current; i < notes.length && notes[i]!.t <= t + GUITAR_GOOD_MS; i++) {
        const n = notes[i]!;
        if (n.lane !== lane || judged.current[i]) continue;
        const dt = Math.abs(n.t - t);
        if (dt <= GUITAR_GOOD_MS && dt < gap) {
          found = i;
          gap = dt;
        }
      }
      const st = stats.current;
      const b = band.current;
      if (found >= 0) {
        const perfect = gap <= GUITAR_PERFECT_MS;
        judged.current[found] = perfect ? 1 : 2;
        st.score += (perfect ? GUITAR_POINTS.perfect : GUITAR_POINTS.good) * guitarMult(st.combo);
        st.combo++;
        st.best = Math.max(st.best, st.combo);
        st.hits++;
        if (perfect) st.perfect++;
        judge.current = { text: perfect ? "Perfeito!" : "Boa!", tone: perfect ? "ok" : "bom", at: t };
        rings.current.push({ lane, at: t, perfect });
        if (chart.backing) b?.lead(b.ac.currentTime, notes[found]!.pitch, perfect);
      } else {
        // Apertar sem nota quebra a sequência: nada de sair batendo em tudo.
        if (st.combo > 0) judge.current = { text: "Ops!", tone: "erro", at: t };
        st.combo = 0;
        if (b) b.clunk(b.ac.currentTime);
      }
      version.current++;
    },
    [chart, songNow],
  );
  const release = useCallback((lane: number) => {
    held.current[lane] = false;
  }, []);

  // Teclado no computador: D F J K (ou setas, ou 1 a 4).
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const lane = KEY_LANE[e.key.toLowerCase()];
      if (lane === undefined || e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) press(lane);
    };
    const up = (e: KeyboardEvent) => {
      const lane = KEY_LANE[e.key.toLowerCase()];
      if (lane !== undefined) release(lane);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [press, release]);

  // Pista: desenhada a cada quadro no canvas.
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    const look = LOOKAHEAD[s.config.level];
    const fit = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(cv.clientWidth * dpr);
      cv.height = Math.round(cv.clientHeight * dpr);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const t = songNow();
      const notes = chart.notes;
      // Notas que passaram da linha sem ninguém tocar viram erro.
      while (missPtr.current < notes.length && notes[missPtr.current]!.t < t - GUITAR_GOOD_MS) {
        const i = missPtr.current;
        if (!judged.current[i]) {
          judged.current[i] = 3;
          stats.current.misses++;
          if (stats.current.combo >= 5) judge.current = { text: "Errou!", tone: "erro", at: t };
          stats.current.combo = 0;
          version.current++;
        }
        missPtr.current++;
      }
      const W = cv.width;
      const H = cv.height;
      const dpr = W / Math.max(1, cv.clientWidth);
      const laneW = W / GUITAR_LANES;
      const hitY = H - 58 * dpr;
      const ppm = (hitY + 30 * dpr) / look;
      const y = (nt: number) => hitY - (nt - t) * ppm;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#04100c");
      g.addColorStop(1, "#0b3b2e");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      // Trilhas: clarão quando aperta.
      for (let l = 0; l < GUITAR_LANES; l++) {
        const age = t - flashes.current[l]!;
        const a = held.current[l] ? 0.22 : age < 220 ? 0.22 * (1 - age / 220) : 0;
        if (a > 0) {
          const lg = ctx.createLinearGradient(0, 0, 0, hitY);
          lg.addColorStop(0, "rgba(0,0,0,0)");
          lg.addColorStop(1, LANE[l]!.c);
          ctx.globalAlpha = a;
          ctx.fillStyle = lg;
          ctx.fillRect(l * laneW, 0, laneW, hitY);
          ctx.globalAlpha = 1;
        }
        if (l > 0) {
          ctx.fillStyle = "rgba(255,255,255,0.07)";
          ctx.fillRect(l * laneW - dpr, 0, 2 * dpr, H);
        }
      }
      // Linhas do compasso descendo junto com as notas.
      if (chart.bpm > 0) {
        const perBar = Math.max(1, Math.round(chart.measureSteps / chart.beatSteps));
        const o = chart.beatOffset;
        const firstBeat = Math.max(0, Math.floor((t - 300 - o) / chart.beatMs));
        for (let b = firstBeat; o + b * chart.beatMs < t + look; b++) {
          const by = y(o + b * chart.beatMs);
          if (by < 0 || by > H) continue;
          const bar = b % perBar === 0;
          ctx.fillStyle = bar ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.06)";
          ctx.fillRect(0, by - (bar ? 1.5 : 0.5) * dpr, W, (bar ? 3 : 1) * dpr);
        }
      }
      // Linha de acerto e os "botões" de cada trilha.
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(0, hitY - dpr, W, 2 * dpr);
      const r = Math.min(laneW * 0.3, 24 * dpr);
      for (let l = 0; l < GUITAR_LANES; l++) {
        const cx = l * laneW + laneW / 2;
        ctx.beginPath();
        ctx.arc(cx, hitY, r * 1.08, 0, Math.PI * 2);
        ctx.lineWidth = 4 * dpr;
        ctx.strokeStyle = LANE[l]!.c;
        ctx.fillStyle = held.current[l] ? LANE[l]!.c : "rgba(0,0,0,0.35)";
        ctx.fill();
        ctx.stroke();
      }
      // Notas.
      for (let i = Math.max(0, missPtr.current - 8); i < notes.length; i++) {
        const n = notes[i]!;
        if (n.t > t + look) break;
        const st = judged.current[i];
        if (st === 1 || st === 2) continue;
        const ny = y(n.t);
        if (ny > H + r) continue;
        const cx = n.lane * laneW + laneW / 2;
        ctx.globalAlpha = st === 3 ? 0.3 : 1;
        ctx.beginPath();
        ctx.arc(cx, ny, r, 0, Math.PI * 2);
        ctx.fillStyle = st === 3 ? "#5b6b64" : LANE[n.lane]!.c;
        ctx.fill();
        ctx.lineWidth = 4 * dpr;
        ctx.strokeStyle = st === 3 ? "#38443f" : LANE[n.lane]!.d;
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(cx - r * 0.3, ny - r * 0.35, r * 0.32, r * 0.18, -0.5, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.55)";
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      // Anéis de acerto.
      rings.current = rings.current.filter((k) => t - k.at < 300);
      for (const k of rings.current) {
        const p = (t - k.at) / 300;
        ctx.beginPath();
        ctx.arc(k.lane * laneW + laneW / 2, hitY, r * (1.1 + p * (k.perfect ? 1.2 : 0.7)), 0, Math.PI * 2);
        ctx.lineWidth = 5 * dpr * (1 - p);
        ctx.strokeStyle = k.perfect ? "#ffffff" : LANE[k.lane]!.c;
        ctx.stroke();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [chart, songNow, s.config.level]);

  // Placar na tela (10 vezes por segundo basta).
  useEffect(() => {
    const id = window.setInterval(() => setHud({ st: { ...stats.current }, j: judge.current, t: songNow() }), 100);
    return () => window.clearInterval(id);
  }, [songNow]);

  // Placar parcial para a sala a cada segundo; no fim, o placar final (insiste até chegar).
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = songNow();
      const allJudged = missPtr.current >= chart.notes.length;
      const over = allJudged || t > chart.durationMs + 400;
      if (over && !doneSent.current) {
        doneSent.current = true;
        void game({ type: "progress", ...stats.current, done: true }, true).then((ok) => {
          if (!ok) doneSent.current = false;
        });
        return;
      }
      if (!over && t > 0 && sentVersion.current !== version.current) {
        sentVersion.current = version.current;
        void game({ type: "progress", ...stats.current }, true);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [chart, songNow, game]);

  const st = hud.st;
  const t = hud.t;
  const mult = guitarMult(st.combo);
  const rival = s.duelists.find((id) => id !== s.me);
  const rivalLive = rival ? s.live[rival] : null;
  const count = t < 0 ? Math.ceil(-t / 1000) : 0;
  const progress = Math.max(0, Math.min(1, t / chart.durationMs));
  const myCheers = s.cheers[s.me] ?? { fire: 0, tomato: 0 };
  const showJudge = hud.j && t - hud.j.at < 600;
  const others = s.duelists.filter((id) => id !== s.me);
  const rank = s.config.mode === "todos" ? [...others.map((id) => ({ id, score: s.live[id]?.score ?? 0 })), { id: s.me, score: st.score }].sort((a, b) => b.score - a.score) : [];

  const panel = (
    <div className="grid gap-3 text-white lg:gap-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-[15px] font-extrabold text-white/70 lg:text-[17px]">
            🎸 {s.song.name}
          </p>
          <p className="text-[13px] text-white/50">
            {s.song.credit ? `${s.song.credit} · ` : ""}Música {s.round} de {s.config.rounds} · {LEVEL_NAME[s.config.level]}
            {chart.bpm > 0 ? ` · ${Math.round(chart.bpm)} bpm` : ""}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-[28px] leading-none lg:text-[40px]">{st.score.toLocaleString("pt-BR")}</p>
          <p className={`font-display text-[14px] font-black whitespace-nowrap ${mult === 4 ? "text-[var(--color-gema)]" : "text-white/60"}`}>{mult === 4 ? "🔥 4x ROCKSTAR" : `${mult}x · ${st.combo} seguidas`}</p>
        </div>
      </div>
      {rival && rivalLive && s.config.mode === "x1" && (
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-[14px] font-semibold">
            <span className="flex items-center gap-1.5">
              <Piece kind={who(s.me).piece} accessory={who(s.me).accessory} size={26} /> Você
            </span>
            <span className="flex items-center gap-1.5">
              {who(rival).name} <span className="num">{rivalLive.score.toLocaleString("pt-BR")}</span>
              <Piece kind={who(rival).piece} accessory={who(rival).accessory} size={26} />
            </span>
          </div>
          <TugBar left={st.score} right={rivalLive.score} />
        </div>
      )}
      {rank.length > 0 && (
        <ol className="grid gap-1 text-[14px]">
          {rank.slice(0, 5).map((r, i) => (
            <li key={r.id} className={`flex items-center gap-2 rounded-full px-2 py-0.5 ${r.id === s.me ? "bg-white/15 font-bold" : ""}`}>
              <span className="num w-5 text-white/60">{i + 1}</span>
              <Piece kind={who(r.id).piece} size={22} />
              <span className="min-w-0 flex-1 truncate">{r.id === s.me ? "Você" : who(r.id).name}</span>
              <span className="num">{r.score.toLocaleString("pt-BR")}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        <div className="h-full bg-white/60" style={{ width: `${progress * 100}%` }} />
      </div>
      {(myCheers.fire > 0 || myCheers.tomato > 0) && (
        <p className="text-[14px] text-white/70">
          Da plateia: 🔥 {myCheers.fire} · 🍅 {myCheers.tomato}
        </p>
      )}
      <p className="hidden text-[14px] text-white/50 lg:block">Teclas D F J K (ou as setas). Apertar sem nota quebra a sequência.</p>
    </div>
  );

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,560px)_minmax(280px,1fr)] lg:items-start lg:gap-8">
      <div className="lg:col-start-2 lg:row-start-1 lg:pt-4">{panel}</div>
      <div className="relative lg:col-start-1 lg:row-start-1">
        <div className="relative h-[max(280px,calc(100dvh-410px))] overflow-hidden rounded-[26px] border-[3px] border-white/10 lg:h-[max(460px,calc(100dvh-200px))]" style={{ touchAction: "none" }}>
          <canvas ref={canvas} className="absolute inset-0 size-full" aria-label="Pista da guitarra: as notas descem e você aperta a trilha da mesma cor quando passam pela linha" />
          <Burst count={myCheers.fire} emoji="🔥" />
          <Burst count={myCheers.tomato} emoji="🍅" />
          {count > 0 && (
            <div className="absolute inset-0 grid place-items-center bg-black/40">
              <div className="text-center text-white">
                <p className="num text-[96px] leading-none">{count}</p>
                <p className="mt-2 font-display text-[18px] font-extrabold">{count > 3 ? "Afina a guitarra…" : "Prepara os dedos!"}</p>
              </div>
            </div>
          )}
          <AnimatePresence>
            {showJudge && (
              <motion.p
                key={hud.j!.at}
                initial={{ opacity: 0, y: 8, scale: 0.8 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0 }}
                className={`pointer-events-none absolute inset-x-0 top-[38%] text-center font-display text-[34px] font-black drop-shadow-[0_2px_0_rgba(0,0,0,.5)] ${hud.j!.tone === "ok" ? "text-white" : hud.j!.tone === "bom" ? "text-[var(--color-gema)]" : "text-[var(--color-chiclete)]"}`}
              >
                {hud.j!.text}
              </motion.p>
            )}
          </AnimatePresence>
          {st.combo >= 10 && t > 0 && (
            <p className="pointer-events-none absolute inset-x-0 top-3 text-center font-display text-[20px] font-black text-white/80">{st.combo} seguidas</p>
          )}
        </div>
        <div className="mt-2 grid grid-cols-4 gap-2" style={{ touchAction: "none" }}>
          {LANE.map((l, i) => (
            <button
              key={i}
              aria-label={`Trilha ${l.name}`}
              className="grid h-[76px] place-items-center rounded-[20px] border-b-[6px] text-[20px] font-black text-black/50 select-none active:translate-y-[3px] active:border-b-[3px] lg:h-[64px]"
              style={{ background: l.c, borderColor: l.d, WebkitTapHighlightColor: "transparent" }}
              onPointerDown={(e) => {
                e.preventDefault();
                press(i);
              }}
              onPointerUp={() => release(i)}
              onPointerLeave={() => release(i)}
              onPointerCancel={() => release(i)}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className="hidden lg:inline">{KEY_LABEL[i]}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Plateia do X1: placar ao vivo, torcida e tomates. */
function DuelWatch({ view, room, s, now }: Common & { s: GuitarraView; now: number }) {
  const game = useGame({ view, room });
  const { play } = useSound();
  const who = finder(s.players);
  const chart = useSongChart(s.song, s.config.level);
  const t = now - s.startAt;
  const progress = Math.max(0, Math.min(1, t / chart.durationMs));
  const pending = useRef<Record<string, number>>({});
  const [mine, setMine] = useState<Record<string, number>>({});
  // Junta os toques e manda de uma vez, para não engarrafar a sala.
  useEffect(() => {
    const id = window.setInterval(() => {
      for (const [key, n] of Object.entries(pending.current)) {
        if (n <= 0) continue;
        const [target, kind] = key.split("|") as [string, "fire" | "tomato"];
        pending.current[key] = 0;
        void game({ type: "cheer", target, kind, n: Math.min(20, n) }, true);
      }
    }, 1200);
    return () => window.clearInterval(id);
  }, [game]);
  const cheer = (target: string, kind: "fire" | "tomato") => {
    const key = `${target}|${kind}`;
    pending.current[key] = (pending.current[key] ?? 0) + 1;
    setMine((m) => ({ ...m, [key]: (m[key] ?? 0) + 1 }));
    play("tap");
  };
  const [a, b] = s.duelists;
  const card = (id: string, side: "l" | "r") => {
    const l = s.live[id] ?? { score: 0, combo: 0, best: 0, hits: 0, perfect: 0, misses: 0, done: false };
    const c = s.cheers[id] ?? { fire: 0, tomato: 0 };
    const p = who(id);
    return (
      <div className="relative grid justify-items-center gap-1 text-center">
        <Burst count={c.fire + (mine[`${id}|fire`] ?? 0)} emoji="🔥" />
        <Burst count={c.tomato + (mine[`${id}|tomato`] ?? 0)} emoji="🍅" />
        <Piece kind={p.piece} accessory={p.accessory} size={84} mood={l.combo >= 20 ? "happy" : l.misses > l.hits ? "sad" : "neutral"} alive />
        <p className="max-w-full truncate font-display text-[18px] font-extrabold">{p.name}</p>
        {(s.streak[id] ?? 0) >= 2 && <p className="text-[13px] font-bold text-[var(--color-gema)]">🔥 {s.streak[id]} seguidos</p>}
        <p className="num text-[34px] leading-none">{l.score.toLocaleString("pt-BR")}</p>
        <p className="text-[13px] text-[var(--fg-2)]">
          {guitarMult(l.combo)}x · {accuracy(l)}% de acerto
        </p>
        <div className={`mt-1 flex gap-2 ${side === "r" ? "flex-row-reverse" : ""}`}>
          <button className="btn btn-ghost min-h-[48px] px-3 text-[20px]" aria-label={`Torcer por ${p.name}`} onClick={() => cheer(id, "fire")}>
            🔥
          </button>
          <button className="btn btn-ghost min-h-[48px] px-3 text-[20px]" aria-label={`Jogar tomate em ${p.name}`} onClick={() => cheer(id, "tomato")}>
            🍅
          </button>
        </div>
      </div>
    );
  };
  if (!a || !b) {
    const rank = guitarRanking(s);
    return (
      <>
        <h1 className="text-center">Todo mundo tocando</h1>
        <ol className="grid gap-2">
          {rank.map((id, i) => (
            <li key={id} className="flex items-center gap-3 rounded-[18px] border-2 border-[var(--line)] bg-[var(--card)] px-3 py-2">
              <span className="num w-6">{i + 1}</span>
              <Piece kind={who(id).piece} size={32} />
              <span className="flex-1 font-semibold">{who(id).name}</span>
              <span className="num">{(s.live[id]?.score ?? 0).toLocaleString("pt-BR")}</span>
            </li>
          ))}
        </ol>
      </>
    );
  }
  const la = s.live[a]?.score ?? 0;
  const lb = s.live[b]?.score ?? 0;
  return (
    <>
      <div className="text-center">
        <p className="font-display text-[15px] font-extrabold text-[var(--fg-2)]">
          X1 de guitarra · duelo {s.round} de {s.config.rounds}
        </p>
        <h1 className="mt-1">🎸 {s.song.name}</h1>
      </div>
      {t < 0 && <p className="num text-center text-[56px] leading-none">{Math.ceil(-t / 1000)}</p>}
      <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        {card(a, "l")}
        <p className="self-center font-display text-[28px] font-black text-[var(--fg-2)]">VS</p>
        {card(b, "r")}
      </div>
      <TugBar left={la} right={lb} />
      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--line)]" aria-label="Andamento da música">
        <div className="h-full bg-[var(--fg-2)]" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="muted text-center">Torça com 🔥 ou jogue 🍅 — aparece na tela de quem está tocando.</p>
      {s.queue.length > 0 && <p className="text-center text-[15px]">Na fila: {s.queue.map((id) => who(id).name).join(", ")}</p>}
    </>
  );
}

function GuitarResult({ view, room, s, now }: Common & { s: GuitarraView; now: number }) {
  const { amHost, game } = useCommon({ view, room });
  const { play } = useSound();
  const who = finder(s.players);
  const rank = guitarRanking(s);
  const last = s.round >= s.config.rounds;
  const left = view.deadline ? Math.max(0, Math.ceil((view.deadline - now) / 1000)) : 0;
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) return;
    shown.current = true;
    play(s.winners.includes(s.me) ? "win" : "reveal");
  }, [play, s.winners, s.me]);
  const champ = s.winners[0];
  const loser = s.duelists.find((id) => id !== (champ ?? s.duelists[0]));
  const nextUp = s.config.mode === "x1" ? (s.queue[0] ?? loser) : null;
  const row = (id: string) => {
    const l = s.live[id] ?? { score: 0, combo: 0, best: 0, hits: 0, perfect: 0, misses: 0, done: false };
    return (
      <li key={id} className={`flex items-center gap-3 rounded-[18px] border-2 bg-[var(--card)] px-3 py-2 ${s.winners.includes(id) ? "border-[var(--color-gema)]" : "border-[var(--line)]"}`}>
        <Piece kind={who(id).piece} accessory={who(id).accessory} size={40} mood={s.winners.includes(id) ? "happy" : "neutral"} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[17px] font-extrabold">{id === s.me ? "Você" : who(id).name}</p>
          <p className="text-[13px] text-[var(--fg-2)]">
            {accuracy(l)}% de acerto · maior sequência {l.best}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-[22px] leading-none">{l.score.toLocaleString("pt-BR")}</p>
          {s.gained[id] ? <p className="font-display text-[13px] font-black text-[var(--color-ok)]">+{s.gained[id]}</p> : null}
        </div>
      </li>
    );
  };
  return (
    <>
      <div className="grid justify-items-center gap-2 text-center">
        {champ ? <Piece kind={who(champ).piece} accessory={who(champ).accessory} size={110} mood="happy" alive /> : <p className="text-[64px]">🤝</p>}
        <h1>{champ ? (s.config.mode === "x1" ? `${champ === s.me ? "Você" : who(champ).name} venceu o duelo!` : `${champ === s.me ? "Você" : who(champ).name} mandou melhor!`) : "Empate! Quem defendia fica."}</h1>
        {champ && (s.streak[champ] ?? 0) >= 2 && <p className="font-display text-[18px] font-black text-[var(--color-gema)]">🔥 {s.streak[champ]} duelos seguidos</p>}
      </div>
      <ol className="grid gap-2">{rank.map(row)}</ol>
      {nextUp && !last && (
        <p className="text-center text-[16px]">
          Próximo desafiante: <b>{nextUp === s.me ? "você! Aquece os dedos" : who(nextUp).name}</b>
        </p>
      )}
      {amHost ? (
        <button className="btn btn-gema" onClick={() => game({ type: "next" })}>
          {last ? "Ver o resultado" : "Próximo duelo"} {left > 0 ? `(${left})` : ""}
        </button>
      ) : (
        <p className="muted text-center">{last ? "Já já sai o resultado." : `Próximo duelo em ${left} s.`}</p>
      )}
    </>
  );
}

/* ====================================================================== */
/* Corrida de digitação                                                    */
/* ====================================================================== */

export function DigitaRoom({ view, room }: Common) {
  const s = view.match!.state as DigitaView;
  const now = useRoomClock(view, room);
  let body: React.ReactNode;
  if (s.phase === "end") {
    const best = Object.entries(s.best).sort((a, b) => b[1] - a[1])[0];
    body = (
      <>
        <EndScreen view={view} room={room} title="Dedos mais rápidos da turma" players={s.players} scores={s.scores} />
        {best && best[1] > 0 && <p className="text-center text-[16px]">Mais rápido da noite: <b>{finder(s.players)(best[0]).name}</b>, {best[1]} palavras por minuto.</p>}
      </>
    );
  } else if (s.phase === "result") {
    body = <DigitaResult view={view} room={room} s={s} now={now} />;
  } else {
    return (
      <Shell view={view} room={room} phaseKey={`race-${s.round}`}>
        <DigitaRace key={s.round} view={view} room={room} s={s} now={now} />
      </Shell>
    );
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      <div className="mx-auto grid w-full max-w-[640px] gap-5">{body}</div>
    </Shell>
  );
}

const RACE_COLORS = ["var(--color-gema)", "var(--color-chiclete)", "var(--color-ceu)", "var(--color-menta)", "var(--color-lilas)", "var(--color-laranja)"];

function RaceTrack({ players, me, progressOf, ppmOf, placeOf }: { players: Player[]; me: string; progressOf: (id: string) => number; ppmOf: (id: string) => number | null; placeOf: (id: string) => number | null }) {
  return (
    <ul className="grid gap-1.5" aria-label="Pista da corrida">
      {players.map((p, i) => {
        const pr = Math.max(0, Math.min(1, progressOf(p.id)));
        const place = placeOf(p.id);
        const ppm = ppmOf(p.id);
        return (
          <li key={p.id} className={`relative h-[44px] overflow-hidden rounded-full border-2 bg-[var(--card)] lg:h-[52px] ${p.id === me ? "border-[var(--fg)]" : "border-[var(--line)]"}`}>
            <div className="absolute inset-y-0 left-0 opacity-35 transition-[width] duration-500 ease-out" style={{ width: `calc(22px + (100% - 44px) * ${pr})`, background: RACE_COLORS[i % RACE_COLORS.length] }} />
            <span className="absolute inset-y-0 right-3 flex items-center text-[18px]" aria-hidden="true">
              🏁
            </span>
            {/* O nome acompanha o boneco: à direita dele no começo, à esquerda depois da metade. */}
            <span
              className="absolute top-1/2 max-w-[60%] -translate-y-1/2 truncate text-[13px] font-semibold whitespace-nowrap text-[var(--fg-2)] transition-[left,right] duration-500 ease-out lg:text-[14px]"
              style={pr < 0.55 ? { left: `calc(46px + (100% - 44px) * ${pr})` } : { right: `calc((100% - 44px) * ${1 - pr} + 46px)` }}
            >
              {p.id === me ? "Você" : p.name}
              {ppm !== null ? ` · ${ppm} ppm` : ""}
              {place ? ` · ${place}º` : ""}
            </span>
            <div className="absolute top-1/2 -translate-y-1/2 transition-[left] duration-500 ease-out" style={{ left: `calc(2px + (100% - 44px) * ${pr})` }}>
              <Piece kind={p.piece} accessory={p.accessory} size={38} mood={place === 1 ? "happy" : "neutral"} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function DigitaRace({ view, room, s, now }: Common & { s: DigitaView; now: number }) {
  const game = useGame({ view, room });
  const { play } = useSound();
  const words = useMemo(() => digitaWords(s.text.text), [s.text.text]);
  // Se a página recarregar no meio da corrida, continua de onde o servidor lembra.
  const [idx, setIdx] = useState(() => s.race[s.me]?.words ?? 0);
  const [value, setValue] = useState("");
  const [errors, setErrors] = useState(0);
  const [doneAt, setDoneAt] = useState<number | null>(null);
  const wrongRef = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const lastSent = useRef(0);
  const sendTimer = useRef<number | null>(null);
  const t = now - s.startAt;
  const started = t >= 0;
  const amRacer = !!s.race[s.me];
  const finished = idx >= words.length || s.race[s.me]?.finishedAt != null;

  useEffect(() => {
    if (started && amRacer) input.current?.focus();
  }, [started, amRacer]);

  // Manda o avanço (no máximo a cada 0,6 s); a chegada vai na hora e insiste até ser aceita.
  const send = useCallback(
    (w: number, e: number, final: boolean) => {
      if (sendTimer.current) window.clearTimeout(sendTimer.current);
      const go = () => {
        lastSent.current = Date.now();
        void game({ type: "progress", words: w, errors: e }, true).then((ok) => {
          if (!ok && final) sendTimer.current = window.setTimeout(go, 800);
        });
      };
      const wait = final ? 0 : Math.max(0, 600 - (Date.now() - lastSent.current));
      sendTimer.current = window.setTimeout(go, wait);
    },
    [game],
  );
  useEffect(() => () => void (sendTimer.current && window.clearTimeout(sendTimer.current)), []);

  const typed = (raw: string) => {
    if (!started || finished) return;
    const word = words[idx]!;
    const target = digitaNorm(word);
    const last = idx === words.length - 1;
    const endsWord = /\s$/.test(raw);
    const core = raw.trim();
    const n = digitaNorm(core);
    if ((endsWord || last) && n === target && core.length > 0) {
      const next = idx + 1;
      setIdx(next);
      setValue("");
      wrongRef.current = false;
      if (next >= words.length) {
        setDoneAt(now);
        play("win");
        send(next, errors, true);
      } else send(next, errors, false);
      return;
    }
    if (endsWord && core.length === 0) return; // espaço sobrando no começo
    const wrong = !target.startsWith(n) || (endsWord && n !== target);
    if (wrong && !wrongRef.current) {
      setErrors((e) => e + 1);
      play("miss");
    }
    wrongRef.current = wrong;
    setValue(raw);
  };

  const total = words.length;
  // Depois que a chegada é confirmada, vale a hora do servidor (a mesma que os outros veem).
  const myFinish = s.race[s.me]?.finishedAt ?? null;
  const myPpm = myFinish !== null ? digitaPpm(s.text.text, myFinish - s.startAt) : started && idx > 0 ? digitaPpm(words.slice(0, idx).join(" "), Math.max(1000, (doneAt ?? now) - s.startAt)) : null;
  const finishers = digitaRanking(s).filter((id) => s.race[id]?.finishedAt != null);
  const progressOf = (id: string) => (id === s.me ? idx / total : (s.race[id]?.words ?? 0) / total);
  const ppmOf = (id: string) => {
    if (id === s.me) return myPpm;
    const r = s.race[id];
    if (!r || r.words === 0 || !started) return null;
    const chars = words.slice(0, r.words).join(" ");
    return digitaPpm(chars, Math.max(1000, (r.finishedAt ?? now) - s.startAt));
  };
  const placeOf = (id: string) => {
    const i = finishers.indexOf(id);
    return i >= 0 ? i + 1 : null;
  };
  const left = view.deadline ? Math.max(0, Math.ceil((view.deadline - now) / 1000)) : null;
  const wrong = wrongRef.current && value.length > 0;

  return (
    <div className="mx-auto grid w-full max-w-[900px] gap-4">
      <div className="flex items-baseline justify-between gap-3">
        <Progress round={s.round} total={s.config.rounds} label="Corrida" />
        {started && left !== null && (
          <p className={`num text-[18px] ${s.firstAt && left <= 10 ? "text-[var(--color-erro)]" : "text-[var(--fg-2)]"}`}>{s.firstAt ? `Corre! ${left} s` : `${left} s`}</p>
        )}
      </div>
      <RaceTrack players={s.players} me={s.me} progressOf={progressOf} ppmOf={ppmOf} placeOf={placeOf} />
      <div className="relative rounded-[24px] border-2 border-[var(--line)] bg-[var(--card)] p-4 lg:p-6">
        <p className="text-[19px] leading-[1.55] lg:text-[26px]" aria-label={s.text.text}>
          {words.map((w, i) => (
            <span key={i}>
              <span
                className={
                  i < idx
                    ? "text-[var(--color-ok)]"
                    : i === idx
                      ? `rounded-[6px] px-0.5 underline decoration-[3px] underline-offset-4 ${wrong ? "bg-[var(--color-chiclete-t)] text-[var(--color-erro)]" : "bg-[var(--color-gema-t)] text-[var(--color-tinta)]"}`
                      : ""
                }
              >
                {w}
              </span>{" "}
            </span>
          ))}
        </p>
        {!started && (
          <div className="absolute inset-0 grid place-items-center rounded-[22px] bg-[var(--card)]/85 backdrop-blur-[2px]">
            <div className="text-center">
              <p className="num text-[80px] leading-none">{Math.ceil(-t / 1000)}</p>
              <p className="font-display text-[18px] font-extrabold">Prepara os dedos…</p>
            </div>
          </div>
        )}
      </div>
      {amRacer && !finished && (
        <input
          ref={input}
          value={value}
          onChange={(e) => typed(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              typed(value + " ");
            }
          }}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
          disabled={!started}
          placeholder={started ? `Digite: ${words[idx]}` : "Espere a largada"}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          aria-label="Digite a palavra destacada"
          className={`w-full rounded-[18px] border-[3px] bg-[var(--card)] px-4 py-3 text-[20px] font-semibold outline-none lg:text-[24px] ${wrong ? "border-[var(--color-erro)]" : "border-[var(--line)] focus:border-[var(--fg)]"}`}
        />
      )}
      {amRacer && finished && (
        <div className="rounded-[24px] bg-[var(--color-menta-t)] p-4 text-center text-[var(--color-tinta)]">
          <p className="font-display text-[24px] font-black">🏁 Chegou{placeOf(s.me) ? ` em ${placeOf(s.me)}º` : ""}!</p>
          <p className="text-[16px]">
            {myPpm} palavras por minuto · {errors} {errors === 1 ? "errinho" : "errinhos"}
          </p>
        </div>
      )}
      {amRacer && !finished && started && <p className="muted text-center text-[14px]">Acento, maiúscula e pontuação não contam. Espaço passa para a próxima palavra.</p>}
    </div>
  );
}

function DigitaResult({ view, room, s, now }: Common & { s: DigitaView; now: number }) {
  const { amHost, game } = useCommon({ view, room });
  const who = finder(s.players);
  const rank = digitaRanking(s);
  const total = digitaWords(s.text.text).length;
  const last = s.round >= s.config.rounds;
  const left = view.deadline ? Math.max(0, Math.ceil((view.deadline - now) / 1000)) : 0;
  const first = rank[0] && s.race[rank[0]]?.finishedAt != null ? rank[0] : null;
  return (
    <>
      <div className="grid justify-items-center gap-2 text-center">
        {first ? <Piece kind={who(first).piece} accessory={who(first).accessory} size={100} mood="happy" alive /> : <p className="text-[64px]">🐢</p>}
        <h1>{first ? `${first === s.me ? "Você" : who(first).name} ganhou a corrida!` : "Ninguém terminou a tempo!"}</h1>
      </div>
      <ol className="grid gap-2">
        {rank.map((id, i) => {
          const r = s.race[id]!;
          const ppm = r.finishedAt != null ? digitaPpm(s.text.text, r.finishedAt - s.startAt) : null;
          return (
            <li key={id} className="flex items-center gap-3 rounded-[18px] border-2 border-[var(--line)] bg-[var(--card)] px-3 py-2">
              <span className="num w-6">{r.finishedAt != null ? `${i + 1}º` : "–"}</span>
              <Piece kind={who(id).piece} accessory={who(id).accessory} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[17px] font-extrabold">{id === s.me ? "Você" : who(id).name}</p>
                <p className="text-[13px] text-[var(--fg-2)]">{ppm !== null ? `${ppm} ppm · ${r.errors} ${r.errors === 1 ? "errinho" : "errinhos"}` : `parou em ${r.words} de ${total} palavras`}</p>
              </div>
              {s.gained[id] ? <span className="font-display text-[16px] font-black text-[var(--color-ok)]">+{s.gained[id]}</span> : null}
            </li>
          );
        })}
      </ol>
      {amHost ? (
        <button className="btn btn-gema" onClick={() => game({ type: "next" })}>
          {last ? "Ver o resultado" : "Próxima corrida"} {left > 0 ? `(${left})` : ""}
        </button>
      ) : (
        <p className="muted text-center">{last ? "Já já sai o resultado." : `Próxima corrida em ${left} s.`}</p>
      )}
    </>
  );
}
