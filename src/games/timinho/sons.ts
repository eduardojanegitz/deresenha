import type { Note } from "@/ui/sound";
import type { Raridade } from "@/engine/timinho-baralho";

/** Sons do Timinho: brinquedo de mesa. Sintetizados na hora, como todos os do site. */
export const SONS = {
  dado: [0, 0.07, 0.15, 0.25, 0.38].map((at, i): Note => [240 - i * 18, at, 0.035, "square", 0.05]),
  rasga: [
    [2100, 0, 0.02, "sawtooth", 0.025],
    [1500, 0.012, 0.025, "square", 0.02],
  ],
  abriu: [
    [1800, 0, 0.03, "sawtooth", 0.03],
    [1100, 0.03, 0.05, "sawtooth", 0.03],
    [523, 0.08, 0.1, "triangle"],
    [784, 0.15, 0.16, "triangle"],
  ],
  treme: [
    [130, 0, 0.05, "triangle", 0.12],
    [138, 0.09, 0.05, "triangle", 0.12],
  ],
  cai: [
    [190, 0, 0.06, "triangle", 0.2],
    [95, 0.03, 0.14, "sine", 0.24],
  ],
  pula: [
    [392, 0, 0.07, "triangle"],
    [587, 0.06, 0.07, "triangle"],
    [880, 0.12, 0.14, "triangle", 0.1],
  ],
  poxa: [
    [330, 0, 0.14, "triangle", 0.1],
    [277, 0.13, 0.26, "triangle", 0.1],
  ],
  apito: [0, 0.03, 0.06, 0.09, 0.12, 0.15, 0.18].map((at, i): Note => [i % 2 ? 2350 : 2150, at, 0.045, "square", 0.028]),
  fimDeJogo: [0, 0.32, 0.64].flatMap((ini, k) => Array.from({ length: k === 2 ? 14 : 7 }, (_, i): Note => [i % 2 ? 2350 : 2150, ini + i * 0.03, 0.045, "square", 0.028])),
  chute: [
    [210, 0, 0.05, "triangle", 0.2],
    [820, 0, 0.02, "square", 0.03],
  ],
  toque: [[340, 0, 0.035, "triangle", 0.1]],
  trombada: [
    [620, 0, 0.022, "square", 0.028],
    [310, 0.004, 0.04, "triangle", 0.09],
  ],
  rede: [
    [1300, 0, 0.05, "sawtooth", 0.02],
    [900, 0.04, 0.07, "sawtooth", 0.018],
  ],
  gol: [
    ...[392, 523, 659, 784].map((f, i): Note => [f, i * 0.06, 0.14, "triangle", 0.13]),
    ...[523, 659, 784, 1047].map((f): Note => [f, 0.28, 0.75, "triangle", 0.07]),
    [130, 0.28, 0.3, "sine", 0.2],
  ],
  golDeles: [
    [294, 0, 0.16, "triangle", 0.1],
    [262, 0.15, 0.16, "triangle", 0.1],
    [208, 0.3, 0.36, "triangle", 0.1],
  ],
  defesa: [
    [240, 0, 0.05, "triangle", 0.2],
    [659, 0.09, 0.09, "triangle"],
    [988, 0.17, 0.2, "triangle"],
  ],
  cartao: [
    [440, 0, 0.12, "square", 0.04],
    [311, 0.14, 0.32, "square", 0.04],
  ],
  recado: [
    [880, 0, 0.06, "sine", 0.09],
    [1175, 0.07, 0.1, "sine", 0.09],
  ],
  placa: [
    [900, 0, 0.015, "square", 0.035],
    [560, 0.09, 0.02, "square", 0.045],
  ],
  festa: [523, 523, 523, 698, 880, 784, 698, 880, 1047].map((f, i): Note => [f, [0, 0.12, 0.24, 0.36, 0.6, 0.84, 0.96, 1.08, 1.32][i]!, i === 8 ? 0.8 : 0.16, "triangle", 0.12]),
  arrasta: [
    [120, 0, 0.09, "sawtooth", 0.03],
    [105, 0.14, 0.12, "sawtooth", 0.025],
  ],
} satisfies Record<string, readonly Note[]>;

/** Quanto mais rara, mais comprida a fanfarra. */
export const SOM_RARIDADE: Record<Raridade, readonly Note[]> = {
  bagre: [
    [220, 0, 0.1, "sawtooth", 0.035],
    [175, 0.1, 0.18, "sawtooth", 0.035],
  ],
  titular: [
    [523, 0, 0.09, "triangle"],
    [659, 0.08, 0.16, "triangle"],
  ],
  craque: [
    [523, 0, 0.09, "triangle"],
    [784, 0.08, 0.09, "triangle"],
    [1047, 0.16, 0.12, "triangle"],
    [2093, 0.24, 0.4, "sine", 0.05],
  ],
  lenda: [523, 659, 784, 1047, 1319, 1568, 2093].map((f, i): Note => [f, i * 0.075, i === 6 ? 0.7 : 0.16, "triangle", 0.1]),
};
