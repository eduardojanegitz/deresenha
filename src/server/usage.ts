import { after } from "next/server";
import type { UsageEvent } from "@/usage/events";
import { db } from "./db";

let warned = false;
/** Soma no dia (horário de Brasília). Se o banco ainda não tem a tabela, o site segue normal. */
export async function addUsage(events: UsageEvent[]) {
  if (!events.length) return;
  try {
    await db()`
      insert into usage_daily (day, event, detail, n)
      select (now() at time zone 'America/Sao_Paulo')::date, e, d, count(*)::int
      from unnest(${events.map((x) => x.event)}::text[], ${events.map((x) => x.detail)}::text[]) as t(e, d)
      group by e, d
      on conflict (day, event, detail) do update set n = usage_daily.n + excluded.n`;
  } catch (e) {
    if (!warned) console.error("[uso] não deu para contar:", e instanceof Error ? e.message : e);
    warned = true;
  }
}

/** Conta depois de responder: quem está jogando não espera por isso. */
export function countAfter(...events: UsageEvent[]) {
  if (events.length) after(() => addUsage(events));
}
