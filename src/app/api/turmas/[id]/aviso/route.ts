import { fail, json, parse } from "@/server/http";
import { endpointSchema, pushEnabled, subscriptionSchema } from "@/server/push";
import { removeAviso, saveAviso } from "@/server/turmaAvisos";
import { turmaRoute } from "@/server/turmaHttp";
import { turmaIdSchema } from "@/turma/schema";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ id: string }> };

/** Liga o aviso diário neste aparelho. Repetir só confirma. */
export function POST(req: Request, { params }: Ctx) {
  return turmaRoute(req, "action", async (token) => {
    if (!pushEnabled()) return fail(503, "push-off", "Os avisos ainda não foram configurados neste servidor.");
    const id = turmaIdSchema.parse((await params).id);
    await saveAviso(id, token, await parse(req, subscriptionSchema));
    return json({ ok: true }, 201);
  });
}

export function DELETE(req: Request, { params }: Ctx) {
  return turmaRoute(req, "action", async (token) => {
    const id = turmaIdSchema.parse((await params).id);
    await removeAviso(id, token, (await parse(req, endpointSchema)).endpoint);
    return json({ ok: true });
  });
}
