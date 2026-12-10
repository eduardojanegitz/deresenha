/**
 * Mesa de DJ: motor de áudio (Web Audio), tudo no aparelho.
 *
 * Caminho do som:
 *   música (e loops e scratch) → barramento → subida do build-up (passa-alta) → filtro do DJ
 *   (passa-alta + passa-baixa) → grave do DROP → [seco + eco] → mestre → compressor → caixa
 *   efeitos (buzina, sirene...) → mestre
 *
 * "Slip": enquanto um efeito toma conta (loop, scratch, freio, spinback), a música continua
 * andando sem som por baixo; quando o efeito acaba, ela volta no ponto em que estaria, sem sair
 * do tempo. É assim que os DJs fazem nas mesas de verdade.
 */

export type DjSample = "buzina" | "sirene" | "laser" | "palmas" | "galera" | "boom";
export type DjFx = "build" | "eco" | "freio" | "spinback";

const now = (ac: BaseAudioContext) => ac.currentTime;

/** Ruído branco de 2 s, reaproveitado por todos os efeitos. */
function noiseBuffer(ac: BaseAudioContext) {
  const len = ac.sampleRate * 2;
  const b = ac.createBuffer(1, len, ac.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function reversedCopy(ac: BaseAudioContext, buf: AudioBuffer) {
  const out = ac.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const src = buf.getChannelData(c);
    const dst = out.getChannelData(c);
    for (let i = 0, j = src.length - 1; i < src.length; i++, j--) dst[i] = src[j]!;
  }
  return out;
}

/** Envelope rápido (ataque e queda) num ganho novo ligado em `to`. */
function envGain(ac: BaseAudioContext, to: AudioNode, t: number, peak: number, attack: number, hold: number, release: number) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.setValueAtTime(peak, t + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
  g.connect(to);
  return g;
}

/* ---------- sons sintetizados (servem para a mesa e para a batida da casa) ---------- */

export const synth = {
  kick(ac: BaseAudioContext, out: AudioNode, t: number, v = 1) {
    const o = ac.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(envGain(ac, out, t, 0.95 * v, 0.003, 0.02, 0.28));
    o.start(t);
    o.stop(t + 0.35);
  },
  clap(ac: BaseAudioContext, out: AudioNode, t: number, noise: AudioBuffer, v = 1) {
    for (const d of [0, 0.011, 0.023]) {
      const s = ac.createBufferSource();
      s.buffer = noise;
      const f = ac.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1300;
      f.Q.value = 1.2;
      s.connect(f).connect(envGain(ac, out, t + d, (d === 0.023 ? 0.6 : 0.35) * v, 0.002, 0, d === 0.023 ? 0.18 : 0.02));
      s.start(t + d, Math.random());
      s.stop(t + d + 0.25);
    }
  },
  hat(ac: BaseAudioContext, out: AudioNode, t: number, noise: AudioBuffer, open = false, v = 1) {
    const s = ac.createBufferSource();
    s.buffer = noise;
    const f = ac.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 8000;
    s.connect(f).connect(envGain(ac, out, t, (open ? 0.22 : 0.14) * v, 0.002, 0, open ? 0.22 : 0.04));
    s.start(t, Math.random());
    s.stop(t + 0.3);
  },
  bass(ac: BaseAudioContext, out: AudioNode, t: number, hz: number, dur: number) {
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = hz;
    const f = ac.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 6;
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(180, t + dur);
    o.connect(f).connect(envGain(ac, out, t, 0.42, 0.005, dur * 0.6, dur * 0.4));
    o.start(t);
    o.stop(t + dur + 0.05);
  },
  stab(ac: BaseAudioContext, out: AudioNode, t: number, hzs: number[], dur: number, v = 1) {
    const f = ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(3200, t);
    f.frequency.exponentialRampToValueAtTime(700, t + dur);
    f.connect(envGain(ac, out, t, 0.16 * v, 0.004, dur * 0.3, dur * 0.7));
    for (const hz of hzs) {
      for (const cents of [-9, 9]) {
        const o = ac.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = hz;
        o.detune.value = cents;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.05);
      }
    }
  },
  /** Buzina de baile (a famosa "BÓÓÓN"): três rajadas, a última comprida. */
  buzina(ac: BaseAudioContext, out: AudioNode, t: number) {
    const shots: [number, number][] = [
      [0, 0.11],
      [0.16, 0.11],
      [0.32, 0.55],
    ];
    for (const [d, len] of shots) {
      const f = ac.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 2600;
      f.connect(envGain(ac, out, t + d, 0.3, 0.01, len, 0.06));
      for (const [hz, type] of [
        [233, "sawtooth"],
        [466, "sawtooth"],
        [350, "square"],
      ] as const) {
        const o = ac.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(hz * 1.04, t + d);
        o.frequency.exponentialRampToValueAtTime(hz, t + d + 0.05);
        o.connect(f);
        o.start(t + d);
        o.stop(t + d + len + 0.1);
      }
    }
  },
  sirene(ac: BaseAudioContext, out: AudioNode, t: number) {
    const o = ac.createOscillator();
    o.type = "square";
    const lfo = ac.createOscillator();
    lfo.frequency.value = 3.2;
    const depth = ac.createGain();
    depth.gain.value = 320;
    lfo.connect(depth).connect(o.frequency);
    o.frequency.value = 900;
    const f = ac.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 2400;
    o.connect(f).connect(envGain(ac, out, t, 0.12, 0.05, 1.3, 0.3));
    o.start(t);
    lfo.start(t);
    o.stop(t + 1.8);
    lfo.stop(t + 1.8);
  },
  laser(ac: BaseAudioContext, out: AudioNode, t: number) {
    for (const d of [0, 0.12]) {
      const o = ac.createOscillator();
      o.type = "square";
      o.frequency.setValueAtTime(2400, t + d);
      o.frequency.exponentialRampToValueAtTime(90, t + d + 0.22);
      o.connect(envGain(ac, out, t + d, 0.14, 0.003, 0.05, 0.18));
      o.start(t + d);
      o.stop(t + d + 0.3);
    }
  },
  /** Galera gritando: ruído filtrado com volume que sobe e treme. */
  galera(ac: BaseAudioContext, out: AudioNode, t: number, noise: AudioBuffer) {
    for (const [hz, q] of [
      [900, 0.8],
      [1800, 1.2],
      [2900, 2],
    ]) {
      const s = ac.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = ac.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = hz!;
      f.Q.value = q!;
      const trem = ac.createGain();
      const lfo = ac.createOscillator();
      lfo.frequency.value = 5 + Math.random() * 4;
      const lg = ac.createGain();
      lg.gain.value = 0.3;
      lfo.connect(lg).connect(trem.gain);
      trem.gain.value = 0.7;
      s.connect(f).connect(trem).connect(envGain(ac, out, t, 0.22, 0.35, 0.9, 0.9));
      s.start(t, Math.random());
      lfo.start(t);
      s.stop(t + 2.3);
      lfo.stop(t + 2.3);
    }
  },
  boom(ac: BaseAudioContext, out: AudioNode, t: number, noise: AudioBuffer) {
    const o = ac.createOscillator();
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.9);
    o.connect(envGain(ac, out, t, 1, 0.004, 0.05, 1));
    o.start(t);
    o.stop(t + 1.2);
    const s = ac.createBufferSource();
    s.buffer = noise;
    const f = ac.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 2500;
    s.connect(f).connect(envGain(ac, out, t, 0.4, 0.003, 0, 1.4));
    s.start(t);
    s.stop(t + 1.5);
  },
  /** Chiado que sobe até o DROP. */
  riser(ac: BaseAudioContext, out: AudioNode, t: number, dur: number, noise: AudioBuffer) {
    const s = ac.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const f = ac.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 2.5;
    f.frequency.setValueAtTime(250, t);
    f.frequency.exponentialRampToValueAtTime(7000, t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.35, t + dur);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.03);
    s.connect(f).connect(g).connect(out);
    s.start(t);
    s.stop(t + dur + 0.1);
  },
};

/* ---------- batida da casa: uma música pronta, criada na hora (sem arquivo) ---------- */

export const DEMO_BPM = 124;
/**
 * House de 32 compassos: introdução, subida, refrão ("drop"), respiro e refrão de novo.
 * Gerada num contexto de áudio "desligado" (mais rápido que tocar).
 */
export async function renderDemo(): Promise<AudioBuffer> {
  const rate = 44100;
  const beat = 60 / DEMO_BPM;
  const bars = 32;
  const lead = 0.25;
  const dur = lead + bars * 4 * beat + 2;
  const ac = new OfflineAudioContext(2, Math.ceil(dur * rate), rate);
  const noise = noiseBuffer(ac);
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 4;
  comp.connect(ac.destination);
  const out = ac.createGain();
  out.gain.value = 0.8;
  out.connect(comp);
  // Lá menor, Fá, Dó, Sol: a sequência mais dançada do mundo.
  const roots = [55, 43.65, 65.41, 49];
  const chords = [
    [220, 261.63, 329.63],
    [174.61, 220, 261.63],
    [196, 261.63, 329.63],
    [196, 246.94, 293.66],
  ];
  for (let bar = 0; bar < bars; bar++) {
    const sec = bar < 8 ? "intro" : bar < 12 ? "sobe" : bar < 20 ? "drop" : bar < 24 ? "respiro" : "drop";
    const ch = Math.floor(bar / 2) % 4;
    for (let b = 0; b < 4; b++) {
      const t = lead + (bar * 4 + b) * beat;
      if (sec !== "respiro") synth.kick(ac, out, t);
      if (sec !== "intro" && (b === 1 || b === 3)) synth.clap(ac, out, t, noise, sec === "sobe" ? 0.7 : 1);
      synth.hat(ac, out, t + beat / 2, noise, sec === "drop");
      if (sec === "drop") {
        synth.hat(ac, out, t, noise, false, 0.6);
        synth.hat(ac, out, t + beat * 0.75, noise, false, 0.5);
      }
      if (sec === "sobe" || sec === "drop") {
        synth.bass(ac, out, t + beat / 2, roots[ch]!, beat * 0.45);
        if (b % 2 === 1) synth.bass(ac, out, t + beat * 0.75, roots[ch]! * 2, beat * 0.2);
      }
      if (sec === "drop" && (b === 0 || b === 2)) synth.stab(ac, out, t + beat * (b === 0 ? 0 : 0.5), chords[ch]!, beat * 0.4);
      if (sec === "respiro" && b === 0) synth.stab(ac, out, t, chords[ch]!, beat * 3.6, 0.9);
      if (sec === "intro" && bar >= 4 && b === 0) synth.stab(ac, out, t, chords[ch]!, beat * 0.3, 0.5);
    }
    // Subida e caixa acelerando antes de cada refrão.
    if (bar === 11 || bar === 23) {
      synth.riser(ac, out, lead + bar * 4 * beat, 4 * beat, noise);
      for (let k = 0; k < 16; k++) synth.clap(ac, out, lead + (bar * 4 + k / 4) * beat, noise, 0.25 + k / 24);
    }
  }
  return ac.startRendering();
}
export const DEMO_OFFSET_MS = 250;

/* ---------- a mesa ---------- */

export class DjDeck {
  readonly ac: AudioContext;
  readonly buffer: AudioBuffer;
  private readonly reversed: AudioBuffer;
  private readonly noise: AudioBuffer;
  /** Andamento e primeira batida (ms do começo da música). */
  readonly bpm: number;
  readonly offsetMs: number;

  private readonly bus: GainNode;
  private readonly buildHp: BiquadFilterNode;
  private readonly hp: BiquadFilterNode;
  private readonly lp: BiquadFilterNode;
  private readonly shelf: BiquadFilterNode;
  private readonly delay: DelayNode;
  private readonly feedback: GainNode;
  private readonly wet: GainNode;
  private readonly master: GainNode;
  readonly sfx: GainNode;
  readonly analyser: AnalyserNode;
  private readonly out: DynamicsCompressorNode;

  private main: AudioBufferSourceNode | null = null;
  private mainGain: GainNode;
  private rate = 1;
  private anchorPos = 0;
  private anchorCtx = 0;
  playing = false;
  private slip = 0;
  private roll: AudioBufferSourceNode | null = null;
  private scratchTimer = 0;
  private scratchPos = 0;
  private scratchSpeed = 0;
  private echoLevel = 0;
  private busyUntil = 0;
  private recorder: MediaRecorder | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private chunks: Blob[] = [];
  onEnd?: () => void;

  constructor(ac: AudioContext, buffer: AudioBuffer, bpm: number, offsetMs: number) {
    this.ac = ac;
    this.buffer = buffer;
    this.reversed = reversedCopy(ac, buffer);
    this.noise = noiseBuffer(ac);
    this.bpm = bpm >= 60 && bpm <= 200 ? bpm : 120;
    this.offsetMs = offsetMs;

    this.bus = ac.createGain();
    this.mainGain = ac.createGain();
    this.mainGain.connect(this.bus);
    this.buildHp = ac.createBiquadFilter();
    this.buildHp.type = "highpass";
    this.buildHp.frequency.value = 10;
    this.hp = ac.createBiquadFilter();
    this.hp.type = "highpass";
    this.hp.frequency.value = 10;
    this.hp.Q.value = 4;
    this.lp = ac.createBiquadFilter();
    this.lp.type = "lowpass";
    this.lp.frequency.value = 22000;
    this.lp.Q.value = 4;
    this.shelf = ac.createBiquadFilter();
    this.shelf.type = "lowshelf";
    this.shelf.frequency.value = 130;
    this.shelf.gain.value = 0;
    this.delay = ac.createDelay(4);
    this.delay.delayTime.value = this.beatSec * 0.75;
    this.feedback = ac.createGain();
    this.feedback.gain.value = 0.45;
    this.wet = ac.createGain();
    this.wet.gain.value = 0;
    this.master = ac.createGain();
    this.sfx = ac.createGain();
    this.sfx.gain.value = 0.9;
    this.out = ac.createDynamicsCompressor();
    this.out.threshold.value = -8;
    this.out.ratio.value = 6;
    this.analyser = ac.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.75;

    this.bus.connect(this.buildHp).connect(this.hp).connect(this.lp).connect(this.shelf);
    this.shelf.connect(this.master);
    this.shelf.connect(this.delay);
    this.delay.connect(this.feedback).connect(this.delay);
    this.delay.connect(this.wet).connect(this.master);
    this.sfx.connect(this.master);
    this.master.connect(this.out);
    this.out.connect(this.analyser);
    this.out.connect(ac.destination);
  }

  /** Uma batida, em segundos da música (sem contar o ajuste de velocidade). */
  get beatSec() {
    return 60 / this.bpm;
  }
  get durationSec() {
    return this.buffer.duration;
  }
  get tempo() {
    return this.rate;
  }

  /** Onde a música está (segundos da música), mesmo durante loops e scratch (modo "slip"). */
  position(): number {
    if (!this.playing) return this.anchorPos;
    return Math.min(this.buffer.duration, this.anchorPos + (now(this.ac) - this.anchorCtx) * this.rate);
  }
  /** Batida atual (pode ser fracionária) e onde estamos dentro dela (0 a 1). */
  beatAt(pos = this.position()) {
    const b = (pos * 1000 - this.offsetMs) / (this.beatSec * 1000);
    return { beat: b, phase: ((b % 1) + 1) % 1 };
  }
  /** Distância (ms de relógio) até a batida mais perto: para saber se o efeito caiu "na batida". */
  msFromBeat(): number {
    const { phase } = this.beatAt();
    return (Math.min(phase, 1 - phase) * this.beatSec * 1000) / this.rate;
  }
  /** Daqui a quantos segundos (de relógio) começa a próxima batida múltipla de `every`. */
  private untilNext(every: number, atLeast = 0) {
    const b = this.beatAt().beat;
    let next = Math.ceil((b + 0.02) / every) * every;
    while ((next - b) * this.beatSec < atLeast) next += every;
    return ((next - b) * this.beatSec) / this.rate;
  }

  play() {
    if (this.playing) return;
    if (this.ac.state === "suspended") void this.ac.resume();
    if (this.anchorPos >= this.buffer.duration - 0.05) this.anchorPos = 0;
    const src = this.ac.createBufferSource();
    src.buffer = this.buffer;
    src.playbackRate.value = this.rate;
    src.connect(this.mainGain);
    src.onended = () => {
      if (this.main !== src) return;
      this.main = null;
      this.anchorPos = this.buffer.duration;
      this.playing = false;
      this.onEnd?.();
    };
    this.anchorCtx = now(this.ac);
    src.start(this.anchorCtx, this.anchorPos);
    this.main = src;
    this.playing = true;
  }
  pause() {
    if (!this.playing) return;
    this.anchorPos = this.position();
    this.playing = false;
    const m = this.main;
    this.main = null;
    m?.stop();
    this.rollStop();
  }

  /** Velocidade (0,85 a 1,15): muda andamento e tom juntos, como num toca-discos. */
  setTempo(r: number) {
    const rate = Math.max(0.85, Math.min(1.15, r));
    this.anchorPos = this.position();
    this.anchorCtx = now(this.ac);
    this.rate = rate;
    this.main?.playbackRate.setValueAtTime(rate, this.anchorCtx);
    this.roll?.playbackRate.setValueAtTime(rate, this.anchorCtx);
    this.delay.delayTime.setTargetAtTime((this.beatSec * 0.75) / rate, this.anchorCtx, 0.05);
  }

  /** Filtro do DJ: -1 abafa (só grave), 0 normal, +1 afina (só agudo). */
  setFilter(x: number) {
    const t = now(this.ac);
    const v = Math.max(-1, Math.min(1, x));
    const lp = v < -0.03 ? 22000 * Math.pow(180 / 22000, -v) : 22000;
    const hp = v > 0.03 ? 10 * Math.pow(3500 / 10, v) : 10;
    this.lp.frequency.setTargetAtTime(lp, t, 0.015);
    this.hp.frequency.setTargetAtTime(hp, t, 0.015);
  }
  /** Eco no tempo da música (pontuado: três quartos de batida). 0 a 1. */
  setEcho(y: number) {
    const t = now(this.ac);
    this.echoLevel = Math.max(0, Math.min(1, y));
    this.wet.gain.setTargetAtTime(this.echoLevel * 0.8, t, 0.03);
    this.feedback.gain.setTargetAtTime(0.3 + this.echoLevel * 0.35, t, 0.03);
  }

  private slipIn() {
    this.slip++;
    this.mainGain.gain.setTargetAtTime(0, now(this.ac), 0.004);
  }
  private slipOut() {
    this.slip = Math.max(0, this.slip - 1);
    if (this.slip === 0) this.mainGain.gain.setTargetAtTime(1, now(this.ac), 0.004);
  }

  /** Loop de batida (o "roll"): repete o pedaço de `beats` batidas enquanto segura. */
  rollStart(beats: number) {
    if (!this.playing) return;
    this.rollStop();
    const len = beats * this.beatSec;
    const pos = this.position();
    const off = this.offsetMs / 1000;
    const start = Math.max(0, off + Math.floor((pos - off) / len) * len);
    const src = this.ac.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    src.loopStart = start;
    src.loopEnd = Math.min(this.buffer.duration, start + len);
    src.playbackRate.value = this.rate;
    src.connect(this.bus);
    src.start(now(this.ac), Math.max(start, Math.min(pos, src.loopEnd - 0.001)));
    this.roll = src;
    this.slipIn();
  }
  rollStop() {
    const r = this.roll;
    if (!r) return;
    this.roll = null;
    r.stop();
    this.slipOut();
  }

  /** Scratch de verdade: enquanto a mão está no disco, a música toca na velocidade (e no sentido) da mão. */
  scratchStart() {
    if (!this.playing) return;
    this.scratchPos = this.position();
    this.scratchSpeed = 0;
    this.slipIn();
    const grain = 0.045;
    const step = 0.03;
    this.scratchTimer = window.setInterval(() => {
      const v = this.scratchSpeed;
      this.scratchPos = Math.max(0, Math.min(this.buffer.duration - 0.05, this.scratchPos + v * step));
      if (Math.abs(v) < 0.06) return;
      const t = now(this.ac);
      const src = this.ac.createBufferSource();
      const fwd = v > 0;
      src.buffer = fwd ? this.buffer : this.reversed;
      src.playbackRate.value = Math.min(4, Math.abs(v));
      const g = this.ac.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.95, t + 0.008);
      g.gain.setValueAtTime(0.95, t + grain - 0.01);
      g.gain.linearRampToValueAtTime(0, t + grain);
      src.connect(g).connect(this.bus);
      src.start(t, fwd ? this.scratchPos : this.buffer.duration - this.scratchPos);
      src.stop(t + grain + 0.01);
    }, step * 1000);
  }
  /** Velocidade da mão no disco: 1 = andando normal, negativo = para trás, 0 = parado. */
  scratchMove(speed: number) {
    this.scratchSpeed = speed;
  }
  scratchEnd() {
    if (!this.scratchTimer) return;
    window.clearInterval(this.scratchTimer);
    this.scratchTimer = 0;
    this.slipOut();
  }

  /** Efeitos de impacto. Devolve false se outro ainda estiver acontecendo. */
  fx(kind: DjFx, onDrop?: () => void): boolean {
    if (!this.playing) return false;
    const t = now(this.ac);
    if (t < this.busyUntil) return false;
    const pos = this.position();
    if (kind === "freio" || kind === "spinback") {
      // O disco para (ou volta rodando) e a música entra de novo no próximo compasso.
      const dur = kind === "freio" ? 0.9 : 1.1;
      const src = this.ac.createBufferSource();
      src.buffer = kind === "freio" ? this.buffer : this.reversed;
      const r = src.playbackRate;
      if (kind === "freio") {
        r.setValueAtTime(this.rate, t);
        r.linearRampToValueAtTime(0.02, t + dur);
      } else {
        r.setValueAtTime(3, t);
        r.exponentialRampToValueAtTime(0.05, t + dur);
      }
      const g = this.ac.createGain();
      g.gain.setValueAtTime(1, t);
      g.gain.linearRampToValueAtTime(0, t + dur);
      src.connect(g).connect(this.bus);
      src.start(t, kind === "freio" ? pos : this.buffer.duration - pos);
      src.stop(t + dur + 0.05);
      this.slipIn();
      const back = this.untilNext(4, dur + 0.15);
      this.busyUntil = t + back;
      window.setTimeout(() => this.slipOut(), back * 1000);
      return true;
    }
    if (kind === "eco") {
      // A música some num eco e volta no próximo compasso.
      const back = this.untilNext(4, 1.2);
      const level = this.echoLevel;
      this.wet.gain.setTargetAtTime(1, t, 0.02);
      this.feedback.gain.setTargetAtTime(0.62, t, 0.02);
      this.slipIn();
      this.busyUntil = t + back;
      window.setTimeout(() => {
        this.slipOut();
        this.setEcho(level);
      }, back * 1000);
      return true;
    }
    // Build-up: sobe por 2 compassos (filtro abrindo, chiado, caixa acelerando) e explode no 1.
    const len = this.untilNext(4, 6 * this.beatSec / this.rate);
    const beat = this.beatSec / this.rate;
    const at = t + len;
    const hp = this.buildHp.frequency;
    hp.cancelScheduledValues(t);
    hp.setValueAtTime(10, t);
    hp.exponentialRampToValueAtTime(1600, at - 0.02);
    hp.setValueAtTime(10, at);
    synth.riser(this.ac, this.sfx, t, len, this.noise);
    // Caixa acelerando: uma por batida, depois duas, depois quatro.
    const beatsLeft = len / beat;
    let tt = t;
    while (tt < at - 0.01) {
      const left = (at - tt) / beat;
      synth.clap(this.ac, this.sfx, tt, this.noise, 0.25 + 0.6 * (1 - left / beatsLeft));
      tt += beat * (left > 4 ? 1 : left > 2 ? 0.5 : 0.25);
    }
    synth.boom(this.ac, this.sfx, at, this.noise);
    const sh = this.shelf.gain;
    sh.cancelScheduledValues(t);
    sh.setValueAtTime(0, t);
    sh.setValueAtTime(9, at);
    sh.setValueAtTime(9, at + 8 * beat);
    sh.linearRampToValueAtTime(0, at + 8 * beat + 0.4);
    this.busyUntil = at;
    window.setTimeout(() => onDrop?.(), len * 1000);
    return true;
  }

  sample(kind: DjSample) {
    const t = now(this.ac) + 0.005;
    const out = this.sfx;
    if (kind === "buzina") synth.buzina(this.ac, out, t);
    else if (kind === "sirene") synth.sirene(this.ac, out, t);
    else if (kind === "laser") synth.laser(this.ac, out, t);
    else if (kind === "palmas") {
      const beat = this.beatSec / this.rate;
      for (let k = 0; k < 4; k++) synth.clap(this.ac, out, t + k * beat * 0.5, this.noise, 0.9);
    } else if (kind === "galera") synth.galera(this.ac, out, t, this.noise);
    else synth.boom(this.ac, out, t, this.noise);
  }

  /** Grava o que sai da mesa (música + efeitos). */
  recordStart(): boolean {
    if (this.recorder || typeof MediaRecorder === "undefined") return false;
    const types = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
    const type = types.find((m) => MediaRecorder.isTypeSupported(m));
    this.recDest = this.ac.createMediaStreamDestination();
    this.out.connect(this.recDest);
    try {
      this.recorder = new MediaRecorder(this.recDest.stream, type ? { mimeType: type } : undefined);
    } catch {
      this.out.disconnect(this.recDest);
      this.recDest = null;
      return false;
    }
    this.chunks = [];
    this.recorder.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.recorder.start(500);
    return true;
  }
  get recording() {
    return !!this.recorder;
  }
  recordStop(): Promise<Blob | null> {
    const r = this.recorder;
    if (!r) return Promise.resolve(null);
    return new Promise((resolve) => {
      r.onstop = () => {
        if (this.recDest) this.out.disconnect(this.recDest);
        this.recDest = null;
        this.recorder = null;
        resolve(this.chunks.length ? new Blob(this.chunks, { type: r.mimeType || "audio/webm" }) : null);
      };
      r.stop();
    });
  }

  dispose() {
    this.onEnd = undefined;
    this.scratchEnd();
    this.rollStop();
    this.pause();
    if (this.recorder) void this.recordStop();
    try {
      this.out.disconnect();
      this.master.disconnect();
    } catch {
      /* já desligado */
    }
  }
}
