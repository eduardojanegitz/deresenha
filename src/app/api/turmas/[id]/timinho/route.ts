import type { AcaoTurma } from "@/engine/timinho-turma";
import { json, parse } from "@/server/http";
import { agirTiminho, verTiminho } from "@/server/timinho";
import { turmaRoute } from "@/server/turmaHttp";
import { timinhoTurmaBody, turmaIdSchema } from "@/turma/schema";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

/** Baralho, Rodada do Dia e ranking, do ponto de vista de quem pede. */
export function GET(req: Request, { params }: Ctx) {
  return turmaRoute(req, "read", async (token) => json(await verTiminho(turmaIdSchema.parse((await params).id), token)));
}

export function POST(req: Request, { params }: Ctx) {
  return turmaRoute(req, "action", async (token) => {
    const id = turmaIdSchema.parse((await params).id);
    return json(await agirTiminho(id, token, (await parse(req, timinhoTurmaBody)) as AcaoTurma));
  });
}
