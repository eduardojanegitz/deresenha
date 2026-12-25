import { json } from "@/server/http";
import { turmaRoute } from "@/server/turmaHttp";
import { newDeviceCode } from "@/server/turmas";

export const runtime = "nodejs";

/** Código de 10 minutos para entrar em outro aparelho. */
export function POST(req: Request) {
  return turmaRoute(req, "enter", async (token) => json(await newDeviceCode(token)));
}
