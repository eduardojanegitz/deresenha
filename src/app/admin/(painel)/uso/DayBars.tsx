"use client";

import { useState } from "react";

const label = (day: string, long = false) => new Date(`${day}T12:00:00Z`).toLocaleDateString("pt-BR", long ? { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" } : { day: "2-digit", month: "2-digit", timeZone: "UTC" });
const plural = (n: number, one: string, many: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? one : many}`;

/** Partidas por dia. Passar o mouse, tocar ou andar com Tab mostra o dia na linha de cima. */
export function DayBars({ days }: { days: { day: string; matches: number; visits: number }[] }) {
  const [on, setOn] = useState<number | null>(null);
  const top = Math.max(1, ...days.map((d) => d.matches));
  const d = on === null ? null : days[on]!;
  return (
    <figure className="card grid gap-3 p-4">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4">
        <b>Partidas por dia nas salas</b>
        <span className="text-[14px] text-[var(--fg-2)]" aria-live="polite">
          {d ? `${label(d.day, true)}: ${plural(d.matches, "partida", "partidas")}, ${plural(d.visits, "visita", "visitas")}` : `Maior dia: ${plural(Math.max(0, ...days.map((x) => x.matches)), "partida", "partidas")}`}
        </span>
      </figcaption>
      <div className="flex h-[150px] items-stretch border-b-2 border-[var(--line)]" onMouseLeave={() => setOn(null)}>
        {days.map((x, i) => (
          <button
            key={x.day}
            type="button"
            className="flex min-w-0 flex-1 items-end px-px focus-visible:outline-offset-0"
            aria-label={`${label(x.day, true)}: ${plural(x.matches, "partida", "partidas")}, ${plural(x.visits, "visita", "visitas")}`}
            onMouseEnter={() => setOn(i)}
            onFocus={() => setOn(i)}
            onBlur={() => setOn(null)}
            onClick={() => setOn(i)}
          >
            <span className="mx-auto w-full max-w-[24px] rounded-t-[4px]" style={{ height: x.matches ? `max(3px, ${(x.matches / top) * 100}%)` : 0, background: on === null || on === i ? "var(--color-feltro)" : "color-mix(in srgb, var(--color-feltro) 45%, white)" }} />
          </button>
        ))}
      </div>
      <div className="flex justify-between text-[13px] text-[var(--fg-2)]">
        <span>{label(days[0]!.day)}</span>
        <span>hoje</span>
      </div>
    </figure>
  );
}
