import { json } from "@/server/http";
import { turmaRoute } from "@/server/turmaHttp";
import { newInvite } from "@/server/turmas";
import { turmaIdSchema } from "@/turma/schema";

export const runtime = "nodejs";

/** Troca o link de convite da turma. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return turmaRoute(req, "enter", async (token) => json(await newInvite(turmaIdSchema.parse((await params).id), token)));
}
