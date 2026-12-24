"use client";

import { joinNames } from "@/engine/core";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { STOP_CATEGORIES, STOP_PACKS } from "@/content/sala-mais";
import type { Player } from "@/engine/core";
import { answered, normalizeAnswer, parseFields, startsWith, STOP_ALL_LETTERS, STOP_FIELD_LEN, STOP_FIELDS, STOP_FIELDS_MAX, STOP_FIELDS_MIN, STOP_LETTERS, stopCancelled, type StopView } from "@/engine/stop";
import type { RoomView } from "@/rooms/room";
import { FitText } from "@/ui/FitText";
import { Podium, Progress, Scoreboard, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { EndButtons, Shell, useCommon, type Common } from "./ExtraRooms";
import { useDeadline, type Room } from "./RoomScreen";

/* Stop: sorteio da letra, escrita, conferência de uma categoria por vez e placar da letra (motor em src/engine/stop.ts). */

const linkBtn = "min-h-11 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4";

export function StopRoom({ view, room }: Common) {
  const s = view.match!.state as StopView;
  useTone(s.phase === "check" || s.phase === "score" ? "noite" : null);
  // Cada etapa e cada categoria começa do alto da tela.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [s.round, s.phase, s.field]);
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {s.phase === "write" ? <Write view={view} room={room} s={s} /> : s.phase === "check" ? <Check view={view} room={room} s={s} /> : s.phase === "score" ? <Score view={view} room={room} s={s} /> : <End view={view} room={room} s={s} />}
    </Shell>
  );
}

type PhaseProps = Common & { s: StopView };
const nameFor = (s: StopView, me: string) => (id: string) => (id === me ? "Você" : (s.players.find((p) => p.id === id)?.name ?? "?"));

/* ---------- 1. A letra e as categorias ---------- */

/** As letras giram até a hora marcada pelo servidor, igual em todos os celulares. */
function useDraw(startsAt: number, letter: string, all: string, room: Room) {
  const now = useRef(room.serverNow);
  now.current = room.serverNow;
  const [spin, setSpin] = useState<string | null>(() => (now.current() < startsAt ? "?" : null));
  const { play } = useSound();
  useEffect(() => {
    if (now.current() >= startsAt) return setSpin(null);
    let i = Math.floor(Math.random() * all.length);
    let next = 0;
    const id = window.setInterval(() => {
      const left = startsAt - now.current();
      if (left <= 0) {
        window.clearInterval(id);
        setSpin(null);
        play("start");
        return;
      }
      // Vai freando perto do fim.
      if (Date.now() < next) return;
      next = Date.now() + (left > 1500 ? 70 : left > 700 ? 160 : 300);
      i = (i + 7) % all.length;
      setSpin(all[i]!);
    }, 40);
    return () => window.clearInterval(id);
  }, [startsAt, letter, all, play]);
  return spin;
}

function Write({ view, room, s }: PhaseProps) {
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const left = useDeadline(view, room);
  const name = nameFor(s, view.me);
  const spin = useDraw(s.startsAt ?? 0, s.letter, s.config.letters === "todas" ? STOP_ALL_LETTERS : STOP_LETTERS, room);
  const [answers, setAnswers] = useState<string[]>(() => s.myAnswers ?? s.categories.map(() => ""));
  const latest = useRef(answers);
  const timer = useRef<number | null>(null);
  const fields = useRef<(HTMLInputElement | null)[]>([]);

  // Salva sozinho enquanto a pessoa escreve, para o STOP dos outros não pegar nada pela metade.
  const save = (next: string[]) => {
    latest.current = next;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void game({ type: "write", answers: latest.current }, true), 500);
  };
  useEffect(() => () => window.clearTimeout(timer.current ?? undefined), []);
  // Na hora do STOP todo mundo manda junto e a sala pode recusar um envio: insiste enquanto der tempo.
  const flush = async () => {
    if (timer.current) window.clearTimeout(timer.current);
    for (let i = 0; i < 4; i++) {
      if (await game({ type: "write", answers: latest.current }, true)) return;
      await new Promise((r) => window.setTimeout(r, 150 + Math.random() * 250));
    }
  };
  const myDouble = s.myDouble?.round === s.round ? s.myDouble.field : null;
  const canDouble = !!s.config.double && s.stopAt === null && (!s.myDouble || s.myDouble.round === s.round);
  // Alguém pediu STOP: manda na hora o que tiver escrito.
  useEffect(() => {
    if (s.stopAt !== null) {
      void flush();
      play("tick");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.stopAt]);
  // A letra saiu: o cursor já espera na primeira categoria.
  useEffect(() => {
    if (spin === null && s.stopAt === null && !latest.current.some((a) => a)) fields.current[0]?.focus({ preventScroll: true });
  }, [spin, s.stopAt]);

  if (spin !== null)
    return (
      <>
        <div className="pt-2">
        <Progress round={s.round} total={s.config.rounds} label="Letra" />
      </div>
        <div className="grid min-h-[52vh] content-center justify-items-center gap-6 text-center">
          <h1 className="text-[clamp(26px,7vw,38px)]">A letra é…</h1>
          <div className="grid size-[170px] place-items-center rounded-[44px] bg-[var(--color-menta)] text-[var(--color-tinta)] shadow-[0_9px_0_var(--color-menta-d)]" aria-hidden="true">
            <span className="font-display text-[110px] leading-none font-black">{reduce ? "?" : spin}</span>
          </div>
          <ul className="flex max-w-[460px] flex-wrap justify-center gap-2" aria-label="Categorias">
            {s.categories.map((c) => (
              <li key={c} className="rounded-full bg-[var(--card)] px-3 py-1.5 text-[15px] font-semibold">
                {c}
              </li>
            ))}
          </ul>
          {s.pastLetters?.length > 0 && <p className="text-[15px] text-[var(--fg-2)]">Já saíram: {s.pastLetters.join(", ")}</p>}
        </div>
      </>
    );

  const stopped = s.stopAt !== null;
  const done = answers.filter((a) => startsWith(a, s.letter)).length;
  const missing = s.categories.length - done;
  const low = left !== null && left <= 10;
  return (
    <>
      {/* Letra e relógio acompanham a rolagem, com o teclado aberto ou não. */}
      <div className="sticky top-[62px] z-10 -mx-4 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 bg-[var(--bg)] px-4 py-2.5">
        <motion.div
          initial={reduce ? false : { scale: 1.8, rotate: -20 }}
          animate={{ scale: 1, rotate: -4 }}
          transition={{ type: "spring", stiffness: 300, damping: 16 }}
          className="grid size-[60px] place-items-center rounded-[18px] bg-[var(--color-menta)] text-[var(--color-tinta)] shadow-[0_5px_0_var(--color-menta-d)]"
          aria-label={`Letra ${s.letter}`}
        >
          <span className="font-display text-[40px] leading-none font-black">{s.letter}</span>
        </motion.div>
        {stopped ? (
          <b role="alert" className="font-display text-[clamp(18px,5vw,24px)] leading-tight font-black text-[var(--color-erro)]">
            {s.stoppedBy ? `${name(s.stoppedBy)} pediu STOP!` : "Acabou o tempo!"}
          </b>
        ) : (
          <span className="leading-tight">
            <b className="block">
              Letra {s.round} de {s.config.rounds}
            </b>
            <span className="text-[15px] text-[var(--fg-2)]">
              {done} de {s.categories.length} prontas
            </span>
          </span>
        )}
        {left !== null && (
          <span role="timer" aria-label={`${left} segundos`} className={`num min-w-[58px] text-right text-[34px] leading-none ${low || stopped ? "text-[var(--color-erro)]" : ""}`}>
            {stopped ? Math.min(left, 3) : left}
          </span>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {s.categories.map((c, i) => {
          const value = answers[i] ?? "";
          const ok = startsWith(value, s.letter);
          const wrong = !ok && normalizeAnswer(value).length > 0;
          return (
            <div key={c} className="relative grid">
            <label className={`grid content-start gap-1 rounded-[20px] border-[2.5px] bg-[var(--card)] px-3.5 pt-2.5 pb-1.5 focus-within:border-[var(--fg)] ${wrong ? "border-[var(--color-erro)]" : ok ? "border-[var(--color-menta-d)]" : "border-[var(--line)]"}`}>
              <span className={`text-[14px] leading-tight font-bold text-[var(--fg-2)] ${canDouble || myDouble === i ? "pr-[78px]" : ""}`}>{wrong ? `${c}: comece com ${s.letter}` : c}</span>
              <input
                ref={(el) => {
                  fields.current[i] = el;
                }}
                className="min-h-10 w-full bg-transparent text-[19px] font-semibold outline-none"
                value={value}
                maxLength={40}
                size={1}
                autoComplete="off"
                autoCapitalize="words"
                enterKeyHint={i + 1 < s.categories.length ? "next" : "done"}
                placeholder={`${s.letter}…`}
                aria-invalid={wrong}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  (fields.current[i + 1] ?? e.currentTarget)[i + 1 < s.categories.length ? "focus" : "blur"]();
                }}
                onChange={(e) => {
                  const next = answers.map((a, j) => (j === i ? e.target.value : a));
                  setAnswers(next);
                  save(next);
                }}
              />
            </label>
            {(myDouble === i || canDouble) && (
              <button
                type="button"
                aria-pressed={myDouble === i}
                aria-label={myDouble === i ? `${c} vale em dobro` : `Dobrar ${c}`}
                disabled={!canDouble}
                onClick={() => void game({ type: "double", field: myDouble === i ? null : i }, true).then((ok) => ok && play("tap"))}
                className="absolute top-0 right-0 grid h-11 w-[84px] justify-items-end p-2"
              >
                <span className={`rounded-full px-2.5 py-1 text-[13px] leading-none font-bold ${myDouble === i ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "text-[var(--fg-2)] underline underline-offset-2"}`}>{myDouble === i ? "vale 2x" : "dobrar"}</span>
              </button>
            )}
            </div>
          );
        })}
      </div>

      {canDouble && s.round === 1 && <p className="text-[15px] text-[var(--fg-2)]">Você pode dobrar os pontos de uma categoria, uma vez na partida. A turma só descobre na conferência.</p>}
      <ul className="flex flex-wrap gap-2" aria-label="Quanto cada um já preencheu">
        {s.players.map((p) => (
          <li key={p.id} className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--line)] bg-[var(--card)] py-[3px] pr-3 pl-1 text-[14px] font-semibold ${offline.has(p.id) ? "opacity-50" : ""}`}>
            <Piece kind={p.piece} accessory={p.accessory} size={24} />
            {name(p.id)}
            <span className="num">
              {s.filled[p.id] ?? 0}/{s.categories.length}
            </span>
          </li>
        ))}
      </ul>
      {amHost && !stopped && (
        <div className="flex flex-wrap gap-x-5">
          <button className={linkBtn} onClick={() => game({ type: "swap" })}>
            Trocar a letra
          </button>
          <button className={linkBtn} onClick={() => game({ type: "close" })}>
            Encerrar e conferir
          </button>
        </div>
      )}

      {!stopped && (
        <div className="sticky-cta z-10 !mt-0 pr-[68px] lg:pr-0">
          <button
            className="btn text-[24px]"
            style={missing === 0 ? ({ "--c": "var(--color-erro)", "--cd": "#a8232a" } as React.CSSProperties) : undefined}
            disabled={missing > 0 || room.pending}
            onClick={() => {
              if (timer.current) window.clearTimeout(timer.current);
              void game({ type: "stop", answers: latest.current }).then((sent) => sent && play("win"));
            }}
          >
            {missing === 0 ? "STOP!" : missing === 1 ? "Falta 1" : `Faltam ${missing}`}
          </button>
        </div>
      )}
    </>
  );
}

/* ---------- 2. Vale ou não vale? ---------- */

function Check({ view, room, s }: PhaseProps) {
  const { amHost, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const left = useDeadline(view, room);
  const f = s.field ?? 0;
  const text = (p: Player) => s.answers[p.id]?.[f] ?? "";
  const wrote = answered(s, f);
  const empty = s.players.filter((p) => !text(p));
  const ready = s.ready ?? [];
  const iAmReady = ready.includes(view.me);
  const playing = s.players.some((p) => p.id === view.me);
  const name = nameFor(s, view.me);

  return (
    <>
      <div className="grid gap-2 pt-2">
        <div className="flex gap-1.5" aria-label={`Categoria ${f + 1} de ${s.categories.length}`} role="img">
          {s.categories.map((c, i) => (
            <span key={c} className="h-2 flex-1 rounded-full" style={{ background: i < f ? "var(--color-menta)" : i === f ? "var(--color-gema)" : "var(--line)" }} />
          ))}
        </div>
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 pt-2">
          <span className="font-display grid size-[52px] place-items-center rounded-[16px] bg-[var(--color-menta)] text-[34px] leading-none font-black text-[var(--color-tinta)]" aria-label={`Letra ${s.letter}`}>
            {s.letter}
          </span>
          <h1 className="leading-tight">
            <FitText text={s.categories[f] ?? ""} min={20} max={27} />
          </h1>
          <span className={`num min-w-[46px] text-right text-[28px] ${left !== null && left <= 5 ? "text-[var(--color-gema)]" : "text-[var(--fg-2)]"}`} role="timer" aria-label={`${left ?? 0} segundos`}>
            {left ?? ""}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--line)]" aria-hidden="true">
          <div className="h-full bg-[var(--color-gema)] transition-[width] duration-300 ease-linear" style={{ width: `${Math.min(100, ((left ?? 0) * 100_000) / (s.checkMs || 30_000))}%` }} />
        </div>
      </div>

      <ul key={f} className="grid gap-2.5 sm:grid-cols-2">
        {wrote.map((p, i) => {
          const pts = s.points[p.id]?.[f] ?? 0;
          const double = s.doubles?.[p.id] === f;
          const base = double ? pts / 2 : pts;
          const likes = s.likes?.[`${p.id}:${f}`] ?? [];
          const iLike = likes.includes(view.me);
          const marks = s.marks[`${p.id}:${f}`] ?? [];
          const iMarked = marks.includes(view.me);
          const wrong = !startsWith(text(p), s.letter);
          const cancelled = wrong || stopCancelled(s, p.id, f);
          const mine = p.id === view.me;
          const why = wrong ? `não começa com ${s.letter}` : marks.length > 0 ? `não vale para ${marks.map((id) => (id === view.me ? "você" : name(id))).join(", ")}` : base === 5 ? "repetida" : "";
          return (
            <motion.li
              key={p.id}
              initial={reduce ? false : { y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: reduce ? 0 : i * 0.06 }}
              className={`grid content-start gap-1 rounded-[22px] border-[2.5px] bg-[var(--card)] px-3.5 pt-2.5 pb-2 ${cancelled ? "border-[var(--color-chiclete)]" : "border-transparent"}`}
            >
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                <Piece kind={p.piece} accessory={p.accessory} size={30} mood={cancelled ? "sad" : "neutral"} />
                <span className="min-w-0 text-[14px] leading-tight text-[var(--fg-2)]">
                  <b className="text-[var(--fg)]">{name(p.id)}</b>
                  {double && <b className="text-[var(--color-gema)]"> usou o dobro{why && ","}</b>}
                  {why && ` ${why}`}
                </span>
                <span className={`num rounded-full px-2.5 py-0.5 text-[17px] text-[var(--color-tinta)] ${base === 10 ? "bg-[var(--color-menta)]" : base === 5 ? "bg-[var(--color-gema)]" : "bg-[var(--color-chiclete)]"}`}>{pts}</span>
              </div>
              <b className={`font-display text-[24px] leading-tight font-extrabold [overflow-wrap:anywhere] ${cancelled ? "line-through opacity-60" : ""}`}>{text(p)}</b>
              <div className={`flex items-center gap-2 ${mine ? "" : "min-h-11"}`}>
                {!mine && playing ? (
                  <button
                    aria-pressed={iLike}
                    aria-label={`Aplaudir ${text(p)}, de ${p.name}`}
                    onClick={() => game({ type: "like", targetId: p.id, field: f }, true).then((ok) => ok && play(iLike ? "tap" : "confirm"))}
                    className={`min-h-11 rounded-[14px] border-2 px-3.5 text-[15px] font-bold active:scale-95 ${iLike ? "border-[var(--color-gema)] bg-[var(--color-gema)] text-[var(--color-tinta)]" : "border-[var(--line)]"}`}
                  >
                    👏 {likes.length > 0 ? likes.length : "Boa!"}
                  </button>
                ) : (
                  likes.length > 0 && <span className="text-[15px] font-bold">👏 {likes.length}</span>
                )}
                {!mine && !wrong && playing && (
                  <button
                    aria-pressed={iMarked}
                    aria-label={`${text(p)}, de ${p.name}, não vale`}
                    onClick={() => game({ type: "mark", targetId: p.id, field: f }, true).then((ok) => ok && play(iMarked ? "tap" : "miss"))}
                    className={`min-h-11 rounded-[14px] border-2 px-3.5 text-[15px] font-bold active:scale-95 ${iMarked ? "border-[var(--color-chiclete)] bg-[var(--color-chiclete)] text-[var(--color-tinta)]" : "border-[var(--line)]"}`}
                  >
                    Não vale
                  </button>
                )}
              </div>
            </motion.li>
          );
        })}
      </ul>
      {empty.length > 0 && <p className="text-[15px] text-[var(--fg-2)]">Em branco: {empty.map((p) => name(p.id)).join(", ")}</p>}

      <div className="sticky-cta z-10 !mt-0 grid gap-1 pr-[68px] lg:pr-0">
        {playing && (
          <button className="btn btn-gema" disabled={iAmReady || room.pending} onClick={() => game({ type: "ready", field: f }, true).then((ok) => ok && play("confirm"))}>
            {iAmReady ? `Esperando (${ready.length} de ${s.players.length})` : "Conferi"}
          </button>
        )}
        {amHost && (iAmReady || !playing) && (
          <button className={linkBtn} onClick={() => game({ type: "next" })}>
            Passar sem esperar
          </button>
        )}
      </div>
    </>
  );
}

/* ---------- 3. Placar da letra ---------- */

function Score({ view, room, s }: PhaseProps) {
  const { amHost, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const left = useDeadline(view, room);
  const name = nameFor(s, view.me);
  const last = s.round >= s.config.rounds;
  const total = (id: string) => s.scores[id] ?? 0;
  const gained = (id: string) => s.lastPoints[id] ?? 0;
  const place = (score: (id: string) => number, id: string) => s.players.filter((p) => score(p.id) > score(id)).length + 1;
  const rows = [...s.players].sort((a, b) => total(b.id) - total(a.id));
  const best = Math.max(0, ...s.players.map((p) => gained(p.id)));
  const winners = best > 0 ? s.players.filter((p) => gained(p.id) === best).map((p) => name(p.id)) : [];

  return (
    <>
      <div className="pt-2">
        <Progress round={s.round} total={s.config.rounds} label="Letra" />
      </div>
      <div className="grid gap-1 text-center">
        <h1 className="text-[clamp(26px,7vw,38px)]">{winners.length ? `${joinNames(winners)} ${winners.length > 1 ? "levaram" : "levou"} a letra ${s.letter}` : `Ninguém pontuou com ${s.letter}`}</h1>
        {s.stoppedBy && <p className="text-[var(--fg-2)]">{name(s.stoppedBy)} pediu STOP</p>}
      </div>
      <ol className="grid gap-2">
        {rows.map((p, i) => {
          const now = place(total, p.id);
          // Na primeira letra ninguém tinha posição ainda.
          const moved = s.round > 1 ? place((id) => total(id) - gained(id), p.id) - now : 0;
          return (
            <motion.li
              key={p.id}
              initial={reduce ? false : { x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: reduce ? 0 : i * 0.08 }}
              className={`grid grid-cols-[28px_auto_minmax(0,1fr)_auto_auto] items-center gap-2.5 rounded-[20px] border-[2.5px] bg-[var(--card)] px-3 py-2 ${p.id === view.me ? "border-[var(--color-gema)]" : "border-transparent"}`}
            >
              <span className="num text-[20px]">{now}</span>
              <Piece kind={p.piece} accessory={p.accessory} size={38} mood={gained(p.id) === best && best > 0 ? "happy" : "neutral"} />
              <span className="min-w-0">
                <b className="block truncate">{name(p.id)}</b>
                {moved !== 0 && <span className={`block text-[14px] ${moved > 0 ? "text-[var(--color-menta)]" : "text-[var(--color-chiclete)]"}`}>{moved > 0 ? `subiu ${moved}` : `caiu ${-moved}`}</span>}
              </span>
              <span className="num text-[17px] text-[var(--color-menta)]">+{gained(p.id)}</span>
              <span className="num min-w-[52px] text-right text-[24px]">{total(p.id)}</span>
            </motion.li>
          );
        })}
      </ol>
      <details className="card rounded-[20px] px-4 py-1">
        <summary className="flex min-h-11 cursor-pointer items-center font-bold">Ver todas as respostas da letra {s.letter}</summary>
        <dl className="grid gap-3 pb-3">
          {s.categories.map((c, f) => {
            const wrote = s.players.filter((p) => s.answers[p.id]?.[f]);
            return (
              <div key={c}>
                <dt className="text-[14px] font-bold text-[var(--fg-2)]">{c}</dt>
                {wrote.length === 0 && <dd className="text-[15px]">Ninguém respondeu.</dd>}
                {wrote.map((p) => (
                  <dd key={p.id} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <b className={s.points[p.id]?.[f] ? "" : "line-through opacity-60"}>{s.answers[p.id]![f]}</b> <span className="text-[14px] text-[var(--fg-2)]">{name(p.id)}</span>
                    </span>
                    <span className="num">{s.points[p.id]?.[f] ?? 0}</span>
                  </dd>
                ))}
              </div>
            );
          })}
        </dl>
      </details>
      {amHost ? (
        <button className="btn btn-gema" disabled={room.pending} onClick={() => game({ type: "next" }).then((ok) => ok && play(last ? "win" : "tap"))}>
          {last ? "Ver o resultado" : "Próxima letra"}
          {left ? ` (${left})` : ""}
        </button>
      ) : (
        <p className="muted py-2 text-center">
          {last ? "O resultado sai" : "A próxima letra sai"} em {left ?? 0} s
        </p>
      )}
    </>
  );
}

/* ---------- 4. Fim ---------- */

function End({ view, room, s }: PhaseProps) {
  const name = nameFor(s, view.me);
  const medal = (map: Record<string, number> | undefined) => {
    const max = Math.max(0, ...Object.values(map ?? {}));
    return max > 0 ? { who: s.players.filter((p) => map![p.id] === max), max } : null;
  };
  const medals = [
    { title: "Dedo mais rápido", got: medal(s.stops), unit: ["STOP", "STOPs"] },
    { title: "Cabeça mais original", got: medal(s.uniques), unit: ["resposta só sua", "respostas só suas"] },
    { title: "Mais aplaudida", got: medal(s.claps), unit: ["aplauso", "aplausos"] },
  ];
  return (
    <>
      <h1 className="text-center">Fim do Stop!</h1>
      <Podium entries={s.players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: s.scores[p.id] ?? 0 }))} />
      <Scoreboard players={s.players} scores={s.scores} unit="pts" afterPodium />
      <ul className="grid gap-2">
        {medals.map(
          (m) =>
            m.got && (
              <li key={m.title} className="flex items-center gap-3 rounded-[20px] bg-[var(--card)] px-3.5 py-3">
                <Piece kind={m.got.who[0]!.piece} accessory={m.got.who[0]!.accessory} size={42} mood="happy" />
                <span className="min-w-0">
                  <b className="font-display block text-[18px] leading-tight font-extrabold">{m.title}</b>
                  <span className="text-[15px] text-[var(--fg-2)]">
                    {joinNames(m.got.who.map((p) => name(p.id)))}: {m.got.max} {m.unit[m.got.max === 1 ? 0 : 1]}
                  </span>
                </span>
              </li>
            ),
        )}
      </ul>
      {s.top?.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-[22px]">Melhores respostas</h2>
          <ol className="grid gap-2">
            {s.top.map((t, i) => (
              <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-[20px] bg-[var(--card)] px-3.5 py-2.5">
                <span className="min-w-0">
                  <b className="font-display block text-[20px] leading-tight font-extrabold [overflow-wrap:anywhere]">{t.text}</b>
                  <span className="text-[14px] text-[var(--fg-2)]">
                    {t.category} com {t.letter}, de {name(t.by) === "Você" ? "você" : name(t.by)}
                  </span>
                </span>
                <b className="whitespace-nowrap">👏 {t.claps}</b>
              </li>
            ))}
          </ol>
        </section>
      )}
      <EndButtons view={view} room={room} />
    </>
  );
}

/* ---------- Ajustes no lobby: as categorias da turma ---------- */

const CLASSIC = STOP_PACKS[0]!.fields;

export function StopFields({ view, room }: { view: RoomView; room: Room }) {
  // Vários toques seguidos: a tela responde na hora e a lista vai uma vez só, senão um envio atropela o outro.
  const [draft, setDraft] = useState<string[] | null>(null);
  const timer = useRef<number | null>(null);
  const chosen = draft ?? parseFields(String(view.config.extra?.stop?.fields ?? ""));
  const [own, setOwn] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const send = (list: string[]) => {
    setDraft(list);
    if (timer.current) window.clearTimeout(timer.current);
    const id = window.setTimeout(async () => {
      await room.act({ type: "configure", extra: { fields: list.join("|") } }, { quiet: true });
      if (timer.current === id) setDraft(null);
    }, 350);
    timer.current = id;
  };
  const has = (c: string) => chosen.some((x) => normalizeAnswer(x) === normalizeAnswer(c));
  const toggle = (c: string) => {
    if (has(c) && chosen.length <= STOP_FIELDS_MIN) return setNote(`Precisa de pelo menos ${STOP_FIELDS_MIN} categorias.`);
    if (!has(c) && chosen.length >= STOP_FIELDS_MAX) return setNote(`Cabem até ${STOP_FIELDS_MAX} categorias.`);
    setNote(null);
    send(has(c) ? chosen.filter((x) => normalizeAnswer(x) !== normalizeAnswer(c)) : [...chosen, c]);
  };
  const options = [...STOP_CATEGORIES, ...chosen.filter((c) => !STOP_CATEGORIES.some((x) => normalizeAnswer(x) === normalizeAnswer(c)))];
  const manual = chosen.length > 0;

  return (
    <div className="grid gap-2.5">
      <span className="label" id="stop-cat">
        Categorias
      </span>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-labelledby="stop-cat">
        {(
          [
            [false, "Sorteadas", `${STOP_FIELDS} a cada partida`],
            [true, "Do nosso jeito", manual ? `${chosen.length} escolhidas` : "Escolha ou invente"],
          ] as const
        ).map(([mode, title, hint]) => (
          <button
            key={title}
            role="radio"
            aria-checked={manual === mode}
            onClick={() => manual !== mode && send(mode ? [...CLASSIC] : [])}
            className={`grid gap-0.5 rounded-[18px] border-[2.5px] bg-[var(--card)] px-3 py-2.5 text-left ${manual === mode ? "border-[var(--color-tinta)] shadow-[inset_0_0_0_1.5px_var(--color-tinta)]" : "border-[var(--line)]"}`}
          >
            <b className="font-display text-[16px] font-extrabold">{title}</b>
            <span className="text-[13.5px] text-[var(--fg-2)]">{hint}</span>
          </button>
        ))}
      </div>
      {manual && (
        <>
          <span className="text-[15px] font-bold">Comece por uma lista pronta e ajuste</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Listas prontas">
            {STOP_PACKS.map((p) => (
              <button
                key={p.name}
                className="chip min-h-11"
                aria-pressed={p.fields.join("|") === chosen.join("|")}
                onClick={() => {
                  setNote(null);
                  send([...p.fields]);
                }}
              >
                {p.name}
              </button>
            ))}
          </div>
          <span className="text-[15px] font-bold">Categorias ({chosen.length})</span>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Escolha as categorias">
            {options.map((c) => (
              <button key={c} className="chip min-h-11" aria-pressed={has(c)} onClick={() => toggle(c)}>
                {c}
              </button>
            ))}
          </div>
          <form
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const c = own.replaceAll("|", " ").replace(/\s+/g, " ").trim();
              if (!normalizeAnswer(c)) return;
              if (has(c)) return setNote("Essa já está na lista.");
              toggle(c);
              if (chosen.length < STOP_FIELDS_MAX) setOwn("");
            }}
          >
            <input className="input" value={own} maxLength={STOP_FIELD_LEN} size={1} aria-label="Inventar uma categoria" placeholder="Invente: Apelido do Beto" onChange={(e) => setOwn(e.target.value)} />
            <button className="btn btn-small !min-h-[48px]" disabled={!own.trim() || room.pending}>
              Incluir
            </button>
          </form>
          {note && (
            <p role="status" className="text-[15px] font-semibold text-[var(--color-erro)]">
              {note}
            </p>
          )}
        </>
      )}
    </div>
  );
}
