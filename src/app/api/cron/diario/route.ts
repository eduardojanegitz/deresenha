import { createHash, timingSafeEqual } from "node:crypto";
import { fail, json } from "@/server/http";
import { saveServerError } from "@/server/errors";
import { dailyCleanup, sendDailyNotices } from "@/server/turmaAvisos";
import { addUsage } from "@/server/usage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const digest = (t: string) => createHash("sha256").update(t).digest();

/** A tarefa diária do vercel.json. A Vercel manda o CRON_SECRET; sem ele configurado, ninguém entra. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !timingSafeEqual(digest(req.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) return fail(401, "no-access", "Só a tarefa diária entra aqui.");
  let ok = true;
  // Uma parte com problema não impede a outra.
  const run = async (fn: () => Promise<number>) => {
    try {
      return await fn();
    } catch (e) {
      ok = false;
      console.error("[tarefa diária]", e);
      await saveServerError(e, "tarefa diária");
      return 0;
    }
  };
  const sent = await run(() => sendDailyNotices(Date.now()));
  await addUsage(Array.from({ length: sent }, () => ({ event: "bolsa-turma", detail: "aviso-enviado" })));
  const removed = await run(dailyCleanup);
  return json({ ok, sent, removed }, ok ? 200 : 500);
}
