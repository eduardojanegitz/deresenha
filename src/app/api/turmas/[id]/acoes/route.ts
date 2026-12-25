import type { TurmaAction } from "@/engine/turma";
import { json, parse } from "@/server/http";
import { turmaRoute } from "@/server/turmaHttp";
import { actTurma } from "@/server/turmas";
import { turmaActionBody, turmaIdSchema } from "@/turma/schema";

export const runtime = "nodejs";

/** Aplica uma ação. Quem age é sempre definido pelo cookie. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return turmaRoute(req, "action", async (token) => {
    const id = turmaIdSchema.parse((await params).id);
    const body = await parse(req, turmaActionBody);
    return json({ ...(await actTurma(id, token, body.id, body.action as TurmaAction)), now: Date.now() });
  });
}
