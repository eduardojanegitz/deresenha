import type { TurmaAction } from "@/engine/turma";
import { json, parse } from "@/server/http";
import { turmaRoute } from "@/server/turmaHttp";
import { actTurma } from "@/server/turmas";
import { countAfter } from "@/server/usage";
import { turmaActionBody, turmaIdSchema } from "@/turma/schema";

export const runtime = "nodejs";

/** Aplica uma ação. Quem age é sempre definido pelo cookie. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return turmaRoute(req, "action", async (token) => {
    const id = turmaIdSchema.parse((await params).id);
    const body = await parse(req, turmaActionBody);
    const done = await actTurma(id, token, body.id, body.action as TurmaAction);
    const kind = body.action.type === "bolsa" ? body.action.action.type : null;
    if (kind === "create" || kind === "bet") countAfter({ event: "bolsa-turma", detail: kind === "create" ? "palpite" : "aposta" });
    return json({ ...done, now: Date.now() });
  });
}
