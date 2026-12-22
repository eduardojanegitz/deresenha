import { codeSchema } from "@/rooms/schema";
import { bearer, handle, json } from "@/server/http";
import { rateLimit } from "@/server/rateLimit";
import { getFilm } from "@/server/rooms";

export const runtime = "nodejs";

/** Momentos guardados para o Filme da noite. Só para quem está na sala, e só quando pede. */
export function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return handle(async () => {
    rateLimit(req, "action");
    return json({ moments: await getFilm(codeSchema.parse((await params).code), bearer(req)) });
  });
}
