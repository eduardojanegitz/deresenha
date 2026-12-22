"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { standings } from "@/engine/core";
import { CONTEST_MS, contestsNeeded, MISSION_MIN, MISSION_POINTS, missionHeadline, type MissionAction, type MissionEvent } from "@/engine/missoes";
import type { RoomView } from "@/rooms/room";
import { Sheet } from "@/ui/play";
import { useSound } from "@/ui/sound";
import type { Room } from "./RoomScreen";

const nameOf = (view: RoomView) => (id: string) => view.players.find((p) => p.id === id)?.nickname ?? "Alguém que saiu";

/** Lista de pontos das missões, usada na folha e no resultado. */
function Ranking({ view, scores, notes = {} }: { view: RoomView; scores: Record<string, number>; notes?: Record<string, string> }) {
  const rows = standings(
    view.players.filter((p) => !p.left).map((p) => ({ id: p.id, name: p.nickname, piece: p.piece })),
    scores,
  );
  return (
    <ol className="grid gap-2">
      {rows.map((r) => (
        <li key={r.player.id} className="grid grid-cols-[20px_auto_1fr_auto] items-center gap-2.5">
          <span className="num text-center text-[var(--fg-2)]">{r.position}</span>
          <Piece kind={r.player.piece} size={30} mood={r.position === 1 && r.score > 0 ? "happy" : "neutral"} />
          <span className="min-w-0">
            <b className="block truncate">{r.player.name}</b>
            {notes[r.player.id] && <span className="block text-[14px] leading-snug text-[var(--fg-2)]">{notes[r.player.id]}</span>}
          </span>
          <span className="num text-lg">{r.score}</span>
        </li>
      ))}
    </ol>
  );
}

/** Cartão do lobby: ligar as missões e, depois de encerrar, ver o resultado. */
/** `bare`: dentro de uma folha que já tem título. */
export function MissionsCard({ view, room, bare = false }: { view: RoomView; room: Room; bare?: boolean }) {
  const amHost = view.me === view.hostId;
  const result = view.missionsResult;
  if (view.missions || (!amHost && !result)) return null;
  const people = view.players.filter((p) => !p.left).length;
  return (
    <section className={bare ? "grid gap-4" : "card grid gap-3 rounded-[24px] p-4"} aria-label="Missões secretas">
      <div className="flex items-center gap-3">
        {!bare && <Piece kind="pino" mood="sus" size={44} />}
        <div>
          {!bare && <h2 className="text-xl">{result ? "As missões que sobraram" : "Missões secretas"}</h2>}
          <p className="muted text-[15px]">{result ? "Agora todo mundo sabe quem estava tramando o quê." : "Cada um recebe uma missão para cumprir com a turma sem ninguém perceber. Vale a noite toda, no meio dos outros jogos."}</p>
        </div>
      </div>
      {result && <Ranking view={view} scores={result.scores} notes={result.leftovers} />}
      {amHost && (
        <>
          <button className="btn btn-gema" disabled={people < MISSION_MIN || room.pending} onClick={() => room.act({ type: "missions", action: { type: "start" } })}>
            {result ? "Distribuir novas missões" : "Distribuir missões"}
          </button>
          {people < MISSION_MIN && <p className="muted text-center text-[14px]">Precisa de pelo menos {MISSION_MIN} pessoas.</p>}
        </>
      )}
    </section>
  );
}

/** Botão fixo, folha e avisos. Fica por cima de qualquer jogo enquanto as missões valem. */
export function Missions({ view, room }: { view: RoomView; room: Room }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const m = view.missions;
  useEffect(() => {
    if (!m) setOpen(false);
  }, [m]);
  if (!m) return null;
  return (
    <>
      <button
        className="fixed bottom-[calc(14px+var(--dock,0px)+env(safe-area-inset-bottom))] left-3 z-40 flex h-12 items-center gap-1.5 rounded-full bg-[var(--color-lilas)] pr-4 pl-2 font-bold text-[var(--color-tinta)] shadow-[0_4px_0_var(--color-lilas-d)] active:translate-y-0.5"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
      >
        <Piece kind="pino" mood="sus" size={32} />
        Missão
      </button>
      <Toast view={view} />
      <Sheet open={open} onClose={close} title="Missões secretas" piece={<Piece kind="pino" size={40} mood="sus" />}>
        <Panel view={view} room={room} onClose={close} />
      </Sheet>
    </>
  );
}

/* A folha é sempre clara, mesmo quando o jogo por baixo está no tom escuro. */
const LIGHT = { "--card": "#fff", "--fg": "var(--color-tinta)", "--fg-2": "var(--color-tinta-2)", "--line": "var(--color-linha)" } as React.CSSProperties;

function Panel({ view, room, onClose }: { view: RoomView; room: Room; onClose: () => void }) {
  const m = view.missions!;
  const { play } = useSound();
  const [shown, setShown] = useState<number | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<string | null>(null);
  const name = nameOf(view);
  const active = view.players.filter((p) => !p.left);
  const send = (action: MissionAction) => room.act({ type: "missions", action });
  const mine = m.mine;
  const suspect = m.targets.find((t) => t.id === target);
  // Relógio para o botão "Não valeu" sumir sozinho no fim do prazo.
  const [now, setNow] = useState(() => room.serverNow());
  const clock = useRef(room.serverNow);
  clock.current = room.serverNow;
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock.current()), 5000);
    return () => window.clearInterval(id);
  }, []);

  const accuse = async (choice: number) => {
    if (!suspect) return;
    const text = suspect.options?.[choice];
    const ok = await send({ type: "accuse", targetId: suspect.id, n: suspect.n, choice });
    if (!ok) return;
    setTarget(null);
    setVerdict(text ?? null);
  };
  // O resultado da acusação vem do servidor, no acontecimento mais recente feito por mim.
  const last = [...m.feed].reverse().find((e) => e.by === view.me && e.kind !== "done");

  return (
    <div className="-mx-1 grid max-h-[72dvh] gap-5 overflow-y-auto px-1 pb-2" style={LIGHT}>
      {suspect ? (
        <section className="grid gap-3">
          <h3 className="text-lg font-extrabold">Qual é a missão de {name(suspect.id)}?</h3>
          {suspect.missed ? (
            <p className="muted">Você já errou esta. Quando vier outra missão para {name(suspect.id)}, dá para tentar de novo.</p>
          ) : suspect.options ? (
            suspect.options.map((o, i) => (
              <button key={o} className="rounded-[18px] border-2 border-[var(--line)] px-4 py-3 text-left font-semibold active:translate-y-0.5" disabled={room.pending} onClick={() => accuse(i)}>
                {o}
              </button>
            ))
          ) : (
            <>
              <p className="muted">
                Você vai ver quatro missões e escolher uma. Acertou: +{MISSION_POINTS.caught} pontos. Errou: {MISSION_POINTS.wrong} ponto, e a turma fica sabendo.
              </p>
              <button className="btn btn-rosa" disabled={room.pending} onClick={() => send({ type: "open", targetId: suspect.id, n: suspect.n })}>
                Quero acusar
              </button>
            </>
          )}
          <button className="btn btn-ghost" onClick={() => setTarget(null)}>
            Voltar
          </button>
        </section>
      ) : (
        <>
          {mine ? (
            <section className="grid gap-3" aria-label="Sua missão">
              <button className="grid min-h-[112px] place-items-center rounded-[22px] bg-[var(--color-gema)] p-5 text-center shadow-[0_5px_0_var(--color-gema-d)]" aria-pressed={shown === mine.n} onClick={() => setShown((v) => (v === mine.n ? null : mine.n))}>
                {shown === mine.n ? <b className="font-display text-[22px] leading-tight font-black">{mine.text}</b> : <span className="font-bold">Toque para ver sua missão. Cuidado com quem está do lado!</span>}
              </button>
              {shown === mine.n && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    className="btn btn-menta !px-3"
                    disabled={room.pending}
                    onClick={async () => {
                      if (await send({ type: "claim", n: mine.n })) {
                        play("win");
                        setShown(null);
                      }
                    }}
                  >
                    Cumpri! +{MISSION_POINTS.done}
                  </button>
                  <button className="btn btn-ghost !px-3" disabled={m.swapsLeft === 0 || room.pending} onClick={() => send({ type: "swap", n: mine.n })}>
                    Trocar ({m.swapsLeft})
                  </button>
                </div>
              )}
            </section>
          ) : (
            <p className="muted">Sua missão chega em instantes.</p>
          )}

          {verdict && last && (
            <p role="status" className="rounded-[18px] bg-[var(--color-lilas-t)] px-4 py-3 font-semibold">
              {last.kind === "caught" ? `Acertou! A missão era: ${last.text}` : `Não era “${verdict}”`}
            </p>
          )}

          <section className="grid gap-2.5" aria-label="Acusar">
            <h3 className="text-lg font-extrabold">Desconfia de alguém?</h3>
            <div className="flex flex-wrap gap-2">
              {m.targets
                .filter((t) => active.some((p) => p.id === t.id))
                .map((t) => {
                  const p = view.players.find((x) => x.id === t.id)!;
                  return (
                    <button
                      key={t.id}
                      className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--line)] py-1 pr-3.5 pl-1.5 font-semibold ${t.missed ? "opacity-45" : ""}`}
                      onClick={() => {
                        setVerdict(null);
                        setTarget(t.id);
                      }}
                    >
                      <Piece kind={p.piece} size={30} accessory={p.accessory} />
                      {p.nickname}
                    </button>
                  );
                })}
            </div>
          </section>

          {m.feed.length > 0 && (
            <section className="grid gap-2" aria-label="O que já aconteceu">
              <h3 className="text-lg font-extrabold">O que já aconteceu</h3>
              <ul className="grid gap-2">
                {[...m.feed].reverse().map((e) => (
                  <Event key={e.n} e={e} view={view} now={now} busy={room.pending} onContest={() => send({ type: "contest", n: e.n })} />
                ))}
              </ul>
            </section>
          )}

          <section className="grid gap-2.5" aria-label="Pontos">
            <h3 className="text-lg font-extrabold">Pontos</h3>
            <Ranking view={view} scores={m.scores} />
          </section>

          {view.me === view.hostId && (
            <button
              className="btn btn-ghost"
              onClick={() => {
                if (window.confirm("Encerrar as missões e revelar as que sobraram?")) void send({ type: "stop" });
              }}
            >
              Encerrar as missões
            </button>
          )}
        </>
      )}
      <p role="alert" className="text-[15px] font-semibold text-[var(--color-erro)] empty:hidden">
        {room.actionError}
      </p>
      <button className="btn" onClick={onClose}>
        Fechar
      </button>
    </div>
  );
}

function Event({ e, view, now, busy, onContest }: { e: MissionEvent; view: RoomView; now: number; busy: boolean; onContest: () => void }) {
  const votes = e.contests?.length ?? 0;
  const mine = e.contests?.includes(view.me);
  const can = e.kind === "done" && !e.void && e.by !== view.me && now - e.at < CONTEST_MS;
  const need = contestsNeeded(view.players.filter((p) => !p.left).map((p) => p.id), e.by);
  return (
    <li className="grid gap-1 rounded-[18px] bg-[var(--color-giz)] px-4 py-3">
      <b>{missionHeadline(e, nameOf(view))}</b>
      {e.text && <span className={`text-[15px] ${e.void ? "line-through opacity-60" : ""}`}>{e.text}</span>}
      {can && (
        <button className="justify-self-start text-[15px] font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-60" disabled={mine || busy} onClick={onContest}>
          {mine ? "Você disse que não valeu" : "Não valeu"} ({votes} de {need})
        </button>
      )}
    </li>
  );
}

/** Acontecimentos novos desde que a tela abriu, um de cada vez. */
export function useMissionNews(feed: readonly MissionEvent[] | undefined, ms: number): MissionEvent | null {
  const [news, setNews] = useState<MissionEvent | null>(null);
  const seen = useRef<number | null>(null);
  const last = feed?.at(-1);
  useEffect(() => {
    if (!feed) {
      seen.current = null;
      setNews(null);
      return;
    }
    const n = feed.at(-1)?.n ?? 0;
    if (seen.current !== null && n > seen.current) setNews(feed.at(-1)!);
    seen.current = Math.max(seen.current ?? 0, n);
  }, [feed]);
  useEffect(() => {
    if (!news) return;
    const id = window.setTimeout(() => setNews(null), ms);
    return () => window.clearTimeout(id);
  }, [news, ms]);
  // Anulada enquanto o aviso está na tela: mostra a versão atual.
  return news && last?.n === news.n ? last : news;
}

function Toast({ view }: { view: RoomView }) {
  const reduce = useReducedMotion();
  const { play } = useSound();
  const e = useMissionNews(view.missions?.feed, 6000);
  const n = e?.n;
  useEffect(() => {
    if (n) play("reveal");
  }, [n, play]);
  return (
    <div className="pointer-events-none fixed inset-x-3 top-[calc(70px+env(safe-area-inset-top))] z-40 mx-auto max-w-[480px]" role="status">
      <AnimatePresence>
        {e && (
          <motion.div key={e.n} initial={reduce ? { opacity: 0 } : { opacity: 0, y: -24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-[20px] bg-[var(--color-lilas)] px-4 py-3 text-[var(--color-tinta)] shadow-[0_6px_20px_rgba(0,0,0,.25)]">
            <b className="font-display block text-[17px] leading-tight font-extrabold">{missionHeadline(e, nameOf(view))}</b>
            {e.text && <span className="text-[15px]">{e.text}</span>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
