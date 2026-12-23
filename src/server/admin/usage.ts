import { db } from "@/server/db";
import type { UsageRow } from "@/usage/report";

export interface ErrorRow {
  id: string;
  side: "aparelho" | "servidor";
  message: string;
  place: string;
  stack: string;
  device: string;
  version: string;
  n: number;
  first_at: string;
  last_at: string;
}

const missingTable = (e: unknown) => (e as { code?: string }).code === "42P01";

/** Uso do período e erros em aberto. `null` quando o banco ainda não tem as tabelas. */
export async function usageReport(days: number) {
  try {
    const [rows, errors, clock, subs] = await Promise.all([
      db()`select to_char(day, 'YYYY-MM-DD') as day, event, detail, n from usage_daily where day > (now() at time zone 'America/Sao_Paulo')::date - ${days}::int`,
      db()`select id, side, message, place, stack, device, version, n, first_at, last_at from error_reports where resolved_at is null order by last_at desc limit 50`,
      db()`select to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') as today`,
      db()`select count(*)::int as n from admin_push_subscriptions`,
    ]);
    return { rows: rows as UsageRow[], errors: errors as ErrorRow[], today: (clock[0] as { today: string }).today, subscribers: (subs[0] as { n: number }).n };
  } catch (e) {
    if (missingTable(e)) return null;
    throw e;
  }
}

export async function resolveError(id: string) {
  await db()`update error_reports set resolved_at = now() where id = ${id}`;
}

/** Para a visão geral: quantos erros esperam por alguém. Zero se as tabelas não existem. */
export async function openErrors() {
  try {
    return ((await db()`select count(*)::int as n from error_reports where resolved_at is null`)[0] as { n: number }).n;
  } catch {
    return 0;
  }
}
