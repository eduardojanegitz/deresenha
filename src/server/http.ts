import { after, NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { saveServerError } from "./errors";
import { RoomError } from "./rooms";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const fail = (status: number, code: string, message: string) => json({ error: { code, message } }, status);

export function bearer(req: Request) {
  const h = req.headers.get("authorization");
  return h?.startsWith("Bearer ") ? h.slice(7) : null;
}

export async function parse<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new RoomError(400, "bad-json", "Não entendemos o pedido.");
  }
  return schema.parse(body);
}

/** O plano do banco chegou ao limite do mês: não é um erro nosso para registrar, é a sala fora do ar. */
export const bankPaused = (e: unknown) => e instanceof Error && /HTTP status 402|exceeded the .*quota/i.test(e.message);

/** Converte qualquer erro em resposta amigável, sem vazar detalhes internos. */
export async function handle(fn: () => Promise<Response>, place = "servidor das salas") {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof RoomError) return fail(e.status, e.code, e.message);
    if (e instanceof ZodError) return fail(400, "invalid", e.issues[0]?.message ?? "Dados inválidos.");
    if (bankPaused(e)) {
      console.error("[banco] limite do plano atingido");
      return fail(503, "paused", "As salas estão fora do ar por enquanto. Enquanto isso, dá para jogar num celular só.");
    }
    console.error("[sala]", e);
    after(() => saveServerError(e, place));
    return fail(500, "server", "Algo deu errado do nosso lado. Tente de novo em instantes.");
  }
}
