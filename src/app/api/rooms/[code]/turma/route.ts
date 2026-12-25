import { codeSchema } from "@/rooms/schema";
import { bearer, json, parse } from "@/server/http";
import { ligarSala } from "@/server/timinho";
import { turmaRoute } from "@/server/turmaHttp";
import { ligarSalaBody } from "@/turma/schema";

export const runtime = "nodejs";

/** Liga a sala a uma turma permanente (quem comanda) ou diz quem eu sou nela (todo mundo). */
export function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return turmaRoute(req, "action", async (token) => {
    const code = codeSchema.parse((await params).code);
    return json(await ligarSala(code, bearer(req), token, (await parse(req, ligarSalaBody)).turma));
  });
}
