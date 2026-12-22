import type { FilmTimeline } from "./script";

/**
 * Trilha do filme, gerada na hora: batida, baixo e acordes em 120 BPM, com um impacto em cada
 * troca de cena. Original por construção, então o vídeo pode ser postado sem aviso de direitos.
 */
const BEAT = 0.5;
/** I V vi IV em dó: baixo e acorde de cada compasso. */
const CHORDS = [
  [48, 64, 67, 72],
  [43, 62, 67, 71],
  [45, 64, 69, 72],
  [41, 65, 69, 72],
];
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export async function renderMusic(line: FilmTimeline): Promise<AudioBuffer> {
  const rate = 44100;
  const ac = new OfflineAudioContext(2, Math.ceil(line.total * rate), rate);
  const master = ac.createDynamicsCompressor();
  const fade = ac.createGain();
  master.connect(fade).connect(ac.destination);
  fade.gain.setValueAtTime(0.8, Math.max(0, line.total - 1.2));
  fade.gain.linearRampToValueAtTime(0.0001, line.total);

  const noise = ac.createBuffer(1, rate, rate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const tone = (f: number, at: number, dur: number, gain: number, type: OscillatorType, to?: number) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + dur);
  };
  const hiss = (at: number, dur: number, gain: number, freq: number) => {
    const s = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    const g = ac.createGain();
    s.buffer = noise;
    f.type = "highpass";
    f.frequency.value = freq;
    g.gain.setValueAtTime(gain, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f).connect(g).connect(master);
    s.start(at, 0, dur);
  };

  const beats = Math.floor(line.total / BEAT);
  for (let b = 0; b < beats; b++) {
    const at = b * BEAT;
    const chord = CHORDS[Math.floor(b / 4) % CHORDS.length]!;
    tone(150, at, 0.2, 0.8, "sine", 45);
    if (b % 2 === 1) hiss(at, 0.14, 0.32, 1500);
    hiss(at + BEAT / 2, 0.05, 0.13, 7000);
    tone(hz(chord[0]!), at + (b % 4 === 3 ? BEAT / 2 : 0), 0.32, 0.32, "triangle");
    // Acorde no contratempo e uma melodia que sobe pelas notas dele.
    for (const n of chord.slice(1)) tone(hz(n), at + BEAT / 2, 0.2, 0.06, "square");
    if (b >= 4) tone(hz(chord[1 + (b % 3)]! + 12), at, 0.24, 0.1, "triangle");
  }
  for (const s of line.scenes.slice(1)) {
    hiss(s.start, 0.5, 0.26, 3000);
    tone(hz(84), s.start, 0.3, 0.1, "triangle", hz(96));
  }
  return ac.startRendering();
}
