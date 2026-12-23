import { handle, json, parse } from "@/server/http";
import { rateLimit } from "@/server/rateLimit";
import { addUsage } from "@/server/usage";
import { clientEventSchema } from "@/usage/events";

export const runtime = "nodejs";

/** Mais um na contagem do dia. Não guarda quem mandou. */
export function POST(req: Request) {
  return handle(async () => {
    rateLimit(req, "usage");
    await addUsage([await parse(req, clientEventSchema)]);
    return json({ ok: true });
  });
}
