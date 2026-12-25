import Link from "next/link";
import { getGame } from "@/games/registry";
import { usageReport, type ErrorRow } from "@/server/admin/usage";
import { pushEnabled } from "@/server/push";
import { pct, summarize } from "@/usage/report";
import { resolveErrorAction } from "../../actions";
import { DayBars } from "./DayBars";
import { ErrorAlerts } from "./ErrorAlerts";

const PERIODS = [7, 30, 90];
const FEATURE: Record<string, string> = { tv: "Telão aberto", missoes: "Missões secretas", bolsa: "Bolsa da Resenha", automatico: "Noite no automático", filme: "Filme da noite aberto" };
const TURMA: Record<string, string> = { criou: "Turmas criadas", entrou: "Entraram por convite", palpite: "Palpites criados", aposta: "Apostas", "aviso-enviado": "Avisos enviados", resumo: "Resumos para o grupo" };
const DEVICE: Record<string, string> = { celular: "Celular", tablet: "Tablet", computador: "Computador" };
const when = (d: string) => new Date(d).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const num = (n: number) => n.toLocaleString("pt-BR");

export default async function UsoPage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const asked = Number((await searchParams).dias);
  const days = PERIODS.includes(asked) ? asked : 30;
  const data = await usageReport(days);
  if (!data)
    return (
      <div className="card grid gap-2 p-5">
        <h1 className="text-2xl">Falta atualizar o banco</h1>
        <p>As tabelas de uso e erros ainda não existem neste banco. Rode uma vez, no seu computador:</p>
        <code className="overflow-x-auto rounded-xl bg-[var(--color-sup-2)] p-3 text-sm">node --env-file=.env.production scripts/migrate.mjs</code>
      </div>
    );
  const s = summarize(data.rows, data.today, days);
  const done = pct(s.finished, s.matches);
  return (
    <div className="grid gap-9">
      <section className="grid gap-4" aria-labelledby="erros">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 id="erros" className="text-[clamp(28px,6vw,40px)]">
            {data.errors.length === 0 ? "Nenhum erro em aberto" : data.errors.length === 1 ? "1 erro em aberto" : `${data.errors.length} erros em aberto`}
          </h1>
          <ErrorAlerts configured={pushEnabled()} />
        </div>
        {data.errors.length > 0 && (
          <ul className="grid gap-2.5">
            {data.errors.map((e) => (
              <ErrorItem key={e.id} e={e} />
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-4" aria-labelledby="uso">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="uso">Uso do site</h2>
          <nav className="flex gap-1" aria-label="Período">
            {PERIODS.map((p) => (
              <Link key={p} href={`/admin/uso?dias=${p}`} scroll={false} aria-current={p === days ? "page" : undefined} className={`rounded-xl px-3 py-2 text-[15px] font-semibold ${p === days ? "bg-[var(--color-tinta)] text-white" : "text-[var(--fg-2)] hover:bg-black/5"}`}>
                {p} dias
              </Link>
            ))}
          </nav>
        </div>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Visitas" value={num(s.visits)} note={`cada aparelho conta uma vez por dia; ${num(s.back)} já conheciam`} />
          <Stat label="Salas criadas" value={num(s.rooms)} note={`${num(s.joins)} pessoas entraram por convite`} />
          <Stat label="Partidas nas salas" value={num(s.matches)} note="contando as revanches" />
          <Stat label="Foram até o fim" value={done === null ? "–" : `${done}%`} note={`${num(s.finished)} de ${num(s.matches)}`} />
        </dl>
        <DayBars days={s.byDay} />
      </section>

      <section className="grid gap-3" aria-labelledby="jogos">
        <h2 id="jogos">Jogos mais jogados</h2>
        {s.games.length === 0 ? (
          <p className="muted">Ninguém jogou neste período ainda.</p>
        ) : (
          <div className="card overflow-x-auto p-1">
            <table className="w-full min-w-[620px] border-collapse text-[15px]">
              <thead>
                <tr className="text-left text-[13px] text-[var(--fg-2)]">
                  <th className="px-3 py-2 font-semibold">Jogo</th>
                  <th className="px-3 py-2 text-right font-semibold">Partidas em sala</th>
                  <th className="px-3 py-2 text-right font-semibold">Até o fim</th>
                  <th className="px-3 py-2 text-right font-semibold">Aberto num celular só</th>
                  <th className="px-3 py-2 text-right font-semibold">Partidas terminadas</th>
                </tr>
              </thead>
              <tbody>
                {s.games.map((g) => {
                  const end = pct(g.roomEnd, g.room);
                  return (
                    <tr key={g.game} className="border-t border-[var(--line)]">
                      <td className="px-3 py-2 font-semibold">{getGame(g.game)?.name ?? g.game}</td>
                      <td className="num px-3 py-2 text-right text-lg">{num(g.room)}</td>
                      <td className="num px-3 py-2 text-right text-lg">{end === null ? "–" : `${end}%`}</td>
                      <td className="num px-3 py-2 text-right text-lg">{num(g.solo)}</td>
                      <td className="num px-3 py-2 text-right text-lg">{num(g.soloEnd)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
        <Split title="Tamanho da turma" unit={["partida", "partidas"]} rows={s.groups.map((r) => ({ ...r, name: r.name === "1" ? "1 pessoa" : `${r.name} pessoas` }))} />
        <Split title="Aparelhos" unit={["visita", "visitas"]} rows={s.devices.map((r) => ({ ...r, name: DEVICE[r.name] ?? r.name }))} />
        <Split title="Recursos da sala" unit={["vez", "vezes"]} rows={s.features.map((r) => ({ ...r, name: FEATURE[r.name] ?? r.name }))} />
        <Split title="Bolsa da Turma" unit={["vez", "vezes"]} rows={s.turmas.map((r) => ({ ...r, name: TURMA[r.name] ?? r.name }))} />
      </div>
      <p className="muted text-[14px]">São só totais por dia, sem apelido, código de sala ou identificação de aparelho. Quem pede ao navegador para não ser rastreado não entra nas visitas nem nos jogos num celular só.</p>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="card grid content-start gap-1 p-4">
      <dt className="text-sm font-bold text-[var(--fg-2)]">{label}</dt>
      <dd className="num text-4xl">{value}</dd>
      <dd className="text-[13px] text-[var(--fg-2)]">{note}</dd>
    </div>
  );
}

function Split({ title, unit, rows }: { title: string; unit: [string, string]; rows: { name: string; n: number }[] }) {
  return (
    <section className="grid content-start gap-2">
      <h2 className="text-xl">{title}</h2>
      {rows.length === 0 ? (
        <p className="muted text-[15px]">Nada no período.</p>
      ) : (
        <ul className="grid">
          {rows.map((r) => (
            <li key={r.name} className="flex items-baseline justify-between gap-3 border-t border-[var(--line)] py-2 text-[15px]">
              <span>{r.name}</span>
              <span className="text-[var(--fg-2)]">
                <b className="num text-lg text-[var(--fg)]">{num(r.n)}</b> {unit[r.n === 1 ? 0 : 1]}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ErrorItem({ e }: { e: ErrorRow }) {
  return (
    <li className="card grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
      <div className="grid min-w-0 gap-1">
        <b className="[overflow-wrap:anywhere]">{e.message}</b>
        <span className="text-[14px] text-[var(--fg-2)]">
          {e.side === "servidor" ? "No servidor" : e.device || "No aparelho"}, em {e.place}
        </span>
        <span className="text-[14px] text-[var(--fg-2)]">
          {e.n === 1 ? `Aconteceu uma vez, em ${when(e.last_at)}` : `Aconteceu ${num(e.n)} vezes, a última em ${when(e.last_at)}`} (versão {e.version || "desconhecida"})
        </span>
        {e.stack && (
          <details className="mt-1 text-[14px]">
            <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">Detalhes para o Claude</summary>
            <pre className="max-h-64 overflow-auto rounded-xl bg-[var(--color-sup-2)] p-3 text-[12px] leading-snug">{e.stack}</pre>
          </details>
        )}
      </div>
      <form action={resolveErrorAction}>
        <input type="hidden" name="id" value={e.id} />
        <button className="btn btn-ghost">Resolvido</button>
      </form>
    </li>
  );
}
