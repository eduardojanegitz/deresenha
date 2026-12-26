"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { themeLabel } from "@/content/library";
import type { Player } from "@/engine/core";
import type { BombaView } from "@/engine/bomba";
import { concordoPoints, type ConcordoView } from "@/engine/concordo";
import type { EmojiView } from "@/engine/emoji";
import type { FakeFatoView } from "@/engine/fakefato";
import type { RoomView } from "@/rooms/room";
import { NumberPad, Podium, Progress, Scoreboard, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { EndButtons, HostNext, Shell, Status, useCommon, type Common } from "./ExtraRooms";
import { DeadlineRing, useDeadline, type Room } from "./RoomScreen";

/* Telas de Emoji Charada, Bomba-relógio, Fake ou fato e Concordo ou discordo (motores em src/engine). */

export const finder = (players: Player[]) => (id: string) => players.find((p) => p.id === id) ?? ({ id, name: "?", piece: "bolota" } as Player);
export const entriesOf = (players: Player[], scores: Record<string, number>) => players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: scores[p.id] ?? 0 }));
export const linkBtn = "py-2 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4";

export function EndScreen({ view, room, title, players, scores, unit = "pts", extra }: Common & { title: string; players: Player[]; scores: Record<string, number>; unit?: string; extra?: React.ReactNode }) {
  return (
    <>
      <h1 className="text-center">{title}</h1>
      <Podium entries={entriesOf(players, scores)} />
      <Scoreboard players={players} scores={scores} unit={unit} afterPodium />
      {extra}
      <EndButtons view={view} room={room} />
    </>
  );
}

/* ---------- Emoji Charada ---------- */

export function EmojiRoom({ view, room }: Common) {
  const s = view.match!.state as EmojiView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const left = useDeadline(view, room);
  const [text, setText] = useState("");
  const [miss, setMiss] = useState(false);
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = finder(s.players);
  const solvedMe = s.solved.includes(view.me);
  const big = (
    <motion.p
      key={s.puzzle.id}
      initial={reduce ? false : { scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 16 }}
      className="text-center text-[clamp(44px,15vw,72px)] leading-[1.15] tracking-[0.06em] text-balance"
      aria-label={`Emojis: ${s.puzzle.emojis}`}
    >
      {s.puzzle.emojis}
    </motion.p>
  );

  let body: React.ReactNode;
  if (s.phase === "guess") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Charada" />
        {left !== null && <DeadlineRing left={left} total={s.config.seconds} />}
        <div className="grid justify-items-center gap-2 rounded-[26px] bg-[var(--card)] px-4 py-6 shadow-[inset_0_0_0_2.5px_var(--line)]">
          <span className="text-[14px] font-bold text-[var(--fg-2)]">{s.puzzle.theme}</span>
          {big}
        </div>
        {solvedMe ? (
          <p className="text-center font-display text-[22px] font-black text-[var(--color-ok)]">Acertou! +{s.gained[view.me] ?? 0}</p>
        ) : (
          <form
            className="grid gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              const t = text.trim();
              if (!t) return;
              game({ type: "guess", text: t }, true).then((ok) => {
                if (!ok) return;
                setText("");
                setMiss(true);
              });
            }}
          >
            <label className="grid gap-1.5">
              <span className="font-semibold">O que é?</span>
              <input className="input" value={text} maxLength={80} autoComplete="off" placeholder="Escreva seu palpite" onChange={(e) => (setText(e.target.value), setMiss(false))} />
            </label>
            {miss && s.myAttempts > 0 && <p className="text-center text-[15px] font-semibold text-[var(--color-erro)]">Não é isso. Tente de novo!</p>}
            <button className="btn btn-gema" disabled={!text.trim() || room.pending}>
              Chutar
            </button>
          </form>
        )}
        <Status players={s.players} done={s.solved} offline={offline} label="Quem já acertou" me={view.me} />
        {amHost && (
          <div className="grid gap-2">
            {s.solved.length === 0 && (
              <button className={linkBtn} onClick={() => game({ type: "swap" })}>
                Trocar a charada
              </button>
            )}
            <button className={linkBtn} onClick={() => game({ type: "reveal" })}>
              Ninguém vai acertar: mostrar a resposta
            </button>
          </div>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    const order = [...s.solved];
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Charada" />
        {big}
        <p className="text-center font-display text-[clamp(26px,8vw,36px)] leading-tight font-black text-balance">{s.puzzle.answer}</p>
        <ul className="card grid gap-1.5 rounded-[22px] p-4">
          {order.length === 0 && <li className="text-center text-[var(--fg-2)]">Ninguém acertou esta.</li>}
          {order.map((id, i) => {
            const p = P(id);
            return (
              <li key={id} className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Piece kind={p.piece} accessory={p.accessory} size={24} mood="happy" />
                  {i + 1}º {id === view.me ? "Você" : p.name}
                </span>
                <span className="num">+{s.gained[id] ?? 0}</span>
              </li>
            );
          })}
        </ul>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    body = <EndScreen view={view} room={room} title="Quem fala emoji fluente" players={s.players} scores={s.scores} />;
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {body}
    </Shell>
  );
}

/* ---------- Bomba-relógio ---------- */

/** Como o useDeadline, mas mudo e sem mostrar nada: ninguém pode saber quando a bomba explode. */
function useSilentDeadline(view: RoomView, room: Room) {
  const sent = useRef<number | null>(null);
  useEffect(() => {
    if (!view.deadline) return;
    const deadline = view.deadline;
    const grace = view.me === view.hostId ? 300 : 2500;
    const id = window.setInterval(() => {
      if (deadline - room.serverNow() < -grace && sent.current !== deadline) {
        sent.current = deadline;
        room.act({ type: "time-up" }, { quiet: true });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [view.deadline, view.me, view.hostId, room]);
}

function Bomb({ passes, boom }: { passes: number; boom?: boolean }) {
  const reduce = useReducedMotion();
  const speed = Math.max(0.28, 1.1 - passes * 0.07);
  return (
    <motion.div
      className="mx-auto grid size-[170px] place-items-center text-[120px] leading-none select-none"
      aria-hidden="true"
      animate={reduce ? undefined : boom ? { scale: [1, 1.6, 1.2], rotate: [0, -8, 6, 0] } : { scale: [1, 1.12, 1] }}
      transition={boom ? { duration: 0.6 } : { duration: speed, repeat: Infinity, ease: "easeInOut" }}
    >
      {boom ? "💥" : "💣"}
    </motion.div>
  );
}

export function BombaRoom({ view, room }: Common) {
  const s = view.match!.state as BombaView;
  const { game } = useCommon({ view, room });
  const { play } = useSound();
  useSilentDeadline(view, room);
  useTone(s.phase === "boom" ? "noite" : null);
  const P = finder(s.players);
  const holder = P(s.holderId);
  const mine = s.holderId === view.me;
  const lastHolder = useRef(s.holderId);
  useEffect(() => {
    if (s.phase === "play" && lastHolder.current !== s.holderId) play(s.holderId === view.me ? "hit" : "tap");
    lastHolder.current = s.holderId;
  }, [s.holderId, s.phase, view.me, play]);
  useEffect(() => {
    if (s.phase === "boom") play("miss");
  }, [s.phase, play]);

  let body: React.ReactNode;
  if (s.phase === "play") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Bomba" />
        <div className="grid justify-items-center gap-1.5 rounded-[26px] bg-[var(--card)] px-5 py-5 text-center shadow-[inset_0_0_0_2.5px_var(--line)]">
          <span className="text-[14px] font-bold text-[var(--fg-2)]">O tema é</span>
          <p className="font-display text-[clamp(24px,7.5vw,34px)] leading-[1.08] font-black text-balance">{s.topic.text}</p>
        </div>
        <Bomb passes={s.passes} />
        <div className="flex items-center justify-center gap-2.5">
          <Piece kind={holder.piece} accessory={holder.accessory} size={44} mood={mine ? "wow" : "sus"} alive />
          <span className="font-display text-[20px] font-black">{mine ? "Está com você!" : `Está com ${holder.name}`}</span>
        </div>
        {mine ? (
          <button className="btn btn-gema min-h-[84px] text-[24px]" onClick={() => game({ type: "pass" }, true)}>
            Falei! Passar a bomba
          </button>
        ) : (
          <p className="muted text-center text-[15px]">Quando chegar em você, fale uma coisa do tema em voz alta e passe rápido. Não vale repetir!</p>
        )}
        <p className="text-center text-[14px] text-[var(--fg-2)]">
          {s.passes} {s.passes === 1 ? "passada" : "passadas"}
        </p>
      </>
    );
  } else if (s.phase === "boom") {
    const loser = P(s.loserId ?? "");
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Bomba" />
        <Bomb passes={0} boom />
        <div className="grid justify-items-center gap-2 text-center">
          <Piece kind={loser.piece} accessory={loser.accessory} size={72} mood="sad" />
          <p className="font-display text-[clamp(26px,8vw,34px)] leading-tight font-black">{s.loserId === view.me ? "Explodiu na sua mão!" : `Explodiu com ${loser.name}!`}</p>
          <p className="text-[15px] text-[var(--fg-2)]">
            Todo mundo que escapou ganha +1. Foram {s.passes} {s.passes === 1 ? "passada" : "passadas"}.
          </p>
        </div>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "start"))} />
      </>
    );
  } else {
    body = <EndScreen view={view} room={room} title="Quem escapou da bomba" players={s.players} scores={s.scores} />;
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {body}
    </Shell>
  );
}

/* ---------- Fake ou fato ---------- */

export function FakeFatoRoom({ view, room }: Common) {
  const s = view.match!.state as FakeFatoView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = finder(s.players);
  const card = (
    <div className="grid justify-items-center gap-1.5 rounded-[26px] bg-[var(--card)] px-5 py-6 text-center shadow-[inset_0_0_0_2.5px_var(--line)]">
      <span className="text-[14px] font-bold text-[var(--fg-2)]">{s.item.theme}</span>
      <p className="font-display text-[clamp(21px,6.4vw,28px)] leading-[1.15] font-black text-balance">{s.item.text}</p>
    </div>
  );

  let body: React.ReactNode;
  if (s.phase === "vote") {
    const pick = (fact: boolean) => game({ type: "vote", fact }, true).then((ok) => ok && play("tap"));
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Curiosidade" />
        {card}
        <p className="text-center text-[16px] font-bold">Isso é verdade ou é fake?</p>
        <div className="grid grid-cols-2 gap-2.5">
          <button className={`btn ${s.myVote === true ? "btn-gema" : "btn-ghost"} min-h-[72px] text-[20px]`} aria-pressed={s.myVote === true} onClick={() => pick(true)}>
            ✅ Fato
          </button>
          <button className={`btn ${s.myVote === false ? "btn-gema" : "btn-ghost"} min-h-[72px] text-[20px]`} aria-pressed={s.myVote === false} onClick={() => pick(false)}>
            🧢 Fake
          </button>
        </div>
        <Status players={s.players} done={s.voted} offline={offline} label="Quem já votou" me={view.me} />
        {amHost && (
          <div className="grid gap-2">
            {s.voted.length > 0 && s.voted.length < s.players.length && (
              <button className="btn btn-ghost" onClick={() => game({ type: "reveal" })}>
                Revelar com quem já votou
              </button>
            )}
            {s.voted.length === 0 && (
              <button className={linkBtn} onClick={() => game({ type: "swap" })}>
                Trocar a curiosidade
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    const truth = s.item.truth === true;
    const right = Object.keys(s.votes).filter((id) => s.votes[id] === truth);
    const wrong = Object.keys(s.votes).filter((id) => s.votes[id] !== truth);
    const row = (ids: string[], label: string, ok: boolean) => (
      <div className="grid gap-1.5">
        <span className="text-[14px] font-bold text-[var(--fg-2)]">{label}</span>
        <ul className="flex flex-wrap gap-2">
          {ids.length === 0 && <li className="text-[15px] text-[var(--fg-2)]">Ninguém</li>}
          {ids.map((id) => {
            const p = P(id);
            return (
              <li key={id} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--card)] py-[3px] pr-3 pl-1 font-semibold">
                <Piece kind={p.piece} accessory={p.accessory} size={24} mood={ok ? "happy" : "sad"} />
                {id === view.me ? "Você" : p.name}
                {ok && <span className="num text-[14px]">+{s.gained[id] ?? 0}</span>}
              </li>
            );
          })}
        </ul>
      </div>
    );
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Curiosidade" />
        <p className={`text-center font-display text-[clamp(40px,13vw,60px)] leading-none font-black ${truth ? "text-[var(--color-ok)]" : "text-[var(--color-erro)]"}`}>{truth ? "É FATO!" : "É FAKE!"}</p>
        {card}
        <p className="text-center text-[16px] leading-snug text-balance">{s.item.why}</p>
        <div className="card grid gap-3 rounded-[22px] p-4">
          {row(right, "Acertou", true)}
          {row(wrong, "Caiu", false)}
        </div>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    body = <EndScreen view={view} room={room} title="Quem não cai em fake" players={s.players} scores={s.scores} />;
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {body}
    </Shell>
  );
}

/* ---------- Concordo ou discordo ---------- */

export function ConcordoRoom({ view, room }: Common) {
  const s = view.match!.state as ConcordoView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = finder(s.players);
  const n = s.players.length;
  const [agree, setAgree] = useState<boolean | null>(s.myOpinion);
  const [guess, setGuess] = useState<number | null>(s.myGuess);
  const card = (
    <div className="grid justify-items-center gap-1.5 rounded-[26px] bg-[var(--card)] px-5 py-6 text-center shadow-[inset_0_0_0_2.5px_var(--line)]">
      <span className="text-[14px] font-bold text-[var(--fg-2)]">{themeLabel(s.item.theme)}</span>
      <p className="font-display text-[clamp(22px,7vw,32px)] leading-[1.1] font-black text-balance">{s.item.text}</p>
    </div>
  );
  const send = (a: boolean | null, g: number | null) => {
    if (a === null || g === null) return;
    game({ type: "answer", agree: a, guess: g }, true).then((ok) => ok && play("tap"));
  };

  let body: React.ReactNode;
  if (s.phase === "vote") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Frase" />
        {card}
        <p className="text-center text-[16px] font-bold">E você? Ninguém vê sua resposta.</p>
        <div className="grid grid-cols-2 gap-2.5">
          {[true, false].map((v) => (
            <button key={String(v)} className={`btn ${agree === v ? "btn-gema" : "btn-ghost"} min-h-[64px] text-[19px]`} aria-pressed={agree === v} onClick={() => (setAgree(v), send(v, guess))}>
              {v ? "👍 Concordo" : "👎 Discordo"}
            </button>
          ))}
        </div>
        <p className="text-center text-[16px] font-bold">Quantas pessoas da turma (contando você) vão concordar?</p>
        <NumberPad label="Seu chute de quantos concordam" max={n} value={guess ?? undefined} onPick={(g) => (setGuess(g), send(agree, g))} />
        {agree === null || guess === null ? <p className="muted text-center text-[15px]">Escolha as duas coisas para valer.</p> : null}
        <Status players={s.players} done={s.answered} offline={offline} label="Quem já respondeu" me={view.me} />
        {amHost && (
          <div className="grid gap-2">
            {s.answered.length >= 2 && s.answered.length < n && (
              <button className="btn btn-ghost" onClick={() => game({ type: "reveal" })}>
                Revelar com quem já respondeu
              </button>
            )}
            {s.answered.length === 0 && (
              <button className={linkBtn} onClick={() => game({ type: "swap" })}>
                Trocar a frase
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    const agreed = s.agreed ?? 0;
    const total = s.revealed;
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Frase" />
        <p className="text-center font-display text-[clamp(20px,6vw,26px)] leading-tight font-black text-balance">{s.item.text}</p>
        <div className="grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-[22px] bg-[var(--color-ok)] px-3 py-4 text-[var(--color-tinta)]">
            <b className="num block text-[44px] leading-none">{agreed}</b>
            <span className="font-bold">{agreed === 1 ? "concorda" : "concordam"}</span>
          </div>
          <div className="rounded-[22px] bg-[var(--color-chiclete)] px-3 py-4 text-[var(--color-tinta)]">
            <b className="num block text-[44px] leading-none">{total - agreed}</b>
            <span className="font-bold">{total - agreed === 1 ? "discorda" : "discordam"}</span>
          </div>
        </div>
        <ul className="card grid gap-1.5 rounded-[22px] p-4">
          {Object.entries(s.guesses)
            .sort((a, b) => Math.abs(a[1] - agreed) - Math.abs(b[1] - agreed))
            .map(([id, g]) => {
              const p = P(id);
              const pts = concordoPoints(Math.abs(g - agreed));
              return (
                <li key={id} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Piece kind={p.piece} accessory={p.accessory} size={24} mood={pts === 3 ? "happy" : pts ? "neutral" : "sad"} />
                    {id === view.me ? "Você" : p.name} chutou <span className="num">{g}</span>
                  </span>
                  <span className={`num ${pts ? "" : "text-[var(--fg-2)]"}`}>+{pts}</span>
                </li>
              );
            })}
        </ul>
        <p className="text-center text-[14px] text-[var(--fg-2)]">Ninguém fica sabendo quem concordou. Na mosca vale 3, errar por um vale 1.</p>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    body = <EndScreen view={view} room={room} title="Quem conhece a turma" players={s.players} scores={s.scores} />;
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {body}
    </Shell>
  );
}
