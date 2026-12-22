import { codeSchema } from "@/rooms/schema";
import { handle, json } from "@/server/http";
import { rateLimit } from "@/server/rateLimit";
import { getTvView } from "@/server/rooms";

export const runtime = "nodejs";

/** Estado da sala para o telão (Modo TV). Só leitura e sem credencial; ?v=N como na sala. */
export function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    rateLimit(req, "tv");
    const code = codeSchema.parse((await params).code);
    const v = new URL(req.url).searchParams.get("v");
    return json(await getTvView(code, v !== null && /^\d{1,9}$/.test(v) ? Number(v) : undefined));
  });
}
