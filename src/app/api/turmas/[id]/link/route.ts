import { json, parse } from "@/server/http";
import { turmaRoute } from "@/server/turmaHttp";
import { newLink } from "@/server/turmas";
import { linkBody, turmaIdSchema } from "@/turma/schema";

export const runtime = "nodejs";

/** Link pessoal novo (o anterior deixa de valer). */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return turmaRoute(req, "enter", async (token) => {
    const id = turmaIdSchema.parse((await params).id);
    return json(await newLink(id, token, (await parse(req, linkBody)).person));
  });
}
