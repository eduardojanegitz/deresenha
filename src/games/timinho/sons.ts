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
