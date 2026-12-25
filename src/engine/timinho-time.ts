import { z } from "zod";
import { PODER_IDS, type PoderId } from "@/content/timinho";
import { ATRIBUTO_MAX, ATRIBUTO_MIN, PONTOS, RARIDADES, type Carta } from "./timinho-baralho";
import type { Resultado } from "./timinho-partida";

/** O que o celular manda para jogar: cinco cartas na ordem das vagas, sem texto nenhum. */
const atributo = z.number().int().min(ATRIBUTO_MIN).max(ATRIBUTO_MAX);
export const timeSchema = z.object({
  time: z
    .array(
      z
        .object({ raridade: z.enum(RARIDADES as [string, ...string[]]), chute: atributo, marcacao: atributo, folego: atributo, poder: z.enum(PODER_IDS as [string, ...string[]]).nullable() })
        .refine((c) => c.chute + c.marcacao + c.folego === PONTOS[c.raridade as keyof typeof PONTOS], "Essa figurinha não existe no baralho."),
    )
    .length(5, "O time precisa de cinco pessoas."),
});
export type TimeEnviado = z.infer<typeof timeSchema>;

export function timeParaJogar({ time }: TimeEnviado): Carta[] {
  return time.map(({ raridade, poder, ...atributos }, i) => ({
    id: `c${i}`,
    amigo: `a${i}`,
    epoca: "",
    apelido: "",
    frase: "",
    poder: poder as PoderId | null,
    acessorios: [],
    nota: 0,
    controles: atributos,
    raridade: raridade as Carta["raridade"],
    atributos,
  }));
}

export interface RespostaTreino {
  semente: number;
  resultado: Resultado;
}
