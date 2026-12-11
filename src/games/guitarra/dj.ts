/**
 * Mesa de DJ: motor de áudio (Web Audio), tudo no aparelho.
 *
 * Dois decks (A e B), cada um com seu caminho:
 *   música (e loops e scratch) → barramento do deck → EQ (grave, médio, agudo) → volume → crossfader
 * e a mistura passa pelo mestre:
 *   subida do build-up → filtro do DJ (passa-alta + passa-baixa) → karaokê (tira a voz) → lo-fi →
 *   flanger → gate (corta no ritmo) → grave do DROP → [seco + eco + reverb] → mestre → compressor
 *   efeitos (buzina, sirene...) → mestre
 *
 * "Slip": enquanto um efeito toma conta (loop, scratch, freio, spinback), a música continua
 * andando sem som por baixo; quando o efeito acaba, ela volta no ponto em que estaria, sem sair
 * do tempo. É assim que os DJs fazem nas mesas de verdade.
 */

export type DjSample = "buzina" | "sirene" | "laser" | "palmas" | "galera" | "boom" | "tamborzao" | "grave";
export type DjMasterFx = "reverb" | "flanger" | "lofi" | "gate" | "karaoke";
export type EqBand = "low" | "mid" | "high";
export type DjPad = "bumbo" | "caixa" | "chimbal" | "aberto" | "aro" | "ee" | "oo" | "acorde";
type PadHit = { kind: DjPad; beat: number };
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
  /** Aro da caixa (o "tec" seco). */
  rim(ac: BaseAudioContext, out: AudioNode, t: number) {
    const o = ac.createOscillator();
    o.type = "square";
    o.frequency.value = 1700;
    const f = ac.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1800;
    f.Q.value = 3;
    o.connect(f).connect(envGain(ac, out, t, 0.35, 0.001, 0, 0.05));
    o.start(t);
    o.stop(t + 0.08);
  },
  /** "Ê" ou "Ô" de baile: um zumbido passando por filtros nas frequências da voz (formantes). */
  vox(ac: BaseAudioContext, out: AudioNode, t: number, vowel: "e" | "o", dur = 0.38) {
    const formants: [number, number][] =
      vowel === "e"
        ? [
            [530, 1],
            [1840, 0.5],
            [2480, 0.25],
          ]
        : [
            [570, 1],
            [840, 0.6],
            [2410, 0.15],
          ];
    const o = ac.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(vowel === "e" ? 220 : 196, t);
    o.frequency.linearRampToValueAtTime(vowel === "e" ? 235 : 175, t + dur);
    const vib = ac.createOscillator();
    vib.frequency.value = 5.5;
    const vg = ac.createGain();
    vg.gain.value = 4;
    vib.connect(vg).connect(o.frequency);
    const g = envGain(ac, out, t, 0.55, 0.03, dur * 0.6, dur * 0.4);
    for (const [hz, amp] of formants) {
      const f = ac.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = hz;
      f.Q.value = 9;
      const a = ac.createGain();
      a.gain.value = amp * 3;
      o.connect(f).connect(a).connect(g);
    }
    o.start(t);
    vib.start(t);
    o.stop(t + dur + 0.05);
    vib.stop(t + dur + 0.05);
  },
  /** Tamborzão de baile: um compasso do ritmo do funk. */
  tamborzao(ac: BaseAudioContext, out: AudioNode, t: number, beat: number, noise: AudioBuffer) {
    const s = beat / 4;
    for (const k of [0, 3, 6, 10, 12]) synth.kick(ac, out, t + k * s, 0.9);
    for (const k of [4, 7, 14]) synth.clap(ac, out, t + k * s, noise, 0.8);
    for (let k = 0; k < 16; k += 2) synth.hat(ac, out, t + k * s, noise, false, 0.6);
  },
  /** Grave 808 que despenca (o "grave que bate no peito"). */
  grave(ac: BaseAudioContext, out: AudioNode, t: number) {
    const o = ac.createOscillator();
    o.frequency.setValueAtTime(70, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 1.1);
    const sh = ac.createWaveShaper();
    const c = new Float32Array(256);
    for (let i = 0; i < 256; i++) c[i] = Math.tanh(2.5 * ((i / 255) * 2 - 1));
    sh.curve = c;
    o.connect(sh).connect(envGain(ac, out, t, 0.9, 0.005, 0.5, 0.8));
    o.start(t);
    o.stop(t + 1.4);
  },
};

/* ---------- batidas prontas, criadas na hora (sem arquivo) ---------- */

export type DemoId = "casa" | "baile";
export const DEMOS: Record<DemoId, { name: string; bpm: number }> = {
  casa: { name: "Batida da casa", bpm: 124 },
  baile: { name: "Batida do baile", bpm: 130 },
};
export const DEMO_OFFSET_MS = 250;

/**
 * Duas músicas de 32 compassos, com introdução, subida, refrão ("drop"), respiro e refrão de novo:
 * "casa" é um house (Lá menor, Fá, Dó, Sol) e "baile" é um funk com grave 808 (Ré menor, Si bemol,
 * Fá, Dó). Andamentos diferentes de propósito, para o SYNC ter o que fazer.
 * Geradas num contexto de áudio "desligado" (mais rápido que tocar).
 */
export async function renderDemo(id: DemoId = "casa"): Promise<AudioBuffer> {
  const rate = 44100;
  const beat = 60 / DEMOS[id].bpm;
  const bars = 32;
  const lead = DEMO_OFFSET_MS / 1000;
  const dur = lead + bars * 4 * beat + 2;
  const ac = new OfflineAudioContext(2, Math.ceil(dur * rate), rate);
  const noise = noiseBuffer(ac);
  const comp = ac.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 4;
  comp.connect(ac.destination);
  const mixOut = ac.createGain();
  mixOut.gain.value = 0.8;
  mixOut.connect(comp);
  const house = id === "casa";
  const roots = house ? [55, 43.65, 65.41, 49] : [36.71, 29.14, 43.65, 32.7];
  const chords = house
    ? [
        [220, 261.63, 329.63],
        [174.61, 220, 261.63],
        [196, 261.63, 329.63],
        [196, 246.94, 293.66],
      ]
    : [
        [293.66, 349.23, 440],
        [233.08, 293.66, 349.23],
        [261.63, 349.23, 440],
        [261.63, 329.63, 392],
      ];
  // Cada compasso tem sua saída; quando ele já passou, a saída é desligada e o motor de áudio
  // para de calcular aquelas notas (senão milhares de filtros calados deixam tudo lento).
  const barOut: GainNode[] = [];
  const scheduleBar = (bar: number) => {
    const out = ac.createGain();
    out.connect(mixOut);
    barOut[bar] = out;
    const sec = bar < 8 ? "intro" : bar < 12 ? "sobe" : bar < 20 ? "drop" : bar < 24 ? "respiro" : "drop";
    const ch = Math.floor(bar / 2) % 4;
    const t0 = lead + bar * 4 * beat;
    if (house) {
      for (let b = 0; b < 4; b++) {
        const t = t0 + b * beat;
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
    } else {
      // Funk: tamborzão, grave 808 no refrão, baixo e um "pling" de sintetizador.
      if (sec !== "respiro") synth.tamborzao(ac, out, t0, beat, noise);
      else synth.hat(ac, out, t0, noise, true);
      if (sec === "drop" || sec === "sobe") {
        for (const [step, mult] of [
          [0, 1],
          [6, 1],
          [10, 2],
        ] as const)
          synth.bass(ac, out, t0 + (step * beat) / 4, roots[ch]! * mult * 2, beat * 0.5);
      }
      if (sec === "drop") synth.grave(ac, out, t0);
      if (sec !== "intro" || bar >= 4) {
        const notes = chords[ch]!;
        for (let k = 0; k < 8; k++) synth.stab(ac, out, t0 + (k * beat) / 2, [notes[k % 3]! * 2], beat * 0.3, sec === "drop" ? 0.7 : 0.45);
      }
      if (sec === "respiro") synth.stab(ac, out, t0, chords[ch]!, beat * 3.6, 0.8);
    }
    // Subida e caixa acelerando antes de cada refrão.
    if (bar === 11 || bar === 23) {
      synth.riser(ac, out, t0, 4 * beat, noise);
      for (let k = 0; k < 16; k++) synth.clap(ac, out, t0 + (k / 4) * beat, noise, 0.25 + k / 24);
    }
  };
  const quantum = (t: number) => (Math.floor((t * rate) / 128) * 128) / rate;
  for (let bar = 0; bar < Math.min(bars, 3); bar++) scheduleBar(bar);
  for (let bar = 1; bar < bars; bar++) {
    const at = quantum(lead + bar * 4 * beat);
    void ac.suspend(at).then(() => {
      if (bar + 2 < bars) scheduleBar(bar + 2);
      if (bar >= 3) barOut[bar - 3]?.disconnect();
      void ac.resume();
    });
  }
  return ac.startRendering();
}

/* ---------- o mestre (mistura dos dois decks e efeitos) ---------- */

/** Impulso de sala (ruído que vai sumindo) para o reverb, sem precisar de arquivo. */
function roomImpulse(ac: BaseAudioContext, seconds: number) {
  const len = Math.floor(ac.sampleRate * seconds);
  const b = ac.createBuffer(2, len, ac.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  return b;
}

/** Liga/desliga um caminho trocando os ganhos devagarinho (sem estalo). */
const fade = (g: GainNode, v: number, ac: BaseAudioContext) => g.gain.setTargetAtTime(v, ac.currentTime, 0.02);

export class DjMixer {
  readonly ac: AudioContext;
  readonly noise: AudioBuffer;
  /** Entrada de cada deck (o crossfader mexe nesses ganhos). */
  readonly inputs: [GainNode, GainNode];
  readonly decks: [DjDeck | null, DjDeck | null] = [null, null];
  /** 0 = só A, 1 = só B. */
  xfade = 0;
  readonly fxOn: Record<DjMasterFx, boolean> = { reverb: false, flanger: false, lofi: false, gate: false, karaoke: false };
  /** Mixagem automática em andamento (0 a 1) ou null. */
  automixing: { from: 0 | 1; progress: number } | null = null;

  private readonly buildHp: BiquadFilterNode;
  private readonly hp: BiquadFilterNode;
  private readonly lp: BiquadFilterNode;
  private readonly kNormal: GainNode;
  private readonly kCut: GainNode;
  private readonly lofiClean: GainNode;
  private readonly lofiWet: GainNode;
  private readonly flWet: GainNode;
  private readonly flLfo: OscillatorNode;
  private readonly gate: GainNode;
  private gateOsc: OscillatorNode | null = null;
  readonly shelf: BiquadFilterNode;
  private readonly delay: DelayNode;
  private readonly feedback: GainNode;
  private readonly echoWet: GainNode;
  private readonly revWet: GainNode;
  private readonly master: GainNode;
  readonly sfx: GainNode;
  readonly analyser: AnalyserNode;
  private readonly out: DynamicsCompressorNode;
  private echoLevel = 0;
  busyUntil = 0;
  private recorder: MediaRecorder | null = null;
  private recDest: MediaStreamAudioDestinationNode | null = null;
  private chunks: Blob[] = [];
  private automixTimer = 0;
  private automixSwap = 0;

  constructor(ac: AudioContext) {
    this.ac = ac;
    this.noise = noiseBuffer(ac);
    const mix = ac.createGain();
    this.inputs = [ac.createGain(), ac.createGain()];
    for (const g of this.inputs) g.connect(mix);
    this.setCrossfader(0);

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
    mix.connect(this.buildHp).connect(this.hp).connect(this.lp);

    // Karaokê: a voz costuma estar no meio (igual nos dois lados). Esquerda menos direita tira o
    // que é igual; o grave volta por um passa-baixa, senão o bumbo e o baixo somem junto.
    const kOut = ac.createGain();
    this.kNormal = ac.createGain();
    this.kCut = ac.createGain();
    this.kCut.gain.value = 0;
    this.lp.connect(this.kNormal).connect(kOut);
    const split = ac.createChannelSplitter(2);
    const inv = ac.createGain();
    inv.gain.value = -1;
    const side = ac.createGain();
    side.channelCount = 1;
    side.channelCountMode = "explicit";
    this.lp.connect(split);
    split.connect(side, 0);
    split.connect(inv, 1).connect(side);
    const lows = ac.createBiquadFilter();
    lows.type = "lowpass";
    lows.frequency.value = 160;
    this.lp.connect(lows);
    side.connect(this.kCut);
    lows.connect(this.kCut);
    this.kCut.connect(kOut);

    // Lo-fi: degraus no som (poucos "bits") e só o meio das frequências, como rádio velho.
    const lofiOut = ac.createGain();
    this.lofiClean = ac.createGain();
    this.lofiWet = ac.createGain();
    this.lofiWet.gain.value = 0;
    kOut.connect(this.lofiClean).connect(lofiOut);
    const crush = ac.createWaveShaper();
    const steps = 9;
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) curve[i] = Math.round(((i / 1023) * 2 - 1) * steps) / steps;
    crush.curve = curve;
    const radio = ac.createBiquadFilter();
    radio.type = "bandpass";
    radio.frequency.value = 1400;
    radio.Q.value = 0.6;
    kOut.connect(crush).connect(radio).connect(this.lofiWet).connect(lofiOut);

    // Flanger: uma cópia atrasada uns milissegundos, balançando devagar (o "avião passando").
    const flOut = ac.createGain();
    lofiOut.connect(flOut);
    const flDelay = ac.createDelay(0.05);
    flDelay.delayTime.value = 0.004;
    this.flLfo = ac.createOscillator();
    this.flLfo.frequency.value = 0.22;
    const flDepth = ac.createGain();
    flDepth.gain.value = 0.0032;
    this.flLfo.connect(flDepth).connect(flDelay.delayTime);
    this.flLfo.start();
    const flFb = ac.createGain();
    flFb.gain.value = 0.6;
    this.flWet = ac.createGain();
    this.flWet.gain.value = 0;
    lofiOut.connect(flDelay);
    flDelay.connect(flFb).connect(flDelay);
    flDelay.connect(this.flWet).connect(flOut);

    // Gate: corta o som no ritmo (colcheias), ligado na batida do deck que manda.
    this.gate = ac.createGain();
    flOut.connect(this.gate);

    this.shelf = ac.createBiquadFilter();
    this.shelf.type = "lowshelf";
    this.shelf.frequency.value = 130;
    this.shelf.gain.value = 0;
    this.gate.connect(this.shelf);

    this.master = ac.createGain();
    this.shelf.connect(this.master);
    this.delay = ac.createDelay(4);
    this.delay.delayTime.value = 0.36;
    this.feedback = ac.createGain();
    this.feedback.gain.value = 0.45;
    this.echoWet = ac.createGain();
    this.echoWet.gain.value = 0;
    this.shelf.connect(this.delay);
    this.delay.connect(this.feedback).connect(this.delay);
    this.delay.connect(this.echoWet).connect(this.master);
    const rev = ac.createConvolver();
    rev.buffer = roomImpulse(ac, 2.6);
    this.revWet = ac.createGain();
    this.revWet.gain.value = 0;
    this.shelf.connect(rev).connect(this.revWet).connect(this.master);

    this.sfx = ac.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.out = ac.createDynamicsCompressor();
    this.out.threshold.value = -8;
    this.out.ratio.value = 6;
    this.analyser = ac.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.75;
    this.master.connect(this.out);
    this.out.connect(this.analyser);
    this.out.connect(ac.destination);
  }

  /** O deck que manda (o que mais se ouve): é por ele que os efeitos acham a batida. */
  lead(): DjDeck | null {
    const [a, b] = this.decks;
    const pick = this.xfade < 0.5 ? [a, b] : [b, a];
    return pick.find((d) => d?.playing) ?? pick[0] ?? null;
  }

  /** Crossfader com curva de potência igual (o volume total não "afunda" no meio). */
  setCrossfader(x: number) {
    this.xfade = Math.max(0, Math.min(1, x));
    const t = this.ac.currentTime;
    this.inputs[0].gain.setTargetAtTime(Math.cos((this.xfade * Math.PI) / 2), t, 0.01);
    this.inputs[1].gain.setTargetAtTime(Math.sin((this.xfade * Math.PI) / 2), t, 0.01);
  }

  /** Filtro do DJ: -1 abafa (só grave), 0 normal, +1 afina (só agudo). */
  setFilter(x: number) {
    const t = this.ac.currentTime;
    const v = Math.max(-1, Math.min(1, x));
    const lp = v < -0.03 ? 22000 * Math.pow(180 / 22000, -v) : 22000;
    const hp = v > 0.03 ? 10 * Math.pow(3500 / 10, v) : 10;
    this.lp.frequency.setTargetAtTime(lp, t, 0.015);
    this.hp.frequency.setTargetAtTime(hp, t, 0.015);
  }
  /** Eco no tempo do deck que manda (três quartos de batida). 0 a 1. */
  setEcho(y: number) {
    const t = this.ac.currentTime;
    const lead = this.lead();
    if (lead) this.delay.delayTime.setTargetAtTime((lead.beatSec * 0.75) / lead.tempo, t, 0.05);
    this.echoLevel = Math.max(0, Math.min(1, y));
    this.echoWet.gain.setTargetAtTime(this.echoLevel * 0.8, t, 0.03);
    this.feedback.gain.setTargetAtTime(0.3 + this.echoLevel * 0.35, t, 0.03);
  }

  setFx(kind: DjMasterFx, on: boolean) {
    this.fxOn[kind] = on;
    const ac = this.ac;
    if (kind === "reverb") fade(this.revWet, on ? 0.55 : 0, ac);
    else if (kind === "flanger") fade(this.flWet, on ? 0.75 : 0, ac);
    else if (kind === "lofi") {
      fade(this.lofiWet, on ? 1.6 : 0, ac);
      fade(this.lofiClean, on ? 0 : 1, ac);
    } else if (kind === "karaoke") {
      fade(this.kCut, on ? 1.4 : 0, ac);
      fade(this.kNormal, on ? 0 : 1, ac);
    } else this.setGate(on);
  }
  private setGate(on: boolean) {
    const ac = this.ac;
    try {
      this.gateOsc?.stop();
    } catch {
      /* já parado */
    }
    this.gateOsc?.disconnect();
    this.gateOsc = null;
    const g = this.gate.gain;
    g.cancelScheduledValues(ac.currentTime);
    if (!on) {
      g.setTargetAtTime(1, ac.currentTime, 0.01);
      return;
    }
    const lead = this.lead();
    const beat = lead ? lead.beatSec / lead.tempo : 0.5;
    // Onda quadrada de colcheias, começando na próxima batida: abre e fecha o som no ritmo.
    const osc = ac.createOscillator();
    osc.type = "square";
    osc.frequency.value = 2 / beat;
    const depth = ac.createGain();
    depth.gain.value = 0.5;
    osc.connect(depth).connect(g);
    const start = ac.currentTime + (lead?.playing ? lead.untilNext(1) : 0);
    g.setValueAtTime(0.5, start);
    osc.start(start);
    this.gateOsc = osc;
  }

  /** A mistura some num eco e volta no próximo compasso. */
  echoOut(): boolean {
    const lead = this.lead();
    const t = this.ac.currentTime;
    if (!lead?.playing || t < this.busyUntil) return false;
    const back = lead.untilNext(4, 1.2);
    const level = this.echoLevel;
    this.setEcho(1);
    this.feedback.gain.setTargetAtTime(0.62, t, 0.02);
    // Corta a música logo depois de mandar para o eco (o eco continua soando sozinho).
    for (const d of this.decks) d?.duck(back);
    this.busyUntil = t + back;
    window.setTimeout(() => this.setEcho(level), back * 1000);
    return true;
  }

  /** Build-up: sobe por 2 compassos (filtro abrindo, chiado, caixa acelerando) e explode no 1. */
  build(onDrop?: () => void): boolean {
    const lead = this.lead();
    const t = this.ac.currentTime;
    if (!lead?.playing || t < this.busyUntil) return false;
    const beat = lead.beatSec / lead.tempo;
    const len = lead.untilNext(4, 6 * beat);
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

  /**
   * Pad de bateria: cai na semicolcheia mais perto da música (fica no ritmo mesmo com o dedo um
   * pouco fora). Se a gravação de batida está ligada, o toque entra no loop.
   */
  pad(kind: DjPad) {
    const lead = this.lead();
    const now = this.ac.currentTime;
    let t = now + 0.005;
    if (lead?.playing) {
      const b = lead.beatAt().beat;
      const q = Math.round(b / 0.25) * 0.25;
      t = Math.max(now + 0.005, now + ((q - b) * lead.beatSec) / lead.tempo);
      if (this.padRec) this.padRec.events.push({ kind, beat: ((q % 4) + 4) % 4 });
    }
    this.playPad(kind, t);
  }
  private playPad(kind: DjPad, t: number) {
    const ac = this.ac;
    const out = this.sfx;
    const lead = this.lead();
    const beat = lead ? lead.beatSec / lead.tempo : 0.5;
    if (kind === "bumbo") synth.kick(ac, out, t);
    else if (kind === "caixa") synth.clap(ac, out, t, this.noise);
    else if (kind === "chimbal") synth.hat(ac, out, t, this.noise, false, 1.3);
    else if (kind === "aberto") synth.hat(ac, out, t, this.noise, true, 1.2);
    else if (kind === "aro") synth.rim(ac, out, t);
    else if (kind === "ee" || kind === "oo") synth.vox(ac, out, t, kind === "ee" ? "e" : "o", beat * 0.8);
    else synth.stab(ac, out, t, [261.63, 329.63, 392], beat * 0.4, 1.3);
  }

  /** Gravação de batida: 1 compasso de pads, que depois fica repetindo junto com a música. */
  padRec: { events: PadHit[]; fromBeat: number; untilBeat: number } | null = null;
  padLoop: PadHit[] = [];
  private loopTimer = 0;
  private loopNextBeat = -1;
  padRecord(): boolean {
    const lead = this.lead();
    if (!lead?.playing) return false;
    const b = lead.beatAt().beat;
    this.padLoop = [];
    this.padRec = { events: [], fromBeat: b, untilBeat: b + 4 };
    if (!this.loopTimer) this.loopTimer = window.setInterval(() => this.loopTick(), 40);
    return true;
  }
  /** 0 a 1: quanto do compasso de gravação já passou (null se não está gravando). */
  padRecProgress(): number | null {
    const lead = this.lead();
    if (!this.padRec || !lead) return null;
    return Math.max(0, Math.min(1, (lead.beatAt().beat - this.padRec.fromBeat) / 4));
  }
  padClear() {
    this.padLoop = [];
    this.padRec = null;
  }
  private loopTick() {
    const lead = this.lead();
    if (!lead?.playing) {
      this.loopNextBeat = -1;
      return;
    }
    const b = lead.beatAt().beat;
    if (this.padRec && b >= this.padRec.untilBeat) {
      this.padLoop = this.padRec.events;
      this.padRec = null;
      this.loopNextBeat = b;
    }
    // Começo, pulo na música (marcação, troca de disco) ou volta: recomeça a contar daqui.
    if (!this.padLoop.length || this.loopNextBeat < 0 || Math.abs(this.loopNextBeat - b) > 1) {
      this.loopNextBeat = b;
      if (!this.padLoop.length) return;
    }
    const end = b + (0.15 * lead.tempo) / lead.beatSec;
    for (const ev of this.padLoop) {
      let k = Math.floor((this.loopNextBeat - ev.beat) / 4) * 4 + ev.beat;
      while (k <= this.loopNextBeat) k += 4;
      for (; k <= end; k += 4) {
        const t = this.ac.currentTime + ((k - b) * lead.beatSec) / lead.tempo;
        this.playPad(ev.kind, Math.max(this.ac.currentTime, t));
      }
    }
    this.loopNextBeat = end;
  }

  /** Gritos gravados no microfone (dois espaços). */
  readonly shouts: (AudioBuffer | null)[] = [null, null];
  playShout(i: number) {
    const b = this.shouts[i];
    if (!b) return;
    const src = this.ac.createBufferSource();
    src.buffer = b;
    const g = this.ac.createGain();
    g.gain.value = 1.4;
    // Passa pelo mestre (pega eco, reverb e filtro) e entra na gravação do set.
    src.connect(g).connect(this.shelf);
    src.start();
  }

  /** O som que sai da mesa, para gravar vídeo junto com a imagem. */
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  outputStream(): MediaStream {
    if (!this.streamDest) {
      this.streamDest = this.ac.createMediaStreamDestination();
      this.out.connect(this.streamDest);
    }
    return this.streamDest.stream;
  }

  sample(kind: DjSample) {
    const t = this.ac.currentTime + 0.005;
    const out = this.sfx;
    const lead = this.lead();
    const beat = lead ? lead.beatSec / lead.tempo : 0.5;
    if (kind === "buzina") synth.buzina(this.ac, out, t);
    else if (kind === "sirene") synth.sirene(this.ac, out, t);
    else if (kind === "laser") synth.laser(this.ac, out, t);
    else if (kind === "palmas") for (let k = 0; k < 4; k++) synth.clap(this.ac, out, t + k * beat * 0.5, this.noise, 0.9);
    else if (kind === "galera") synth.galera(this.ac, out, t, this.noise);
    else if (kind === "tamborzao") synth.tamborzao(this.ac, out, t + (lead?.playing ? lead.untilNext(1) : 0), beat, this.noise);
    else if (kind === "grave") synth.grave(this.ac, out, t);
    else synth.boom(this.ac, out, t, this.noise);
  }

  /**
   * Mixagem automática, do jeito dos DJs: a outra música entra no começo de um compasso, no mesmo
   * andamento; o crossfader passa devagar por 4 compassos e, na metade, os graves trocam de lugar
   * (nunca dois baixos ao mesmo tempo). No fim, a música de antes para.
   * `bars`: 4 é a passagem devagar; 1 é a passagem rápida (entra já na próxima batida).
   */
  automix(onDone?: () => void, bars = 4): boolean {
    const from = (this.xfade < 0.5 ? 0 : 1) as 0 | 1;
    const to = (1 - from) as 0 | 1;
    const A = this.decks[from];
    const B = this.decks[to];
    if (!A?.playing || !B || this.automixing) return false;
    const ac = this.ac;
    B.syncTempo(A);
    const beat = A.beatSec / A.tempo;
    let wait = 0;
    if (!B.playing) {
      wait = bars >= 4 ? A.untilNext(4, 0.6) : A.untilNext(1, 0.05);
      B.playAt(ac.currentTime + wait, B.cues[0] ?? B.offsetMs / 1000);
    } else B.syncPhase(A);
    const len = bars * 4 * beat;
    B.setEq("low", -1);
    this.automixSwap = window.setTimeout(() => {
      // Metade da passagem: troca os graves.
      A.setEq("low", -1);
      B.setEq("low", 0);
    }, (wait + len / 2) * 1000);
    this.automixing = { from, progress: 0 };
    const t0 = performance.now() + wait * 1000;
    window.clearInterval(this.automixTimer);
    this.automixTimer = window.setInterval(() => {
      const p = Math.max(0, Math.min(1, (performance.now() - t0) / (len * 1000)));
      this.automixing = { from, progress: p };
      this.setCrossfader(from === 0 ? p : 1 - p);
      if (p >= 1) {
        window.clearInterval(this.automixTimer);
        this.automixing = null;
        A.pause();
        A.setEq("low", 0);
        onDone?.();
      }
    }, 40);
    return true;
  }
  /**
   * Corte seco: o crossfader pula de uma vez para o outro disco. Se o outro disco estiver parado,
   * ele entra na próxima batida (no mesmo andamento) e o corte acontece nessa hora. O disco de
   * antes continua tocando por baixo, mudo, para dar para cortar de volta na hora.
   */
  cut(onDone?: () => void): boolean {
    const from = (this.xfade < 0.5 ? 0 : 1) as 0 | 1;
    const to = (1 - from) as 0 | 1;
    const A = this.decks[from];
    const B = this.decks[to];
    if (!B || (!A?.playing && !B.playing)) return false;
    this.cancelAutomix();
    window.clearTimeout(this.cutTimer);
    const go = () => {
      this.setCrossfader(to);
      onDone?.();
    };
    if (B.playing) {
      if (A?.playing) {
        B.syncTempo(A);
        B.syncPhase(A);
      }
      go();
      return true;
    }
    // Só o A toca: o B entra na batida seguinte.
    B.syncTempo(A!);
    const wait = A!.untilNext(1, 0.03);
    B.playAt(this.ac.currentTime + wait, B.cues[0] ?? B.offsetMs / 1000);
    this.cutTimer = window.setTimeout(go, wait * 1000);
    return true;
  }
  private cutTimer = 0;

  cancelAutomix() {
    if (!this.automixing) return;
    window.clearInterval(this.automixTimer);
    window.clearTimeout(this.automixSwap);
    this.automixing = null;
    for (const d of this.decks) d?.setEq("low", 0);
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

  /** Põe uma música num deck (a que estava lá sai). */
  load(index: 0 | 1, buffer: AudioBuffer, bpm: number, offsetMs: number, name: string): DjDeck {
    this.cancelAutomix();
    this.decks[index]?.dispose();
    const d = new DjDeck(this, index, buffer, bpm, offsetMs, name);
    this.decks[index] = d;
    return d;
  }

  dispose() {
    this.cancelAutomix();
    window.clearInterval(this.loopTimer);
    for (const d of this.decks) d?.dispose();
    try {
      this.gateOsc?.stop();
      this.flLfo.stop();
    } catch {
      /* já parado */
    }
    if (this.recorder) void this.recordStop();
    try {
      this.out.disconnect();
      this.master.disconnect();
    } catch {
      /* já desligado */
    }
  }
}

/* ---------- um deck ---------- */

/** Janela do troca-tom (segundos): maior soa mais liso, menor atrasa menos. */
const SHIFT_WINDOW = 0.08;
const EQ_FREQ: Record<EqBand, number> = { low: 220, mid: 1000, high: 3500 };

export class DjDeck {
  readonly mixer: DjMixer;
  readonly ac: AudioContext;
  readonly index: 0 | 1;
  readonly name: string;
  readonly buffer: AudioBuffer;
  private readonly reversed: AudioBuffer;
  /** Andamento e primeira batida (ms do começo da música). */
  readonly bpm: number;
  readonly offsetMs: number;
  /** Volume da onda a cada 10 ms (para desenhar), de 0 a 1. */
  readonly peaks: Float32Array;
  /** Quatro marcações (hot cues), em segundos da música. */
  readonly cues: (number | null)[] = [null, null, null, null];
  readonly eq: Record<EqBand, number> = { low: 0, mid: 0, high: 0 };
  volume = 1;
  /** Loop fixo ligado (em batidas) ou null. */
  looping: number | null = null;

  private readonly bus: GainNode;
  private readonly eqNodes: Record<EqBand, BiquadFilterNode>;
  private readonly vol: GainNode;
  private readonly duckGain: GainNode;
  /** Tom (em semitons), sem mudar a velocidade. */
  key = 0;
  private readonly keyDry: GainNode;
  private readonly keyWet: GainNode;
  private readonly shifters: { src: AudioBufferSourceNode; depth: GainNode }[] = [];
  private main: AudioBufferSourceNode | null = null;
  private readonly mainGain: GainNode;
  private rate = 1;
  private anchorPos = 0;
  private anchorCtx = 0;
  playing = false;
  private slip = 0;
  private roll: AudioBufferSourceNode | null = null;
  private scratchTimer = 0;
  private scratchPos = 0;
  private scratchSpeed = 0;
  private busyUntil = 0;
  onEnd?: () => void;

  constructor(mixer: DjMixer, index: 0 | 1, buffer: AudioBuffer, bpm: number, offsetMs: number, name: string) {
    this.mixer = mixer;
    this.ac = mixer.ac;
    this.index = index;
    this.name = name;
    this.buffer = buffer;
    this.reversed = reversedCopy(this.ac, buffer);
    this.bpm = bpm >= 60 && bpm <= 200 ? bpm : 120;
    this.offsetMs = offsetMs;
    const ac = this.ac;
    this.bus = ac.createGain();
    this.mainGain = ac.createGain();
    this.mainGain.connect(this.bus);
    const mk = (band: EqBand) => {
      const f = ac.createBiquadFilter();
      f.type = band === "low" ? "lowshelf" : band === "mid" ? "peaking" : "highshelf";
      f.frequency.value = EQ_FREQ[band];
      if (band === "mid") f.Q.value = 0.7;
      return f;
    };
    this.eqNodes = { low: mk("low"), mid: mk("mid"), high: mk("high") };
    this.vol = ac.createGain();
    this.duckGain = ac.createGain();
    // Troca de tom sem mudar a velocidade: duas cópias atrasadas, com o atraso andando sem parar
    // (a música "escorrega" para cima ou para baixo) e trocando de uma para outra sem emenda.
    const keyIn = ac.createGain();
    this.keyDry = ac.createGain();
    this.keyWet = ac.createGain();
    this.keyWet.gain.value = 0;
    this.bus.connect(keyIn);
    keyIn.connect(this.keyDry).connect(this.eqNodes.low);
    this.keyWet.connect(this.eqNodes.low);
    const saw = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const sd = saw.getChannelData(0);
    for (let i = 0; i < sd.length; i++) sd[i] = (i / sd.length) * 2 - 1;
    const fadeCurve = new Float32Array(512);
    for (let i = 0; i < 512; i++) fadeCurve[i] = (1 + Math.cos(Math.PI * ((i / 511) * 2 - 1))) / 2;
    for (const phase of [0, 0.5]) {
      const src = ac.createBufferSource();
      src.buffer = saw;
      src.loop = true;
      src.playbackRate.value = 0;
      const delay = ac.createDelay(1);
      delay.delayTime.value = SHIFT_WINDOW / 2;
      const depth = ac.createGain();
      depth.gain.value = 0;
      src.connect(depth).connect(delay.delayTime);
      const shaper = ac.createWaveShaper();
      shaper.curve = fadeCurve;
      const fadeG = ac.createGain();
      fadeG.gain.value = 0;
      src.connect(shaper).connect(fadeG.gain);
      keyIn.connect(delay).connect(fadeG).connect(this.keyWet);
      src.start(0, phase);
      this.shifters.push({ src, depth });
    }
    this.bus.disconnect();
    this.bus.connect(keyIn);
    this.eqNodes.low.connect(this.eqNodes.mid).connect(this.eqNodes.high).connect(this.vol).connect(this.duckGain).connect(mixer.inputs[index]);
    // Onda para a tela: maior volume a cada 10 ms.
    const blk = Math.max(1, Math.round(buffer.sampleRate / 100));
    const n = Math.ceil(buffer.length / blk);
    const peaks = new Float32Array(n);
    const chs = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
    let top = 1e-6;
    for (let k = 0; k < n; k++) {
      let m = 0;
      const end = Math.min(buffer.length, (k + 1) * blk);
      for (const ch of chs) for (let i = k * blk; i < end; i += 4) m = Math.max(m, Math.abs(ch[i]!));
      peaks[k] = m;
      top = Math.max(top, m);
    }
    for (let k = 0; k < n; k++) peaks[k] = peaks[k]! / top;
    this.peaks = peaks;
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
  /** Andamento que se ouve agora (com a velocidade). */
  get liveBpm() {
    return this.bpm * this.rate;
  }

  /** Onde a música está (segundos da música), mesmo durante loops e scratch (modo "slip"). */
  position(): number {
    if (!this.playing) return this.anchorPos;
    return Math.max(0, Math.min(this.buffer.duration, this.anchorPos + (this.ac.currentTime - this.anchorCtx) * this.rate));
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
  untilNext(every: number, atLeast = 0) {
    const b = this.beatAt().beat;
    let next = Math.ceil((b + 0.02) / every) * every;
    while (((next - b) * this.beatSec) / this.rate < atLeast) next += every;
    return ((next - b) * this.beatSec) / this.rate;
  }

  private startMain(when: number, from: number) {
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
    // Antes de começar, a posição fica parada em `from` (anchorCtx no futuro dá posição menor).
    this.anchorCtx = when;
    this.anchorPos = from;
    src.start(when, Math.max(0, Math.min(this.buffer.duration - 0.01, from)));
    this.main = src;
    this.playing = true;
  }
  play() {
    if (this.playing) return;
    if (this.ac.state === "suspended") void this.ac.resume();
    if (this.anchorPos >= this.buffer.duration - 0.05) this.anchorPos = 0;
    this.startMain(this.ac.currentTime, this.anchorPos);
  }
  /** Começa numa hora exata do relógio do áudio, num ponto da música (para entrar no compasso). */
  playAt(when: number, from: number) {
    this.stopMain();
    this.startMain(Math.max(this.ac.currentTime, when), from);
  }
  private stopMain() {
    const m = this.main;
    this.main = null;
    try {
      m?.stop();
    } catch {
      /* já parado */
    }
  }
  pause() {
    if (!this.playing) return;
    this.anchorPos = Math.max(0, this.position());
    this.playing = false;
    this.stopMain();
    this.rollStop();
  }
  /** Pula para um ponto da música. Tocando, mantém o "balanço": cai na mesma fração da batida. */
  seek(pos: number, keepPhase = true) {
    let target = Math.max(0, Math.min(this.buffer.duration - 0.05, pos));
    if (keepPhase && this.playing) {
      const here = this.beatAt().phase;
      const there = this.beatAt(target).phase;
      let d = here - there;
      if (d < 0) d += 1;
      target += d * this.beatSec;
      if (target > this.buffer.duration - 0.05) target -= this.beatSec;
    }
    if (this.playing) {
      const loop = this.looping;
      this.rollStop();
      this.stopMain();
      this.startMain(this.ac.currentTime, target);
      if (loop) this.loopToggle(loop);
    } else this.anchorPos = target;
  }

  /** Velocidade (0,8 a 1,2): muda andamento e tom juntos, como num toca-discos. */
  setTempo(r: number) {
    const rate = Math.max(0.8, Math.min(1.2, r));
    // Se a música ainda vai começar (entrada marcada para o compasso), só troca a velocidade.
    if (!this.playing || this.anchorCtx <= this.ac.currentTime) {
      this.anchorPos = this.position();
      this.anchorCtx = this.ac.currentTime;
    }
    this.rate = rate;
    this.main?.playbackRate.setValueAtTime(rate, this.ac.currentTime);
    this.roll?.playbackRate.setValueAtTime(rate, this.ac.currentTime);
  }
  /** SYNC (1ª parte): mesmo andamento do outro deck. */
  syncTempo(other: DjDeck) {
    this.setTempo(other.liveBpm / this.bpm);
  }
  /** SYNC (2ª parte): batidas juntas — anda o mínimo possível para cair junto do outro. */
  syncPhase(other: DjDeck) {
    if (!this.playing || !other.playing) return;
    let d = other.beatAt().phase - this.beatAt().phase;
    if (d > 0.5) d -= 1;
    if (d < -0.5) d += 1;
    this.seek(this.position() + d * this.beatSec, false);
  }
  sync(other: DjDeck) {
    this.syncTempo(other);
    this.syncPhase(other);
  }

  /** EQ de -1 (corta tudo, o "kill") a +0,5 (reforça). */
  setEq(band: EqBand, v: number) {
    const val = Math.max(-1, Math.min(0.5, v));
    this.eq[band] = val;
    const db = val <= -0.98 ? -40 : val < 0 ? val * 26 : val * 12;
    this.eqNodes[band].gain.setTargetAtTime(db, this.ac.currentTime, 0.012);
  }
  /** Tom de -4 a +4 semitons, sem mexer na velocidade (junta com a velocidade para "travar o tom"). */
  setKey(semitones: number) {
    const k = Math.max(-4, Math.min(4, Math.round(semitones)));
    this.key = k;
    const t = this.ac.currentTime;
    const r = Math.pow(2, k / 12);
    this.keyDry.gain.setTargetAtTime(k === 0 ? 1 : 0, t, 0.015);
    this.keyWet.gain.setTargetAtTime(k === 0 ? 0 : 1, t, 0.015);
    for (const s of this.shifters) {
      s.src.playbackRate.setValueAtTime(Math.abs(r - 1) / SHIFT_WINDOW, t);
      s.depth.gain.setValueAtTime(((r > 1 ? -1 : 1) * SHIFT_WINDOW) / 2, t);
    }
  }
  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    this.vol.gain.setTargetAtTime(this.volume, this.ac.currentTime, 0.012);
  }
  /** Some por um tempo (para o "some no eco") e volta. */
  duck(seconds: number) {
    const g = this.duckGain.gain;
    const t = this.ac.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0, t + 0.04, 0.01);
    g.setTargetAtTime(1, t + seconds, 0.004);
  }

  /** Hot cue: vazio, marca aqui (na batida mais perto); marcado, pula para lá. */
  cue(i: number): "set" | "jump" {
    const c = this.cues[i];
    if (c === null || c === undefined) {
      const pos = this.position();
      const { beat } = this.beatAt(pos);
      const q = (Math.round(beat) * this.beatSec * 1000 + this.offsetMs) / 1000;
      this.cues[i] = Math.max(0, Math.abs(q - pos) < this.beatSec / 2 ? q : pos);
      return "set";
    }
    if (!this.playing) {
      this.anchorPos = c;
      this.play();
    } else this.seek(c);
    return "jump";
  }
  clearCue(i: number) {
    this.cues[i] = null;
  }

  private slipIn() {
    this.slip++;
    this.mainGain.gain.setTargetAtTime(0, this.ac.currentTime, 0.004);
  }
  private slipOut() {
    this.slip = Math.max(0, this.slip - 1);
    if (this.slip === 0) this.mainGain.gain.setTargetAtTime(1, this.ac.currentTime, 0.004);
  }

  /** Loop de batida: repete o pedaço de `beats` batidas (segurando, ou ligado até desligar). */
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
    src.start(this.ac.currentTime, Math.max(start, Math.min(pos, src.loopEnd - 0.001)));
    this.roll = src;
    this.slipIn();
  }
  rollStop() {
    const r = this.roll;
    if (!r) return;
    this.roll = null;
    this.looping = null;
    r.stop();
    this.slipOut();
  }
  /** Loop fixo (fica repetindo até apertar de novo). */
  loopToggle(beats: number) {
    if (this.looping === beats) {
      this.rollStop();
      return;
    }
    this.rollStart(beats);
    if (this.roll) this.looping = beats;
  }

  /** Scratch de verdade: enquanto a mão está no disco, a música toca na velocidade (e no sentido) da mão. */
  scratchStart() {
    if (!this.playing || this.scratchTimer) return;
    this.scratchPos = this.position();
    this.scratchSpeed = 0;
    this.slipIn();
    const grain = 0.045;
    const step = 0.03;
    this.scratchTimer = window.setInterval(() => {
      const v = this.scratchSpeed;
      this.scratchPos = Math.max(0, Math.min(this.buffer.duration - 0.05, this.scratchPos + v * step));
      if (Math.abs(v) < 0.06) return;
      const t = this.ac.currentTime;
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

  /** Freio (o disco para) ou spinback (gira para trás); a música volta no próximo compasso. */
  stopFx(kind: "freio" | "spinback"): boolean {
    if (!this.playing) return false;
    const t = this.ac.currentTime;
    if (t < this.busyUntil) return false;
    const pos = this.position();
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

  dispose() {
    this.onEnd = undefined;
    for (const s of this.shifters) s.src.stop();
    this.scratchEnd();
    this.rollStop();
    this.pause();
    try {
      this.duckGain.disconnect();
    } catch {
      /* já desligado */
    }
  }
}
