"use client";

import { joinNames } from "@/engine/core";
import { motion, useReducedMotion } from "motion/react";
import { nightLeaders, rulesFor, useAutoCountdown } from "@/app/sala/[code]/Automatico";
import { getGame } from "@/games/registry";
import type { TvView } from "@/rooms/room";
import { TvPiece } from "./tvUi";

/** Noite no automático no telão. A TV só mostra a contagem: quem avisa o servidor são os celulares. */
export function AutoIntroTv({ view, serverNow }: { view: TvView; serverNow: () => number }) {
  const reduce = useReducedMotion();
  const a = view.auto!;
  const left = useAutoCountdown(view, serverNow);
  const x = a.steps[a.i]!;
  const g = getGame(x.game)!;
  const host = view.players.find((p) => p.id === view.hostId)?.nickname;
  if (a.stage === "review")
    return (
      <div className="grid content-center gap-[2em]">
        <div>
          <h1 className="!text-[3.6em]">A noite de vocês</h1>
          <p className="mt-[.4em] text-[1.6em] text-[var(--fg-2)]">{host} começa pelo celular. Dá tempo de entrar com o código {view.code}.</p>
        </div>
        <ol className="grid grid-cols-4 gap-[1.2em]">
          {a.steps.slice(0, 16).map((s, i) => {
            const game = getGame(s.game)!;
            return (
              <li key={`${i}-${s.game}`} className={`flex items-center gap-[.8em] rounded-[1.2em] p-[1em] ${s.final ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "bg-[var(--card)]"}`}>
                <TvPiece kind={game.piece} size={3} accessory={s.final ? "coroa" : null} mood="happy" />
                <b className="text-[1.3em] leading-tight">
                  {game.name}
                  {s.final && <span className="block text-[.8em] font-semibold">Grande final</span>}
                </b>
              </li>
            );
          })}
        </ol>
      </div>
    );
  return (
    <div className="grid grid-cols-[1fr_1.1fr] items-center gap-[4em]">
      <motion.section key={x.game} className="grid justify-items-center gap-[1.2em] text-center" initial={reduce ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 240, damping: 18 }}>
        <span className="rounded-full bg-[var(--color-gema)] px-[1.2em] py-[.4em] text-[1.5em] font-bold text-[var(--color-tinta)]">{x.final ? "Grande final: medalhas em dobro" : `Jogo ${a.i + 1} de ${a.steps.length}`}</span>
        <div className="mt-[2.4em]">
          <TvPiece kind={g.piece} size={13} mood="happy" accessory={x.final ? "coroa" : null} />
        </div>
        <h1 className="!text-[4.4em]">{g.name}</h1>
        <p className="text-[2em] font-bold" role="timer">
          {left === null ? "Em espera" : left > 0 ? `Começa em ${left}` : "Começando…"}
        </p>
      </motion.section>
      <section className="rounded-[1.8em] bg-[var(--card)] p-[2.2em]">
        <h2 className="mb-[.7em] !text-[2.2em]">Como joga</h2>
        <ol className="grid list-decimal gap-[.6em] pl-[1.4em] text-[1.55em]">
          {rulesFor(g).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
        <p className="mt-[1.4em] text-[1.3em] text-[var(--fg-2)]">
          Chegou agora? Entre com o código <b className="text-[var(--fg)]">{view.code}</b>.
        </p>
      </section>
    </div>
  );
}

/** Faixa no pé do pódio com o que vem a seguir. */
export function AutoNextTv({ view, serverNow }: { view: TvView; serverNow: () => number }) {
  const a = view.auto!;
  const left = useAutoCountdown(view, serverNow);
  const x = a.steps[a.i + 1];
  return (
    <p className="justify-self-center rounded-full bg-[var(--card)] px-[1.6em] py-[.6em] text-[1.5em]">
      {x ? (x.final ? "A seguir, a grande final: " : "A seguir: ") : "A seguir: "}
      <b>{x ? getGame(x.game)?.name : "quem levou a noite"}</b>
      {left !== null && <span className="num"> · {left} s</span>}
    </p>
  );
}

export function AutoOverTv({ view }: { view: TvView }) {
  const reduce = useReducedMotion();
  const top = nightLeaders(view);
  return (
    <div className="grid place-content-center justify-items-center gap-[1.4em] text-center">
      <p className="text-[2.4em] font-bold">A noite acabou. A coroa vai para…</p>
      <motion.div className="mt-[2.4em] flex flex-wrap justify-center gap-[1.4em]" initial={reduce ? false : { opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 14, delay: 0.8 }}>
        {top.map((r) => (
          <TvPiece key={r.player.id} kind={r.player.piece} size={top.length > 2 ? 9 : 15} mood="happy" accessory="coroa" />
        ))}
      </motion.div>
      <h1 className="!text-[5em]">{top.length > 0 ? joinNames(top.map((r) => r.player.name)) : "Ninguém, desta vez"}</h1>
      {top[0] && (
        <p className="text-[2em] text-[var(--fg-2)]">
          {top[0].score} {top[0].score === 1 ? "medalha" : "medalhas"} na noite
        </p>
      )}
    </div>
  );
}
