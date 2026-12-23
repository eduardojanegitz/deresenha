import { z } from "zod";
import { saveError } from "@/server/errors";
import { handle, json, parse } from "@/server/http";
import { rateLimit } from "@/server/rateLimit";
import { deviceName } from "@/usage/errors";

export const runtime = "nodejs";

const errorSchema = z.object({
  message: z.string().min(1).max(2000),
  stack: z.string().max(8000).optional(),
  place: z.string().max(200),
  version: z.string().max(40).optional(),
});

/** Um erro que aconteceu no aparelho de alguém. */
export function POST(req: Request) {
  return handle(async () => {
    rateLimit(req, "error");
    await saveError("aparelho", { ...(await parse(req, errorSchema)), device: deviceName(req.headers.get("user-agent") ?? "") });
    return json({ ok: true });
  });
}
