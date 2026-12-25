import { randomInt } from "node:crypto";
import { handle, json, parse } from "@/server/http";
import { rateLimit } from "@/server/rateLimit";
import { simular } from "@/engine/timinho-partida";
import { timeSchema, timeParaJogar } from "@/engine/timinho-time";

export const runtime = "nodejs";

/**
 * Treino: o servidor sorteia a semente e joga os sete jogos. Recebe só números e poderes; apelido e
 * frase da turma não saem do celular. Não guarda nada, e não vale para ranking nenhum.
 */
export function POST(req: Request) {
  return handle(async () => {
    rateLimit(req, "timinho");
    const time = timeParaJogar(await parse(req, timeSchema));
    const semente = randomInt(2 ** 32);
    return json({ semente, resultado: simular(semente, time) });
  }, "servidor do Timinho");
}
