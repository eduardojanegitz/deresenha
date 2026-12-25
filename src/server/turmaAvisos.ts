import { TURMA_MICOS } from "@/content/bolsa-turma";
import { syncTurma, viewTurma, type TurmaState } from "@/engine/turma";
import { dayOf, newsSince, noticeText } from "@/turma/aviso";
import { db } from "./db";
import { pushEnabled, sendAll, type Payload, type PushSubscriptionInput, type SubRow } from "./push";
import { esquecerTudoNoTiminho } from "./timinho";
import { cleanup, contaDe } from "./turmas";

/**
 * Aviso diário da turma. Uma tarefa da Vercel chama uma vez por dia; ela pode falhar ou rodar duas
 * vezes, e por isso o dia do aviso é gravado antes de mandar. O jogo não depende dela para andar.
 */
const DEVICES_MAX = 10;

export async function saveAviso(id: string, token: string | null, s: PushSubscriptionInput) {
  const me = await contaDe(id, token);
  await db().transaction((sql) => [
    // O aparelho trocou de conta nesta turma: o aviso segue a conta nova.
    sql`delete from turma_avisos where endpoint = ${s.endpoint} and pessoa_id <> ${me}::uuid and pessoa_id in (select id from turma_pessoas where turma_id = ${id}::uuid)`,
    sql`insert into turma_avisos (pessoa_id, endpoint, p256dh, auth) values (${me}, ${s.endpoint}, ${s.keys.p256dh}, ${s.keys.auth})
        on conflict (pessoa_id, endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth`,
    sql`delete from turma_avisos where pessoa_id = ${me}::uuid and endpoint in (select endpoint from turma_avisos where pessoa_id = ${me}::uuid order by created_at desc offset ${DEVICES_MAX})`,
  ]);
}

export async function removeAviso(id: string, token: string | null, endpoint: string) {
  const me = await contaDe(id, token);
  await db()`delete from turma_avisos where pessoa_id = ${me}::uuid and endpoint = ${endpoint}`;
}

const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

interface Person {
  id: string;
  turma_id: string;
  last_seen: string;
  notified_on: string | null;
}
type Sub = Omit<SubRow, "key"> & { pessoa_id: string };
interface News {
  turma: string;
  name: string;
  text: string;
}

/** Manda o aviso do dia para quem tem novidade. Devolve quantos aparelhos foram avisados. */
export async function sendDailyNotices(now: number): Promise<number> {
  if (!pushEnabled()) return 0;
  const today = dayOf(now);
  const subs = (await db()`select pessoa_id, endpoint, p256dh, auth from turma_avisos`) as Sub[];
  if (subs.length === 0) return 0;
  const people = (await db()`select id, turma_id, last_seen, notified_on::text as notified_on from turma_pessoas where id in (select pessoa_id from turma_avisos)`) as Person[];

  const news = new Map<string, News>();
  for (const ids of chunks([...new Set(people.map((p) => p.turma_id))], 40)) {
    const turmas = (await db()`select id, state from turmas where id = any(${ids}::uuid[])`) as { id: string; state: TurmaState }[];
    for (const t of turmas) {
      // Só para contar as novidades: quem grava o que venceu é a próxima visita.
      const state = syncTurma(t.state, { now, rng: Math.random, micos: TURMA_MICOS });
      for (const p of people) {
        if (p.turma_id !== t.id || !state.people.some((x) => x.id === p.id)) continue;
        const text = noticeText(viewTurma(state, p.id, now), newsSince(new Date(p.last_seen).getTime(), p.notified_on));
        if (text) news.set(p.id, { turma: t.id, name: state.name, text });
      }
    }
  }

  // Um aparelho em duas turmas recebe um aviso só.
  const devices = new Map<string, Sub[]>();
  for (const s of subs) devices.set(s.endpoint, [...(devices.get(s.endpoint) ?? []), s]);
  const wanted = [...devices.values()].filter((list) => list.some((s) => news.has(s.pessoa_id)));
  const all = [...new Set(wanted.flat().map((s) => s.pessoa_id))];
  if (all.length === 0) return 0;
  const claimed = new Set(((await db()`update turma_pessoas set notified_on = ${today}::date where id = any(${all}::uuid[]) and (notified_on is null or notified_on < ${today}::date) returning id`) as { id: string }[]).map((r) => r.id));

  let sent = 0;
  // Se alguma conta do aparelho já foi avisada hoje, ele não recebe de novo.
  for (const group of chunks(wanted.filter((list) => list.every((s) => claimed.has(s.pessoa_id))), 40)) {
    const gone = await Promise.all(
      group.map((list) => {
        const s = list[0]!;
        const found = list.flatMap((x) => news.get(x.pessoa_id) ?? []);
        const one = found[0]!;
        const payload: Payload = found.length === 1 ? { title: one.name, body: one.text, url: `/turma/${one.turma}`, tag: "turma" } : { title: "DeResenha", body: `Tem novidade em ${found.length} turmas.`, url: "/turma", tag: "turma" };
        return sendAll([{ ...s, key: s.endpoint }], payload, { TTL: 4 * 60 * 60, urgency: "normal" });
      }),
    );
    const dead = gone.flat();
    sent += group.length - dead.length;
    if (dead.length) await db()`delete from turma_avisos where endpoint = any(${dead}::text[])`;
  }
  return sent;
}

/** Códigos vencidos e turmas sem ninguém há 12 meses, em nenhum dos jogos dela. */
export async function dailyCleanup() {
  await cleanup();
  const idle = (await db()`
    select t.id from turmas t
    where t.updated_at < now() - interval '12 months'
      and not exists (select 1 from turma_pessoas p where p.turma_id = t.id and p.last_seen > now() - interval '12 months')
      and not exists (select 1 from timinho_turmas x where x.turma_id = t.id and x.updated_at > now() - interval '12 months')
    limit 20`) as { id: string }[];
  for (const { id } of idle) {
    await esquecerTudoNoTiminho(id);
    await db()`delete from turmas where id = ${id}::uuid and updated_at < now() - interval '12 months'`;
  }
  return idle.length;
}
