import { z } from "zod";
import { GAMES } from "@/games/registry";
import type { RoomState } from "@/rooms/room";

/**
 * O que é contado. Só totais por dia, sem apelido, código de sala, IP ou identificador.
 * O aparelho manda três eventos; o resto o próprio servidor percebe nas ações da sala.
 */
const gameIds = GAMES.map((g) => g.id) as [string, ...string[]];
export const clientEventSchema = z.discriminatedUnion("event", [
  /** Uma vez por dia em cada aparelho. */
  z.object({ event: z.literal("aparelho"), detail: z.enum(["celular", "tablet", "computador"]) }),
  /** Junto com o de cima: já tinha vindo em outro dia? */
  z.object({ event: z.literal("visita"), detail: z.enum(["primeira", "voltou"]) }),
  z.object({ event: z.literal("abriu-solo"), detail: z.enum(gameIds) }),
  z.object({ event: z.literal("fim-solo"), detail: z.enum(gameIds) }),
  /** Mandou o resumo da turma no grupo. O resto da Bolsa da Turma o servidor conta. */
  z.object({ event: z.literal("bolsa-turma"), detail: z.literal("resumo") }),
]);
export type ClientEvent = z.infer<typeof clientEventSchema>;
export type UsageEvent = { event: string; detail: string };

export const groupSize = (n: number) => (n <= 1 ? "1" : n <= 3 ? "2 a 3" : n <= 5 ? "4 a 5" : n <= 8 ? "6 a 8" : "9 ou mais");

/** O que uma ação da sala tem para contar, comparando antes e depois. */
export function roomUsage(prev: RoomState, next: RoomState): UsageEvent[] {
  const out: UsageEvent[] = [];
  if (prev.status !== "playing" && next.status === "playing" && next.match) {
    out.push({ event: "partida", detail: next.match.game }, { event: "turma", detail: groupSize(next.players.filter((p) => !p.left).length) });
  }
  if (prev.status === "playing" && next.status === "ended" && prev.match) out.push({ event: "fim", detail: prev.match.game });
  if (!prev.missions && next.missions) out.push({ event: "recurso", detail: "missoes" });
  if (!prev.bolsa && next.bolsa) out.push({ event: "recurso", detail: "bolsa" });
  const onAir = (s: RoomState) => !!s.auto && s.auto.stage !== "review" && s.auto.stage !== "over";
  if (!onAir(prev) && onAir(next)) out.push({ event: "recurso", detail: "automatico" });
  return out;
}
