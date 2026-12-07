"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { themeLabel } from "@/content/library";
import type { Player } from "@/engine/core";
import type { DicionarioView } from "@/engine/dicionario";
import type { QuemDisseView } from "@/engine/quemdisse";
import { stopCancelled, type StopView } from "@/engine/stop";
import { termometroPoints, type TermometroView } from "@/engine/termometro";
import { NumberPad, Podium, Progress, Scoreboard, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { EndButtons, HostNext, Shell, Status, useCommon, type Common } from "./ExtraRooms";
import { DeadlineRing, useDeadline } from "./RoomScreen";

/* Telas de Stop, Quem disse isso?, Dicionário maluco e Termômetro (motores em src/engine). */

const finder = (players: Player[]) => (id: string) => players.find((p) => p.id === id) ?? ({ id, name: "?", piece: "bolota" } as Player);
const entriesOf = (players: Player[], scores: Record<string, number>) => players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: scores[p.id] ?? 0 }));
const linkBtn = "py-2 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4";

/** Formulário de uma resposta curta, com "trocar minha resposta" depois de mandar. */
export function WriteBox({ mine, label, placeholder, max, onSend, pending }: { mine: string | null; label: string; placeholder: string; max: number; onSend: (t: string) => Promise<boolean>; pending: boolean }) {
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(true);
  const { play } = useSound();
  if (mine && !editing)
    return (
      <div className="grid justify-items-center gap-1 text-center">
        <span className="text-[14px] font-semibold text-[var(--fg-2)]">Sua resposta</span>
        <b className="text-[17px]">{mine}</b>
        <button className={linkBtn} onClick={() => setEditing(true)}>
          Trocar minha resposta
        </button>
      </div>
    );
  return (
    <form
      className="grid gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (text.trim())
          void onSend(text.trim()).then((ok) => {
            if (ok) {
              setEditing(false);
              play("confirm");
            }
          });
      }}
    >
      <label className="grid gap-1.5">
        <span className="text-[15px] font-bold">{label}</span>
        <textarea className="input h-auto min-h-[84px] py-3 leading-snug" value={text} onChange={(e) => setText(e.target.value)} maxLength={max} rows={2} placeholder={placeholder} />
      </label>
      <button className="btn btn-gema" disabled={!text.trim() || pending}>
        Mandar
      </button>
    </form>
  );
}

/* ---------- Stop ---------- */

export function StopRoom({ view, room }: Common) {
  const s = view.match!.state as StopView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const left = useDeadline(view, room);
  const P = finder(s.players);
  const [answers, setAnswers] = useState<string[]>(() => s.myAnswers ?? s.categories.map(() => ""));
  const latest = useRef(answers);
  const timer = useRef<number | null>(null);
  useTone(s.phase === "check" ? "noite" : null);

  // Salva sozinho enquanto a pessoa escreve, para o STOP dos outros não pegar nada pela metade.
  const save = (next: string[]) => {
    latest.current = next;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void game({ type: "write", answers: latest.current }, true), 500);
  };
  const flush = () => {
    if (timer.current) window.clearTimeout(timer.current);
    return game({ type: "write", answers: latest.current }, true);
  };
  // Alguém pediu STOP: manda na hora o que tiver escrito.
  useEffect(() => {
    if (s.phase === "write" && s.stopAt !== null) {
      void flush();
      play("tick");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.stopAt]);

  const letterBadge = (
    <motion.div
      initial={reduce ? false : { scale: 0.3, rotate: -20 }}
      animate={{ scale: 1, rotate: -4 }}
      transition={{ type: "spring", stiffness: 300, damping: 14 }}
      className="justify-self-center grid size-[92px] place-items-center rounded-[26px] bg-[var(--color-menta)] text-[var(--color-tinta)] shadow-[0_6px_0_var(--color-menta-d)]"
      aria-label={`Letra ${s.letter}`}
    >
      <span className="font-display text-[60px] leading-none font-black">{s.letter}</span>
    </motion.div>
  );

  let body: React.ReactNode;
  if (s.phase === "write") {
    const stopped = s.stopAt !== null;
    const full = answers.every((a) => a.trim());
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Letra" />
        <div className="grid grid-cols-[1fr_auto_1fr] items-center">
          <span />
          {letterBadge}
          <div className="justify-self-end">{left !== null && !stopped && <DeadlineRing left={left} total={s.config.seconds} />}</div>
        </div>
        {stopped && (
          <motion.p initial={reduce ? false : { scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} role="alert" className="rounded-[18px] bg-[var(--color-erro)] px-4 py-3 text-center font-display text-[20px] font-black text-white">
            {s.stoppedBy ? `${s.stoppedBy === view.me ? "Você" : P(s.stoppedBy).name} pediu STOP!` : "Acabou o tempo!"} {left ? `${left}…` : ""}
          </motion.p>
        )}
        <div className="grid gap-2.5">
          {s.categories.map((c, i) => (
            <label key={c} className="grid gap-1">
              <span className="text-[14px] font-bold">{c}</span>
              <input
                className="input"
                value={answers[i] ?? ""}
                maxLength={40}
                size={1}
                autoComplete="off"
                autoCapitalize="words"
                placeholder={`${s.letter}…`}
                onChange={(e) => {
                  const next = answers.map((a, j) => (j === i ? e.target.value : a));
                  setAnswers(next);
                  save(next);
                }}
              />
            </label>
          ))}
        </div>
        {!stopped && (
          <button
            className="btn"
            style={full ? ({ "--c": "var(--color-erro)", "--cd": "#a8232a" } as React.CSSProperties) : undefined}
            disabled={!full || room.pending}
            onClick={() =>
              void flush().then((ok) => {
                if (ok) void game({ type: "stop" }).then((done) => done && play("win"));
              })
            }
          >
            {full ? "STOP!" : "Preencha tudo para pedir STOP"}
          </button>
        )}
        <ul className="flex flex-wrap justify-center gap-2" aria-label="Quanto cada um já preencheu">
          {s.players.map((p) => (
            <li key={p.id} className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--line)] bg-[var(--card)] py-[3px] pr-3 pl-1 text-[14px] font-semibold ${offline.has(p.id) ? "opacity-50" : ""}`}>
              <Piece kind={p.piece} accessory={p.accessory} size={24} />
              {p.id === view.me ? "Você" : p.name}
              <span className="num">
                {s.filled[p.id] ?? 0}/{s.categories.length}
              </span>
            </li>
          ))}
        </ul>
        {amHost && (
          <button className={linkBtn} onClick={() => game({ type: "close" })}>
            Encerrar a letra agora e conferir
          </button>
        )}
      </>
    );
  } else if (s.phase === "check") {
    const totals = Object.fromEntries(s.players.map((p) => [p.id, (s.points[p.id] ?? []).reduce((x, y) => x + y, 0)]));
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Letra" />
        {letterBadge}
        <p className="text-center text-[15px] text-[var(--fg-2)]">Toque numa resposta dos outros que não vale. Se a maioria concordar, ela é anulada.</p>
        {s.categories.map((c, f) => (
          <section key={c} className="card grid gap-2 rounded-[22px] p-3.5">
            <h2 className="text-[18px]">{c}</h2>
            <ul className="grid gap-1.5">
              {s.players.map((p) => {
                const text = s.answers[p.id]?.[f] ?? "";
                const pts = s.points[p.id]?.[f] ?? 0;
                const marks = s.marks[`${p.id}:${f}`] ?? [];
                const iMarked = marks.includes(view.me);
                const cancelled = stopCancelled(s, p.id, f);
                const canMark = p.id !== view.me && text.length > 0;
                return (
                  <li key={p.id}>
                    <button
                      disabled={!canMark || room.pending}
                      aria-pressed={canMark ? iMarked : undefined}
                      onClick={() => game({ type: "mark", targetId: p.id, field: f }, true)}
                      className={`grid w-full grid-cols-[auto_1fr_auto] items-center gap-2 rounded-[14px] border-2 px-2 py-1.5 text-left ${iMarked ? "border-[var(--color-erro)]" : "border-transparent"} ${canMark ? "active:scale-[.98]" : ""}`}
                    >
                      <Piece kind={p.piece} accessory={p.accessory} size={26} />
                      <span className="min-w-0">
                        <span className={`block truncate font-semibold ${cancelled ? "line-through opacity-55" : ""} ${text ? "" : "text-[var(--fg-2)] italic"}`}>{text || "em branco"}</span>
                        <span className="block text-[12.5px] text-[var(--fg-2)]">
                          {p.id === view.me ? "você" : p.name}
                          {marks.length > 0 && ` · ${marks.length} ${marks.length === 1 ? "voto" : "votos"} para anular`}
                        </span>
                      </span>
                      <span className={`num rounded-full px-2.5 py-0.5 text-[15px] ${pts === 10 ? "bg-[var(--color-menta)] text-[var(--color-tinta)]" : pts === 5 ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "text-[var(--fg-2)]"}`}>{pts}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <div className="card grid gap-1.5 rounded-[22px] p-4">
          <b>Pontos desta letra</b>
          {[...s.players]
            .sort((a, b) => (totals[b.id] ?? 0) - (totals[a.id] ?? 0))
            .map((p) => (
              <span key={p.id} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Piece kind={p.piece} accessory={p.accessory} size={24} />
                  {p.id === view.me ? "Você" : p.name}
                </span>
                <span className="num">+{totals[p.id] ?? 0}</span>
              </span>
            ))}
        </div>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    body = (
      <>
        <h1 className="text-center">Mais rápido no gatilho</h1>
        <Podium entries={entriesOf(s.players, s.scores)} />
        <Scoreboard players={s.players} scores={s.scores} unit="pts" afterPodium />
        <EndButtons view={view} room={room} />
      </>
    );
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {body}
    </Shell>
  );
}

/* ---------- Quem disse isso? ---------- */

export function QuemDisseRoom({ view, room }: Common) {
  const s = view.match!.state as QuemDisseView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = finder(s.players);
  const promptCard = (
    <div className="rounded-[26px] bg-[var(--color-lilas)] p-5 text-[var(--color-tinta)] shadow-[0_6px_0_var(--color-lilas-d)]">
      <span className="text-[13.5px] font-bold opacity-75">{themeLabel(s.prompt.theme)}</span>
      <p className="font-display mt-1 text-[clamp(22px,6vw,28px)] leading-snug font-black text-balance">{s.prompt.text}</p>
    </div>
  );

  let body: React.ReactNode;
  if (s.phase === "write") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Pergunta" />
        {promptCard}
        <WriteBox mine={s.myAnswer} label="Sua resposta (ninguém vai ver que é sua)" placeholder="Conta aí" max={100} pending={room.pending} onSend={(text) => game({ type: "write", text })} />
        <Status players={s.players} done={s.answered} offline={offline} label="Quem já respondeu" me={view.me} />
        {amHost && (
          <div className="grid gap-2">
            {s.answered.length >= 2 && s.answered.length < s.players.length && (
              <button className="btn btn-ghost" onClick={() => game({ type: "open-guess" })}>
                Começar os chutes com quem já respondeu
              </button>
            )}
            {s.answered.length === 0 && (
              <button className={linkBtn} onClick={() => game({ type: "swap" })}>
                Trocar a pergunta
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "guess") {
    const options = s.authors.filter((id) => id !== view.me);
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Pergunta" />
        {promptCard}
        <h1 className="text-center text-[clamp(24px,7vw,32px)]">Quem disse isso?</h1>
        <ul className="grid gap-3">
          {s.ballot.map((b, i) => (
            <motion.li key={b.id} initial={reduce ? false : { y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.05 }} className={`card grid gap-2.5 rounded-[22px] p-4 ${b.mine ? "opacity-60" : ""}`}>
              <b className="text-[17px] leading-snug">“{b.text}”</b>
              {b.mine ? (
                <span className="text-[13.5px] text-[var(--fg-2)]">sua resposta</span>
              ) : (
                <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={`Quem escreveu: ${b.text}`}>
                  {options.map((id) => {
                    const p = P(id);
                    const on = s.myGuesses[b.id] === id;
                    return (
                      <button
                        key={id}
                        role="radio"
                        aria-checked={on}
                        disabled={room.pending}
                        onClick={() => game({ type: "guess", ballotId: b.id, targetId: id }, true).then((ok) => ok && play("tap"))}
                        className={`inline-flex items-center gap-1.5 rounded-full border-2 py-[3px] pr-3 pl-1 text-[14px] font-semibold ${on ? "border-[var(--color-lilas-d)] bg-[var(--color-lilas)] text-[var(--color-tinta)]" : "border-[var(--line)] bg-[var(--card)]"}`}
                      >
                        <Piece kind={p.piece} accessory={p.accessory} size={24} mood={on ? "sus" : "neutral"} />
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.li>
          ))}
        </ul>
        <Status players={s.players} done={s.done} offline={offline} label="Quem já chutou tudo" me={view.me} />
        {amHost && s.done.length > 0 && s.done.length < s.players.length && (
          <button className="btn btn-ghost" onClick={() => game({ type: "reveal" })}>
            Revelar com quem já chutou
          </button>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Pergunta" />
        <p className="text-center font-display text-[clamp(20px,5.5vw,25px)] leading-tight font-black text-balance">{s.prompt.text}</p>
        <ul className="grid gap-2.5">
          {s.ballot.map((b, i) => {
            const author = b.author ? P(b.author) : null;
            const right = Object.entries(s.guesses)
              .filter(([, m]) => m[b.id] === b.author)
              .map(([id]) => id);
            const fooled = Object.entries(s.guesses).filter(([, m]) => m[b.id] && m[b.id] !== b.author).length;
            return (
              <motion.li key={b.id} initial={reduce ? false : { x: -14, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.15 }} className="grid grid-cols-[auto_1fr] items-center gap-3 rounded-[20px] bg-[var(--card)] p-3">
                {author && <Piece kind={author.piece} accessory={author.accessory} size={42} mood={fooled > 0 ? "happy" : "sus"} />}
                <div className="grid min-w-0 gap-0.5">
                  <b className="text-[16px] leading-snug">“{b.text}”</b>
                  <span className="text-[14px] font-bold">{author ? (author.id === view.me ? "Você" : author.name) : ""}</span>
                  <span className="text-[13px] opacity-75">
                    {right.length ? `Acertaram: ${right.map((id) => (id === view.me ? "você" : P(id).name)).join(", ")}` : "Ninguém acertou"}
                    {fooled > 0 && ` · enganou ${fooled}`}
                  </span>
                </div>
              </motion.li>
            );
          })}
        </ul>
        {Object.keys(s.gained).length > 0 && (
          <p className="text-center text-[15px] text-[var(--fg-2)]">
            {Object.entries(s.gained)
              .sort((a, b) => b[1] - a[1])
              .map(([id, n]) => `${id === view.me ? "você" : P(id).name} +${n}`)
              .join(" · ")}
          </p>
        )}
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    body = (
      <>
        <h1 className="text-center">Quem mais conhece a turma</h1>
        <Podium entries={entriesOf(s.players, s.scores)} />
        <Scoreboard players={s.players} scores={s.scores} unit="pts" afterPodium />
        <EndButtons view={view} room={room} />
      </>
    );
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {body}
    </Shell>
  );
}

/* ---------- Dicionário maluco ---------- */

export function DicionarioRoom({ view, room }: Common) {
  const s = view.match!.state as DicionarioView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = finder(s.players);
  const wordCard = (
    <div className="grid justify-items-center gap-1 rounded-[26px] bg-[var(--color-gema)] px-5 py-6 text-center text-[var(--color-tinta)] shadow-[0_6px_0_var(--color-gema-d)]">
      <span className="text-[13.5px] font-bold opacity-75">O que significa…</span>
      <p className="font-display text-[clamp(32px,10vw,46px)] leading-none font-black break-words">{s.word.word}</p>
      <span className="text-[13px] font-semibold opacity-70">substantivo, adjetivo ou verbo? Você decide.</span>
    </div>
  );

  let body: React.ReactNode;
  if (s.phase === "write") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Palavra" />
        {wordCard}
        <WriteBox mine={s.myAnswer} label="Invente um significado com cara de dicionário" placeholder="Ex.: Pessoa que…" max={120} pending={room.pending} onSend={(text) => game({ type: "write", text })} />
        <Status players={s.players} done={s.answered} offline={offline} label="Quem já inventou" me={view.me} />
        {amHost && (
          <div className="grid gap-2">
            {s.answered.length >= 1 && s.answered.length < s.players.length && (
              <button className="btn btn-ghost" onClick={() => game({ type: "open-vote" })}>
                Abrir a votação com quem já inventou
              </button>
            )}
            {s.answered.length === 0 && (
              <button className={linkBtn} onClick={() => game({ type: "swap" })}>
                Essa todo mundo conhece: trocar a palavra
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "vote") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Palavra" />
        {wordCard}
        <h2 className="text-center">Qual é o significado de verdade?</h2>
        <ul className="grid gap-2.5" role="radiogroup" aria-label="Significados">
          {s.options.map((o, i) => {
            const on = s.myVote === o.id;
            return (
              <motion.li key={o.id} initial={reduce ? false : { y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.05 }}>
                <button
                  role="radio"
                  aria-checked={on}
                  disabled={o.mine || room.pending}
                  onClick={() => game({ type: "vote", optionId: o.id }).then((ok) => ok && play("confirm"))}
                  className={`w-full rounded-[20px] border-[2.5px] px-4 py-3.5 text-left text-[16.5px] leading-snug font-semibold transition-transform active:scale-[.98] ${on ? "border-[var(--color-gema)] bg-[var(--color-gema-t)] text-[var(--color-tinta)]" : "border-[var(--line)] bg-[var(--card)]"} ${o.mine ? "opacity-55" : ""}`}
                >
                  {o.text}
                  {o.mine && <span className="mt-0.5 block text-[13px] font-normal">sua invenção</span>}
                </button>
              </motion.li>
            );
          })}
        </ul>
        <Status players={s.players} done={s.voted} offline={offline} label="Quem já votou" me={view.me} />
        {amHost && s.voted.length > 0 && (
          <button className="btn btn-ghost" onClick={() => game({ type: "reveal" })}>
            Revelar com quem já votou
          </button>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    const votersOf = (id: string) => Object.entries(s.votes).filter(([, v]) => v === id).map(([voter]) => voter);
    const sorted = [...s.options].sort((a, b) => (a.real ? -1 : b.real ? 1 : votersOf(b.id).length - votersOf(a.id).length));
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Palavra" />
        <p className="text-center font-display text-[clamp(28px,8vw,38px)] leading-none font-black">{s.word.word}</p>
        <ul className="grid gap-2.5">
          {sorted.map((o, i) => {
            const author = o.author ? P(o.author) : null;
            const voters = votersOf(o.id);
            return (
              <motion.li
                key={o.id}
                initial={reduce ? false : { x: -14, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: i * 0.12 }}
                className={`grid gap-1 rounded-[20px] p-3.5 ${o.real ? "bg-[var(--color-menta)] text-[var(--color-tinta)] shadow-[0_5px_0_var(--color-menta-d)]" : "bg-[var(--card)]"}`}
              >
                <span className="text-[13px] font-bold opacity-80">{o.real ? "✔ O significado de verdade" : author ? (author.id === view.me ? "Sua invenção" : `Invenção de ${author.name}`) : ""}</span>
                <b className="text-[16px] leading-snug">{o.text}</b>
                <span className="text-[13px] opacity-75">{voters.length ? `${o.real ? "Acertaram" : "Caíram"}: ${voters.map((id) => (id === view.me ? "você" : P(id).name)).join(", ")}` : o.real ? "Ninguém acertou!" : "Ninguém caiu"}</span>
              </motion.li>
            );
          })}
        </ul>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    body = (
      <>
        <h1 className="text-center">Mestre da enganação</h1>
        <Podium entries={entriesOf(s.players, s.scores)} />
        <Scoreboard players={s.players} scores={s.scores} unit="pts" afterPodium />
        <EndButtons view={view} room={room} />
      </>
    );
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {body}
    </Shell>
  );
}

/* ---------- Termômetro ---------- */

/** Régua de 0 a 10 com a nota de verdade e os chutes de cada um. */
function Thermo({ truth, guesses, players, me }: { truth: number; guesses: [string, number][]; players: Player[]; me: string }) {
  const reduce = useReducedMotion();
  const P = finder(players);
  const at = (v: number) => `${4 + v * 9.2}%`;
  return (
    <div className="relative mt-10 mb-2 h-6">
      <div className="absolute inset-0 rounded-full" style={{ background: "linear-gradient(90deg, var(--color-ceu), var(--color-gema), var(--color-erro))" }} />
      {Array.from({ length: 11 }, (_, v) => (
        <span key={v} className="absolute top-7 -translate-x-1/2 text-[12px] font-bold text-[var(--fg-2)]" style={{ left: at(v) }}>
          {v}
        </span>
      ))}
      {guesses.map(([id, v], i) => {
        const p = P(id);
        return (
          <motion.span key={id} initial={reduce ? false : { y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 + i * 0.08 }} className="absolute -top-8 -translate-x-1/2" style={{ left: at(v), zIndex: 1 }} title={id === me ? "você" : p.name}>
            <Piece kind={p.piece} accessory={p.accessory} size={26} />
          </motion.span>
        );
      })}
      <motion.span
        initial={reduce ? false : { scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 12, delay: 0.1 }}
        className="absolute top-1/2 grid size-11 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-[3px] border-white bg-[var(--color-tinta)] text-white shadow-lg"
        style={{ left: at(truth), zIndex: 2 }}
      >
        <span className="num text-[20px]">{truth}</span>
      </motion.span>
    </div>
  );
}

export function TermometroRoom({ view, room }: Common) {
  const s = view.match!.state as TermometroView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = finder(s.players);
  const target = P(s.targetId);
  const isTarget = s.targetId === view.me;
  const itemCard = (
    <div className="grid justify-items-center gap-1.5 rounded-[26px] bg-[var(--card)] px-5 py-6 text-center shadow-[inset_0_0_0_2.5px_var(--line)]">
      <span className="text-[13.5px] font-bold text-[var(--fg-2)]">{themeLabel(s.item.theme)}</span>
      <p className="font-display text-[clamp(26px,8vw,38px)] leading-[1.08] font-black text-balance">{s.item.text}</p>
    </div>
  );
  const whose = (
    <div className="flex items-center justify-center gap-2.5">
      <Piece kind={target.piece} accessory={target.accessory} size={48} mood={isTarget ? "wow" : "sus"} alive />
      <span className="font-display text-[19px] font-black">{isTarget ? "É a sua vez!" : `Vez de ${target.name}`}</span>
    </div>
  );

  let body: React.ReactNode;
  if (s.phase === "guess") {
    const targetReady = s.set.includes(s.targetId);
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Assunto" />
        {whose}
        {itemCard}
        <p className="text-center text-[16px] font-bold">{isTarget ? "De 0 (odeio) a 10 (amo): quanto você gosta disso? Ninguém vê sua nota." : `Que nota ${target.name} deu para isso, de 0 (odeia) a 10 (ama)?`}</p>
        <NumberPad label={isTarget ? "Sua nota" : `Seu chute para a nota de ${target.name}`} value={s.myValue ?? undefined} onPick={(n) => game({ type: "set", value: n }, true).then((ok) => ok && play("tap"))} />
        <Status players={s.players} done={s.set} offline={offline} label="Quem já escolheu" me={view.me} />
        {!targetReady && !isTarget && <p className="muted text-center text-[15px]">Esperando {target.name} dar a nota.</p>}
        {amHost && (
          <div className="grid gap-2">
            {targetReady && s.set.length >= 2 && s.set.length < s.players.length && (
              <button className="btn btn-ghost" onClick={() => game({ type: "reveal" })}>
                Revelar com quem já chutou
              </button>
            )}
            {s.set.length === 0 && (
              <button className={linkBtn} onClick={() => game({ type: "swap" })}>
                Trocar o assunto
              </button>
            )}
            {offline.has(s.targetId) && (
              <button className={linkBtn} onClick={() => game({ type: "skip-target" })}>
                {target.name} está sem sinal: passar a vez
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    const truth = s.values[s.targetId] ?? 0;
    const guesses = Object.entries(s.values).filter(([id]) => id !== s.targetId);
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Assunto" />
        <p className="text-center font-display text-[clamp(22px,6vw,28px)] leading-tight font-black text-balance">{s.item.text}</p>
        <p className="text-center text-[16px]">
          {isTarget ? "Você deu" : `${target.name} deu`} <b className="num text-[22px]">{truth}</b>
        </p>
        <Thermo truth={truth} guesses={guesses} players={s.players} me={view.me} />
        <ul className="card mt-4 grid gap-1.5 rounded-[22px] p-4">
          {[...guesses]
            .sort((a, b) => Math.abs(a[1] - truth) - Math.abs(b[1] - truth))
            .map(([id, v]) => {
              const p = P(id);
              const pts = termometroPoints(Math.abs(v - truth));
              return (
                <li key={id} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Piece kind={p.piece} accessory={p.accessory} size={24} mood={pts === 3 ? "happy" : pts ? "neutral" : "sad"} />
                    {id === view.me ? "Você" : p.name} chutou <span className="num">{v}</span>
                  </span>
                  <span className={`num ${pts ? "" : "text-[var(--fg-2)]"}`}>+{pts}</span>
                </li>
              );
            })}
          {s.gained[s.targetId] ? <li className="text-[14px] text-[var(--fg-2)]">Alguém acertou em cheio: {isTarget ? "você ganha" : `${target.name} ganha`} +1.</li> : null}
        </ul>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    body = (
      <>
        <h1 className="text-center">Quem lê a turma como ninguém</h1>
        <Podium entries={entriesOf(s.players, s.scores)} />
        <Scoreboard players={s.players} scores={s.scores} unit="pts" afterPodium />
        <EndButtons view={view} room={room} />
      </>
    );
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {body}
    </Shell>
  );
}
