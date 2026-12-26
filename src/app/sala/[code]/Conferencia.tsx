"use client";

import type { Applause, Check } from "@/engine/conferencia";
import { joinNames, type Player } from "@/engine/core";
import { useSound } from "@/ui/sound";
import { HostNext, useCommon, type Common } from "./ExtraRooms";
import { useDeadline } from "./RoomScreen";

/* Peças da conferência das revelações: aplaudir, segurar o relógio e seguir (motor em src/engine/conferencia.ts). */

type State = { round: number; players: Player[]; config: { rounds: number }; check?: Check | null };
const stateOf = (view: Common["view"]) => view.match!.state as unknown as State;
const linkBtn = "min-h-11 py-2 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4";

export function Clap({ view, room, id, text, mine }: Common & { id: string; text: string; mine: boolean }) {
  const { game } = useCommon({ view, room });
  const { play } = useSound();
  const s = stateOf(view);
  if (!s.check) return null;
  const who = s.check.claps[id] ?? [];
  const on = who.includes(view.me);
  if (mine || !s.players.some((p) => p.id === view.me)) return who.length ? <b className="text-[16px] whitespace-nowrap">👏 {who.length}</b> : null;
  return (
    <button
      aria-pressed={on}
      aria-label={`Aplaudir: ${text}${who.length ? ` (${who.length})` : ""}`}
      onClick={() => game({ type: "check-clap", id, on: !on, round: s.round }, true).then((ok) => ok && play(on ? "tap" : "confirm"))}
      className={`min-h-11 min-w-[60px] shrink-0 rounded-[14px] border-2 px-2.5 text-[16px] font-bold whitespace-nowrap active:scale-95 ${on ? "border-[var(--color-tinta)] bg-[var(--color-gema-t)] text-[var(--color-tinta)]" : "border-current/25"}`}
    >
      👏{who.length > 0 && ` ${who.length}`}
    </button>
  );
}

/** Rodapé da revelação: a partida segue quando todos avisam ou quando o tempo acaba. */
export function CheckFoot({ view, room }: Common) {
  const { amHost, game } = useCommon({ view, room });
  const { play } = useSound();
  const left = useDeadline(view, room);
  const s = stateOf(view);
  const last = s.round >= s.config.rounds;
  const next = () => game({ type: "next" }).then((ok) => ok && play(last ? "win" : "tap"));
  const c = s.check;
  // Partida começada antes desta versão: quem comanda passa, como era.
  if (!c) return <HostNext view={view} room={room} last={last} onNext={next} />;
  const playing = s.players.some((p) => p.id === view.me);
  const done = c.ready.includes(view.me);
  const holder = s.players.find((p) => p.id === c.held)?.name;
  // Fundo próprio: o rodapé flutua por cima dos cartões.
  const strip = "flex min-h-9 items-center gap-2.5 rounded-full border-2 border-[var(--line)] bg-[var(--bg)] px-3.5";
  return (
    <div className="sticky-cta z-10 !mt-0 grid gap-2 pr-[68px] lg:pr-0">
      {c.held ? (
        <p className={`${strip} text-[15px] leading-tight font-bold`} role="status">
          {c.held === view.me ? "Relógio parado. Conta a história!" : `${holder} está contando a história`}
        </p>
      ) : (
        <div className={strip} role="timer" aria-label={`${left ?? 0} segundos para seguir`}>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--line)]">
            <div className="h-full bg-[var(--color-gema)] transition-[width] duration-300 ease-linear" style={{ width: `${Math.min(100, ((left ?? 0) * 100_000) / c.total)}%` }} />
          </div>
          <span className="num min-w-[26px] text-right text-[18px]">{left ?? ""}</span>
        </div>
      )}
      {playing && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <button className="btn btn-gema" disabled={done || room.pending} onClick={() => game({ type: "check-ok", round: s.round }, true).then((ok) => ok && play("confirm"))}>
            {done ? `Esperando (${c.ready.length} de ${s.players.length})` : last ? "Ver o resultado" : "Pode passar"}
          </button>
          <button className="min-h-11 rounded-[18px] border-2 border-[var(--line)] bg-[var(--card)] px-3.5 text-[15px] font-bold active:scale-95" aria-pressed={!!c.held} onClick={() => game({ type: "check-hold", on: !c.held, round: s.round }, true).then((ok) => ok && play("tap"))}>
            {c.held ? "Soltar" : "Segura aí"}
          </button>
        </div>
      )}
      {amHost && (done || c.held || !playing) && (
        <button className={linkBtn} onClick={next}>
          Passar sem esperar
        </button>
      )}
    </div>
  );
}

/** No fim da partida: as respostas que a turma mais aplaudiu. */
export function BestAnswers({ top, players, me }: { top?: Applause[]; players: Player[]; me: string }) {
  if (!top?.length) return null;
  const name = (id: string) => (id === me ? "você" : (players.find((p) => p.id === id)?.name ?? "?"));
  return (
    <section className="grid gap-2">
      <h2 className="text-[22px]">Mais aplaudidas</h2>
      <ol className="grid gap-2">
        {top.map((t, i) => (
          <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[20px] bg-[var(--card)] px-3.5 py-2.5">
            <span className="min-w-0">
              <span className="block text-[14px] leading-tight text-[var(--fg-2)]">{t.prompt.replace(/_{2,}\.?/g, "…")}</span>
              <b className="font-display block text-[20px] leading-tight font-extrabold [overflow-wrap:anywhere]">{t.text}</b>
              <span className="text-[14px] text-[var(--fg-2)]">de {joinNames(t.by.map(name))}</span>
            </span>
            <b className="whitespace-nowrap">👏 {t.claps}</b>
          </li>
        ))}
      </ol>
    </section>
  );
}
