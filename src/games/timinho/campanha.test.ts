import { describe, expect, it } from "vitest";
import { TIMINHO_EXEMPLO } from "@/content/timinho-exemplo";
import { verBaralho } from "@/engine/timinho-convocacao";
import { completo, novaCampanha, reduceCampanha, sorteioDe, timeDe, VAGAS, verCarta, fotografar } from "@/engine/timinho";
import { simular } from "@/engine/timinho-partida";
import { timeParaJogar, timeSchema } from "@/engine/timinho-time";
import { FASES } from "@/engine/timinho-partida";
import { ausentesEm } from "./encenar";
import { fotoDaSala } from "./fotoDaSala";

const foto = fotoDaSala(verBaralho(TIMINHO_EXEMPLO, "leo"));
function montar(seed: number) {
  let c = novaCampanha(foto, seed, "raca");
  while (!completo(c)) {
    c = reduceCampanha(c, { type: "dado" });
    c = reduceCampanha(c, { type: "escalar", carta: sorteioDe(c)!.opcoes[0]!.id, vaga: VAGAS.find((v) => !c.time[v])! });
  }
  return c;
}
const enviar = (seed: number) => {
  const c = montar(seed);
  return { time: timeDe(c).map((x) => verCarta(c, x, true)).map((x) => ({ raridade: x.raridade!, ...x.atributos!, poder: x.poder })) };
};

describe("Timinho: treino", () => {
  it("o baralho da sala vira o mesmo baralho da campanha", () => {
    const original = fotografar(TIMINHO_EXEMPLO);
    expect(foto.amigos).toHaveLength(8);
    expect(foto.epocas).toHaveLength(4);
    for (const c of foto.cartas) expect(c).toMatchObject({ ...original.cartas.find((x) => x.id === c.id)!, epoca: expect.any(String), nota: 0, controles: expect.anything() });
  });
  it("o que vai ao servidor não leva texto e dá o mesmo resultado que o time de verdade", () => {
    for (let s = 1; s < 40; s++) {
      const corpo = enviar(s);
      expect(Object.keys(corpo.time[0]!).sort()).toEqual(["chute", "folego", "marcacao", "poder", "raridade"]);
      expect(simular(s, timeParaJogar(timeSchema.parse(corpo)))).toEqual(simular(s, timeDe(montar(s))));
    }
  });
  it("o servidor recusa time inventado", () => {
    const { time } = enviar(3);
    const ruim = (t: unknown) => expect(timeSchema.safeParse({ time: t }).success).toBe(false);
    ruim(time.slice(0, 4));
    ruim([{ ...time[0]!, chute: 95, marcacao: 95, folego: 95 }, ...time.slice(1)]);
    ruim([{ ...time[0]!, poder: "voa" }, ...time.slice(1)]);
    ruim([{ ...time[0]!, raridade: "deus" }, ...time.slice(1)]);
  });
  it("quem faz gol está em campo na hora", () => {
    for (let s = 1; s < 400; s++)
      for (const j of simular(s, timeDe(montar(s))).jogos) {
        expect(FASES).toContain(j.fase);
        for (const l of j.lances) if (l.tipo === "gol") expect(ausentesEm(j, l.min).has(l.quem!), `semente ${s}, ${l.min}min`).toBe(false);
      }
  });
});
