import { createHash } from "node:crypto";
import { cleanPlace, errorKey, isNoise, scrub, type ErrorInput } from "@/usage/errors";
import { db } from "./db";
import { notifyAdmins } from "./push";

const MAX_KINDS = 500;

/**
 * Guarda o erro (os iguais somam) e avisa os aparelhos do painel quando ele é novo, ou quando
 * volta depois de marcado como resolvido. No máximo um aviso a cada 15 minutos.
 * Nunca lança: falhar ao registrar um erro não pode virar outro erro.
 */
export async function saveError(side: "aparelho" | "servidor", input: ErrorInput & { device?: string }) {
  try {
    if (side === "aparelho" && isNoise(input.message, input.stack)) return;
    const message = scrub(input.message, 300, side);
    const place = cleanPlace(input.place);
    const id = createHash("sha256").update(errorKey(side, message, place)).digest("hex").slice(0, 24);
    const rows = (await db()`
      with old as (select resolved_at from error_reports where id = ${id}),
      up as (
        insert into error_reports (id, side, message, place, stack, device, version)
        select ${id}, ${side}, ${message}, ${place}, ${scrub(input.stack ?? "", 3000, side)}, ${input.device ?? ""}, ${input.version ?? ""}
        where exists (select 1 from old) or (select count(*) from error_reports) < ${MAX_KINDS}
        on conflict (id) do update set n = error_reports.n + 1, last_at = now(), stack = coalesce(nullif(excluded.stack, ''), error_reports.stack), device = excluded.device, version = excluded.version, resolved_at = null
        returning id
      )
      select (select count(*) from up)::int as saved, (not exists (select 1 from old) or (select resolved_at from old) is not null) as fresh`) as { saved: number; fresh: boolean }[];
    if (!rows[0]?.saved || !rows[0].fresh) return;
    const turn = (await db()`
      update error_reports set notified_at = now()
      where id = ${id} and not exists (select 1 from error_reports where notified_at > now() - interval '15 minutes')
      returning id`) as unknown[];
    if (turn.length) await notifyAdmins({ title: "Erro novo no DeResenha", body: `${place}: ${message}`.slice(0, 160), url: "/admin/uso", tag: "deresenha-erro" });
    await db()`delete from error_reports where last_at < now() - interval '90 days'`;
  } catch (e) {
    console.error("[erros] não deu para registrar:", e instanceof Error ? e.message : e);
  }
}

export const saveServerError = (e: unknown, place: string) =>
  saveError("servidor", { message: e instanceof Error ? `${e.name}: ${e.message}` : String(e), stack: e instanceof Error ? e.stack : undefined, place, version: process.env.NEXT_PUBLIC_VERSION });
