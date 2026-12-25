import { RoomError } from "./rooms";

/**
 * Limite simples por IP, em memória (janela deslizante). Em hospedagem serverless cada
 * instância tem a sua memória, então isto barra abuso óbvio (criar centenas de salas,
 * chutar códigos em sequência), não um ataque distribuído. Para isso, usar um limitador
 * compartilhado (Postgres ou Redis) na mesma interface.
 */
const hits = new Map<string, number[]>();
let lastSweep = Date.now();

export const LIMITS = {
  create: { max: 10, windowMs: 60_000 },
  join: { max: 30, windowMs: 60_000 },
  action: { max: 400, windowMs: 60_000 },
  read: { max: 400, windowMs: 60_000 },
  /** Telão, sem credencial: folga para duas TVs na mesma casa, pouco para sair chutando códigos. */
  tv: { max: 150, windowMs: 60_000 },
  /** Contagem de uso e erros: sem credencial, com folga para a turma toda no mesmo Wi-Fi. */
  usage: { max: 120, windowMs: 60_000 },
  error: { max: 40, windowMs: 60_000 },
  /** Campanha do Timinho: uma chamada por time montado. */
  timinho: { max: 60, windowMs: 60_000 },
  /** Entrar numa turma (convite, link ou código): por IP, para ninguém sair chutando. */
  enter: { max: 40, windowMs: 60_000 },
} as const;

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/** `who`: quem pede, quando a credencial não vem no cabeçalho. Vazio conta só pelo IP. */
export function rateLimit(req: Request, kind: keyof typeof LIMITS, who?: string) {
  const { max, windowMs } = LIMITS[kind];
  const now = Date.now();
  // Com credencial (quem já está na sala), o limite é por pessoa: numa festa, todo mundo no
  // mesmo Wi-Fi sai pelo mesmo IP, e o limite por IP travaria a turma inteira.
  const auth = who ?? req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").slice(0, 24);
  const key = `${kind}:${clientIp(req)}${auth ? `:${auth}` : ""}`;
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) throw new RoomError(429, "rate-limited", "Muitas tentativas seguidas. Espere um minuto e tente de novo.");
  list.push(now);
  hits.set(key, list);
  if (now - lastSweep > 5 * 60_000) {
    lastSweep = now;
    for (const [k, v] of hits) if (v.every((t) => now - t >= 60_000)) hits.delete(k);
  }
}
