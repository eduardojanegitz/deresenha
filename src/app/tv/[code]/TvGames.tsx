"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { standings, type Player } from "@/engine/core";
import { provavelTally, type ProvavelView } from "@/engine/provavel";
import type { QuizView } from "@/engine/quiz";
import type { TvView } from "@/rooms/room";
import { useSound } from "@/ui/sound";
import { TvPiece } from "./tvUi";

/** Mesmas cores e marcas das alternativas no celular (QuizRoom). */
const OPTION = [
  { bg: "var(--color-gema)", shadow: "var(--color-gema-d)", mark: "●" },
  { bg: "var(--color-chiclete)", shadow: "var(--color-chiclete-d)", mark: "▲" },
  { bg: "var(--color-ceu)", shadow: "var(--color-ceu-d)", mark: "■" },
  { bg: "var(--color-menta)", shadow: "var(--color-menta-d)", mark: "◆" },
];

/** Bonecos de quem está jogando: apagado enquanto pensa, animado depois de responder. */
function Waiting({ players, done, view }: { players: Player[]; done: string[]; view: TvView }) {
  const gone = new Set(view.players.filter((p) => p.left).map((p) => p.id));
  return (
    <ul className="flex flex-wrap justify-center gap-x-[1.4em] gap-y-[.6em]" aria-label="Quem já respondeu">
      {players
        .filter((p) => !gone.has(p.id))
        .map((p) => {
          const ok = done.includes(p.id);
          return (
            <motion.li key={p.id} className="grid w-[6em] justify-items-center gap-[.2em]" animate={{ y: ok ? ["0em", "-1em", "0em"] : "0em" }}>
              <TvPiece kind={p.piece} accessory={p.accessory} size={3.6} mood={ok ? "happy" : "neutral"} dim={!ok} />
              <span className={`max-w-full truncate font-bold ${ok ? "" : "text-[var(--fg-2)]"}`}>{p.name}</span>
            </motion.li>
          );
        })}
    </ul>
  );
}

/* ---------- Quiz Relâmpago ---------- */

export function QuizTv({ s, view, serverNow }: { s: QuizView; view: TvView; serverNow: () => number }) {
  const { play } = useSound();
  const reduce = useReducedMotion();
  const open = s.phase === "question";
  const end = s.startedAt + s.config.seconds * 1000;
  const [left, setLeft] = useState(s.config.seconds);
  const last = useRef(-1);
  useEffect(() => {
    if (!open) return;
    const tick = () => {
      const sec = Math.min(s.config.seconds, Math.max(0, Math.ceil((end - serverNow()) / 1000)));
      setLeft(sec);
      if (sec !== last.current && sec > 0 && sec <= 5) play("tick");
      last.current = sec;
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [open, end, serverNow, play, s.config.seconds]);

  const answers = s.answers ?? {};
  const low = left <= 5;
  return (
    <div className="grid h-full grid-rows-[auto_1fr_auto] gap-[1.5em]">
      <div className="grid grid-cols-[1fr_auto] items-center gap-[2em]">
        <div>
          <p className="text-[1.3em] font-bold text-[var(--fg-2)]">
            Pergunta {s.index} de {s.config.questions}
          </p>
          <h1 className="mt-[.15em] !text-[3.1em] text-balance">{s.question.text}</h1>
        </div>
        {open && (
          <motion.b key={low ? left : "ok"} initial={low && !reduce ? { scale: 1.3 } : false} animate={{ scale: 1 }} className={`num grid size-[1.9em] place-items-center rounded-full text-[4em] ${low ? "bg-[var(--color-erro)] text-white" : "bg-[var(--card)]"}`} role="timer">
            {left}
          </motion.b>
        )}
      </div>
      <ul className="grid grid-cols-2 content-center gap-[1.2em]">
        {s.question.options.map((opt, i) => {
          const st = OPTION[i]!;
          const right = !open && s.question.answer === i;
          const who = open ? [] : s.players.filter((p) => answers[p.id]?.choice === i);
          return (
            <motion.li
              key={`${s.index}-${i}`}
              initial={reduce ? false : { opacity: 0, y: 30 }}
              animate={{ opacity: open || right ? 1 : 0.35, y: 0, scale: right && !reduce ? [1, 1.06, 1.02] : 1 }}
              transition={{ delay: open && !reduce ? i * 0.1 : 0 }}
              className="grid min-h-[7em] content-center gap-[.6em] rounded-[1.6em] px-[1.6em] py-[1em] text-[var(--color-tinta)]"
              style={{ background: st.bg, boxShadow: `0 .4em 0 ${st.shadow}` }}
            >
              <span className="font-display flex items-center gap-[.6em] text-[2em] leading-tight font-extrabold">
                <span aria-hidden="true">{st.mark}</span>
                {opt}
                {right && <span className="ml-auto text-[.6em]">Correta</span>}
              </span>
              {who.length > 0 && (
                <span className="flex flex-wrap gap-[.4em]">
                  {who.map((p) => (
                    <span key={p.id} className="rounded-full bg-white/65 px-[.8em] py-[.15em] font-bold">
                      {p.name}
                      {right && ` +${s.gained[p.id] ?? 0}`}
                    </span>
                  ))}
                </span>
              )}
            </motion.li>
          );
        })}
      </ul>
      {open ? <Waiting players={s.players} done={s.answered} view={view} /> : <ScoreStrip players={s.players} scores={s.scores} />}
    </div>
  );
}

/** Os cinco primeiros, lado a lado. */
function ScoreStrip({ players, scores }: { players: Player[]; scores: Record<string, number> }) {
  return (
    <ol className="flex flex-wrap justify-center gap-[.8em]" aria-label="Placar">
      {standings(players, scores)
        .slice(0, 5)
        .map((r) => (
          <motion.li layout key={r.player.id} className="flex items-center gap-[.6em] rounded-[1.2em] bg-[var(--card)] px-[1em] py-[.5em]">
            <span className="num text-[1.2em] text-[var(--fg-2)]">{r.position}</span>
            <TvPiece kind={r.player.piece} accessory={r.player.accessory} size={2.6} mood={r.position === 1 && r.score > 0 ? "happy" : "neutral"} />
            <b className="max-w-[9em] truncate text-[1.1em]">{r.player.name}</b>
            <span className="num text-[1.5em]">{r.score}</span>
          </motion.li>
        ))}
    </ol>
  );
}

/* ---------- Quem é mais provável? ---------- */

export function ProvavelTv({ s, view }: { s: ProvavelView; view: TvView }) {
  const reduce = useReducedMotion();
  const open = s.phase === "vote";
  const tally = provavelTally(s.votes);
  const winners = s.players.filter((p) => s.winners.includes(p.id));
  const others = s.players.filter((p) => !s.winners.includes(p.id) && tally[p.id]).sort((a, b) => tally[b.id]! - tally[a.id]!);
  const count = (id: string) => `${tally[id] ?? 0} ${tally[id] === 1 ? "voto" : "votos"}`;
  return (
    <div className="grid h-full grid-rows-[auto_1fr_auto] gap-[1.5em] text-center">
      <p className="text-[1.3em] font-bold text-[var(--fg-2)]">
        Rodada {s.round} de {s.config.rounds}
      </p>
      {open ? (
        <motion.h1 key={s.prompt.id} initial={reduce ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto max-w-[16em] self-center !text-[5em] text-balance">
          {s.prompt.text}
        </motion.h1>
      ) : (
        <div className="grid content-center justify-items-center gap-[1.2em]">
          <div className="flex flex-wrap justify-center gap-[3em]">
            {winners.map((p) => (
              <motion.div key={p.id} className="grid justify-items-center gap-[.5em]" initial={reduce ? false : { y: "-18em", opacity: 0 }} animate={{ y: "0em", opacity: 1 }} transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.4 }}>
                <TvPiece kind={p.piece} accessory={p.accessory} size={winners.length > 2 ? 7 : 11} mood="wow" />
                <b className="font-display text-[3.4em] leading-none font-black text-[var(--color-gema)]">{p.name}</b>
                <span className="text-[1.4em] font-bold">{count(p.id)}</span>
              </motion.div>
            ))}
          </div>
          <h1 className="max-w-[24em] !text-[2.4em] text-balance">{s.prompt.text}</h1>
        </div>
      )}
      {open ? (
        <Waiting players={s.players} done={s.voted} view={view} />
      ) : (
        <ul className="flex flex-wrap justify-center gap-[.8em]" aria-label="Outros votados">
          {others.map((p) => (
            <li key={p.id} className="flex items-center gap-[.6em] rounded-[1.2em] bg-[var(--card)] px-[1em] py-[.5em]">
              <TvPiece kind={p.piece} accessory={p.accessory} size={2.4} />
              <b className="text-[1.1em]">{p.name}</b>
              <span className="text-[var(--fg-2)]">{count(p.id)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
