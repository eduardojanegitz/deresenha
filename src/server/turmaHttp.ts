import { cookies } from "next/headers";
import { handle } from "./http";
import { rateLimit, type LIMITS } from "./rateLimit";
import { RoomError } from "./rooms";

const COOKIE = "dr_turma";
/** O máximo que os navegadores aceitam. Cada visita renova. */
const MAX_AGE = 400 * 24 * 60 * 60;

/** O pedido saiu do próprio site? Sem isto, outra página poderia apostar no lugar da pessoa. */
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

export async function setTurmaCookie(token: string) {
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE });
}

/**
 * Toda rota da turma passa por aqui: limite de pedidos, origem conferida em tudo que muda algo e
 * o cookie do aparelho. Sem as tabelas no banco, avisa em vez de dar erro.
 */
export function turmaRoute(req: Request, kind: keyof typeof LIMITS, fn: (token: string | null) => Promise<Response>) {
  return handle(async () => {
    const token = (await cookies()).get(COOKIE)?.value ?? null;
    // Entrar e criar contam só pelo IP: trocar de cookie não dá tentativas novas.
    rateLimit(req, kind, kind === "enter" || kind === "create" ? "" : (token?.slice(0, 24) ?? ""));
    if (req.method !== "GET" && !sameOrigin(req)) throw new RoomError(403, "origin", "Abra a turma pelo site do DeResenha.");
    try {
      return await fn(token);
    } catch (e) {
      if ((e as { code?: string }).code === "42P01") throw new RoomError(503, "not-ready", "A Bolsa da Turma ainda não está pronta por aqui. Volte daqui a pouco.");
      throw e;
    }
  }, "servidor da turma");
}
