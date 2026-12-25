import type { CartaVista } from "@/engine/timinho";
import type { RespostaTreino, TimeEnviado } from "@/engine/timinho-time";
import { api } from "@/rooms/client";

/** Pede os sete jogos ao servidor. Vão só números e poderes: nenhum texto da turma sai daqui. */
export function jogarTreino(time: readonly CartaVista[]) {
  const corpo: TimeEnviado = { time: time.map((c) => ({ raridade: c.raridade!, ...c.atributos!, poder: c.poder })) };
  return api<RespostaTreino>("/api/timinho/jogar", { method: "POST", body: JSON.stringify(corpo) });
}
