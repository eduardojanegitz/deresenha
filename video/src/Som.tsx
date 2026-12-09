import { Audio } from "@remotion/media";
import { Sequence, interpolate, staticFile } from "remotion";
import NARRACAO from "./narracao.json";
import DURACAO from "./narracao-duracao.json";
import { TOTAL } from "./tempo";

export type Efeito = "carimbo" | "pop" | "whoosh" | "toque" | "tique" | "taque" | "grilo" | "plim" | "coracao" | "tecla";

/** Efeito sonoro avulso num quadro da cena (o quadro é relativo à cena em que está). */
export function Som({ efeito, em, volume = 0.7 }: { efeito: Efeito; em: number; volume?: number }) {
  return (
    <Sequence from={em} durationInFrames={78} layout="none" name={`som: ${efeito}`}>
      <Audio src={staticFile(`audio/sfx-${efeito}.wav`)} volume={volume} />
    </Sequence>
  );
}

const FALAS = NARRACAO.map((n) => ({ ...n, fim: n.inicio + ((DURACAO as Record<string, number>)[n.id] ?? 120) }));

/** Quanto a narração está falando neste quadro (0..1, com rampas), para abaixar a trilha. */
function falando(f: number) {
  let v = 0;
  for (const n of FALAS) v = Math.max(v, interpolate(f, [n.inicio - 10, n.inicio, n.fim, n.fim + 16], [0, 1, 1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }));
  return v;
}

/** Trilha + narração do vídeo inteiro. A trilha abaixa sozinha enquanto a voz fala. */
export function TrilhaENarracao({ volumeTrilha = 0.62, volumeVoz = 1 }: { volumeTrilha?: number; volumeVoz?: number }) {
  return (
    <>
      <Audio src={staticFile("audio/trilha.wav")} volume={(f) => volumeTrilha * (1 - 0.55 * falando(f)) * interpolate(f, [TOTAL - 50, TOTAL], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} />
      {FALAS.map((n) => (
        <Sequence key={n.id} from={n.inicio} durationInFrames={n.fim - n.inicio + 30} layout="none" name={`voz: ${n.texto}`}>
          <Audio src={staticFile(`voz/${n.id}.mp3`)} volume={volumeVoz} />
        </Sequence>
      ))}
    </>
  );
}
