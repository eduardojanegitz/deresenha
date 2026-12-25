import { json } from "@/server/http";
import { turmaRoute } from "@/server/turmaHttp";
import { getTurma } from "@/server/turmas";
import { turmaIdSchema } from "@/turma/schema";

export const runtime = "nodejs";

/** A turma do ponto de vista de quem pede. `?v=`: a versão que o aparelho já tem. */
export function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return turmaRoute(req, "read", async (token) => {
    const id = turmaIdSchema.parse((await params).id);
    const v = new URL(req.url).searchParams.get("v");
    const known = v !== null && /^\d{1,9}$/.test(v) ? Number(v) : undefined;
    return json({ ...(await getTurma(id, token, known)), now: Date.now() });
  });
}
