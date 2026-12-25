import { z } from "zod";
import { json, parse } from "@/server/http";
import { turmaRoute } from "@/server/turmaHttp";
import { signOutOthers } from "@/server/turmas";
import { turmaIdSchema } from "@/turma/schema";

export const runtime = "nodejs";
const body = z.object({ endpoint: z.string().max(1000).optional() });

/** Tira a conta dos outros aparelhos. */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return turmaRoute(req, "enter", async (token) => {
    await signOutOthers(turmaIdSchema.parse((await params).id), token, (await parse(req, body)).endpoint);
    return json({ ok: true });
  });
}
