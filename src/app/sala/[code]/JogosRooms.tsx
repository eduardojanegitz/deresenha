"use client";

import { motion, useReducedMotion } from "motion/react";
import { Piece } from "@/brand/Piece";
import { themeLabel } from "@/content/library";
import type { Checked } from "@/engine/conferencia";
import type { PensaView } from "@/engine/pensa";
import type { TabuView } from "@/engine/tabu";
import { verdadePoints, type VerdadeView } from "@/engine/verdade";
import { Progress, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { HostNext, Shell, Status, useCommon, type Common } from "./ExtraRooms";
import { EndScreen, finder, linkBtn } from "./FestaRooms";
import { BestAnswers, CheckFoot, Clap } from "./Conferencia";
import { WriteBox } from "./MoreRooms";
import { DeadlineRing, useDeadline } from "./RoomScreen";

/* Telas de Pensou igual, Palavra proibida e Verdade ou desafio (motores em src/engine). */

const card = "grid justify-items-center gap-1.5 rounded-[26px] bg-[var(--card)] px-5 py-6 text-center shadow-[inset_0_0_0_2.5px_var(--line)]";

/* ---------- Pensou igual ---------- */

export function PensaRoom({ view, room }: Common) {
  const s = view.match!.state as PensaView & Checked;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = finder(s.players);
  const prompt = (
    <div className={card}>
      <span className="text-[14px] font-bold text-[var(--fg-2)]">{themeLabel(s.item.theme)}</span>
      <p className="font-display text-[clamp(24px,7.5vw,34px)] leading-[1.08] font-black text-balance">{s.item.text}</p>
    </div>
  );

  let body: React.ReactNode;
  if (s.phase === "write") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Pedido" />
        {prompt}
        <p className="text-center text-[16px] font-bold">Escreva o que a maioria da turma vai escrever.</p>
        <WriteBox mine={s.mine} label="Sua resposta (uma só)" placeholder="A primeira que vier" max={40} pending={room.pending} onSend={(text) => game({ type: "write", text })} />
        <Status players={s.players} done={s.written} offline={offline} label="Quem já escreveu" me={view.me} />
        {amHost && (
          <div className="grid gap-2">
            {s.written.length >= 2 && s.written.length < s.players.length && (
              <button className="btn btn-ghost" onClick={() => game({ type: "reveal" })}>
                Revelar com quem já escreveu
              </button>
            )}
            {s.written.length === 0 && (
              <button className={linkBtn} onClick={() => game({ type: "swap" })}>
                Trocar o pedido
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    const together = s.groups.filter((g) => g.ids.length > 1);
    const alone = s.groups.filter((g) => g.ids.length === 1);
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Pedido" />
        <p className="text-center font-display text-[clamp(20px,6vw,26px)] leading-tight font-black text-balance">{s.item.text}</p>
        {together.length === 0 && <p className="text-center text-[17px] font-bold">Ninguém pensou igual a ninguém!</p>}
        <ul className="grid gap-2.5">
          {together.map((g, i) => (
            <motion.li key={g.key} initial={reduce ? false : { y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.1 }} className="card grid gap-2 rounded-[22px] p-4">
              <div className="flex items-baseline justify-between gap-2">
                <b className="font-display text-[22px] leading-tight font-black">{g.label}</b>
                <span className="num text-[15px] text-[var(--fg-2)]">+{g.ids.length - 1} cada</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {g.ids.map((id) => {
                  const p = P(id);
                  return (
                    <span key={id} className="inline-flex items-center gap-1.5 text-[15px] font-semibold">
                      <Piece kind={p.piece} accessory={p.accessory} size={24} mood="happy" />
                      {id === view.me ? "Você" : p.name}
                    </span>
                  );
                })}
                <span className="ml-auto">
                  <Clap view={view} room={room} id={g.key} text={g.label} mine={g.ids.includes(view.me)} />
                </span>
              </div>
            </motion.li>
          ))}
        </ul>
        {alone.length > 0 && (
          <div className="grid gap-1.5">
            <span className="text-[14px] font-bold text-[var(--fg-2)]">Pensaram sozinhos</span>
            <ul className="grid gap-2">
              {alone.map((g) => {
                const p = P(g.ids[0]!);
                return (
                  <li key={g.key} className="grid min-h-[56px] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-[20px] bg-[var(--card)] px-3 py-1.5">
                    <Piece kind={p.piece} accessory={p.accessory} size={30} mood="sad" />
                    <span className="min-w-0 leading-tight">
                      <b className="block text-[17px] [overflow-wrap:anywhere]">{g.label}</b>
                      <span className="text-[14px] text-[var(--fg-2)]">{p.id === view.me ? "Você" : p.name}</span>
                    </span>
                    <Clap view={view} room={room} id={g.key} text={g.label} mine={p.id === view.me} />
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <CheckFoot view={view} room={room} />
      </>
    );
  } else {
    body = <EndScreen view={view} room={room} title="Quem pensa igual à turma" players={s.players} scores={s.scores} extra={<BestAnswers top={s.top} players={s.players} me={view.me} />} />;
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.round}-${s.phase}`}>
      {body}
    </Shell>
  );
}

/* ---------- Palavra proibida ---------- */

export function TabuRoom({ view, room }: Common) {
  const s = view.match!.state as TabuView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const left = useDeadline(view, room);
  useTone(s.phase === "summary" ? "noite" : null);
  const P = finder(s.players);
  const desc = P(s.describerId);
  const mine = s.describerId === view.me;
  const hits = s.log.filter((l) => l.result === "hit").length;
  const progress = <Progress round={s.turn} total={s.totalTurns} label="Vez" />;
  const who = (
    <div className="flex items-center justify-center gap-2.5">
      <Piece kind={desc.piece} accessory={desc.accessory} size={48} mood={mine ? "wow" : "sus"} alive />
      <span className="font-display text-[19px] font-black">{mine ? "Sua vez de descrever!" : `Vez de ${desc.name} descrever`}</span>
    </div>
  );
  const logList = (full: boolean) => (
    <ul className="grid gap-1.5">
      {[...s.log].reverse().map((l, i) => (
        <li key={`${l.cardId}-${i}`} className="rounded-[16px] bg-[var(--card)] px-3.5 py-2 text-[15px]">
          <span className="font-bold">{l.result === "hit" ? "✅" : l.result === "skip" ? "⏭️" : "🚨"} {l.word}</span>
          <span className="text-[var(--fg-2)]">
            {l.result === "hit" ? ` · ${l.guesserId === view.me ? "você acertou" : `${P(l.guesserId ?? "").name} acertou`}` : l.result === "skip" ? " · pulou" : ` · ${l.buzzerId === view.me ? "você apitou" : `${P(l.buzzerId ?? "").name} apitou`}`}
          </span>
          {full && <span className="block text-[13.5px] text-[var(--fg-2)]">Proibidas: {l.banned.join(", ")}</span>}
        </li>
      ))}
    </ul>
  );

  let body: React.ReactNode;
  if (s.phase === "ready") {
    body = (
      <>
        {progress}
        {who}
        <p className="text-center text-[16px] leading-snug text-balance">
          {mine
            ? `Você vai ver uma palavra e quatro proibidas. Descreva em voz alta sem falar nenhuma delas. Quando alguém acertar, toque no nome. Você tem ${s.config.seconds} segundos.`
            : `${desc.name} vai descrever palavras sem falar as proibidas. Grite o palpite! Ouviu uma proibida? Aperte para apitar.`}
        </p>
        {mine ? (
          <button className="btn btn-gema min-h-[72px] text-[22px]" onClick={() => game({ type: "start" }).then((ok) => ok && play("start"))}>
            Começar
          </button>
        ) : (
          <p className="muted text-center text-[15px]">Esperando {desc.name} começar.</p>
        )}
        {amHost && !mine && (
          <div className="grid gap-2">
            <button className={linkBtn} onClick={() => game({ type: "start" })}>
              Começar a vez de {desc.name}
            </button>
            {offline.has(s.describerId) && (
              <button className={linkBtn} onClick={() => game({ type: "pass-turn" })}>
                {desc.name} está sem sinal: passar a vez
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "play") {
    body = (
      <>
        {progress}
        {left !== null && <DeadlineRing left={left} total={s.config.seconds} />}
        {mine && s.card ? (
          <>
            <motion.div key={s.card.id} initial={{ rotateY: 80, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 20 }} className={card}>
              <p className="font-display text-[clamp(32px,10vw,46px)] leading-none font-black text-balance">{s.card.word}</p>
              <span className="mt-2 text-[14px] font-bold text-[var(--color-erro)]">Não pode falar</span>
              <ul className="grid gap-0.5 text-[19px] font-bold">
                {s.card.banned.map((b) => (
                  <li key={b} className="text-[var(--color-erro)]">
                    {b}
                  </li>
                ))}
              </ul>
            </motion.div>
            <div className="grid gap-2">
              <span className="text-center text-[15px] font-bold">Quem acertou? Toque no nome</span>
              <div className="grid grid-cols-2 gap-2">
                {s.players
                  .filter((p) => p.id !== view.me)
                  .map((p) => (
                    <button key={p.id} className="btn btn-ghost min-h-[56px] justify-start gap-2 px-3 text-[17px]" onClick={() => game({ type: "hit", guesserId: p.id }, true).then((ok) => ok && play("hit"))}>
                      <Piece kind={p.piece} accessory={p.accessory} size={28} mood="happy" />
                      {p.name}
                    </button>
                  ))}
              </div>
              <button className="btn btn-ghost" onClick={() => game({ type: "skip" }, true).then((ok) => ok && play("tap"))}>
                Pular esta
              </button>
            </div>
          </>
        ) : (
          <>
            {who}
            <p className="text-center text-[17px] font-bold">Grite o palpite!</p>
            <button className="btn min-h-[64px] bg-[var(--color-erro)] text-[20px] text-white" onClick={() => game({ type: "buzz" }, true).then((ok) => ok && play("miss"))}>
              🚨 Falou proibida!
            </button>
          </>
        )}
        <p className="text-center text-[15px] font-semibold">
          {hits} {hits === 1 ? "acerto" : "acertos"} nesta vez
        </p>
        {logList(false)}
      </>
    );
  } else if (s.phase === "summary") {
    body = (
      <>
        {progress}
        <p className="text-center font-display text-[clamp(26px,8vw,34px)] leading-tight font-black">
          {mine ? "Você fez" : `${desc.name} fez`} {hits} {hits === 1 ? "ponto" : "pontos"}
        </p>
        {s.log.length === 0 ? <p className="text-center text-[var(--fg-2)]">Nenhuma carta nesta vez.</p> : logList(true)}
        <HostNext view={view} room={room} last={s.turn >= s.totalTurns} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.turn >= s.totalTurns ? "win" : "tap"))} />
      </>
    );
  } else {
    body = <EndScreen view={view} room={room} title="Quem mais acertou" players={s.players} scores={s.scores} />;
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.turn}-${s.phase}`}>
      {body}
    </Shell>
  );
}

/* ---------- Verdade ou desafio ---------- */

export function VerdadeRoom({ view, room }: Common) {
  const s = view.match!.state as VerdadeView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  useTone(s.phase === "result" ? "noite" : null);
  const P = finder(s.players);
  const pl = P(s.playerId);
  const mine = s.playerId === view.me;
  const progress = <Progress round={s.turn} total={s.totalTurns} label="Vez" />;
  const who = (
    <div className="flex items-center justify-center gap-2.5">
      <Piece kind={pl.piece} accessory={pl.accessory} size={48} mood={mine ? "wow" : "sus"} alive />
      <span className="font-display text-[19px] font-black">{mine ? "Sua vez!" : `Vez de ${pl.name}`}</span>
    </div>
  );
  const cardBox = s.card && (
    <div className={card}>
      <span className={`rounded-full px-3 py-0.5 text-[14px] font-black ${s.kind === "desafio" ? "bg-[var(--color-chiclete)]" : "bg-[var(--color-ceu)]"} text-[var(--color-tinta)]`}>{s.kind === "desafio" ? "Desafio" : "Verdade"}</span>
      <p className="font-display text-[clamp(22px,6.8vw,30px)] leading-[1.12] font-black text-balance">{s.card.text}</p>
    </div>
  );

  let body: React.ReactNode;
  if (s.phase === "choose") {
    const choose = (kind: "verdade" | "desafio") => game({ type: "choose", kind }).then((ok) => ok && play("reveal"));
    body = (
      <>
        {progress}
        {who}
        {mine ? (
          <>
            <p className="text-center text-[16px] font-bold">Verdade ou desafio?</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button className="btn btn-ghost min-h-[96px] flex-col gap-0.5 text-[22px]" onClick={() => choose("verdade")}>
                🗣️ Verdade
                <span className="text-[13.5px] font-semibold text-[var(--fg-2)]">vale 1 ponto</span>
              </button>
              <button className="btn btn-gema min-h-[96px] flex-col gap-0.5 text-[22px]" onClick={() => choose("desafio")}>
                🔥 Desafio
                <span className="text-[13.5px] font-semibold">vale 2 pontos</span>
              </button>
            </div>
          </>
        ) : (
          <p className="muted text-center text-[15px]">{pl.name} está escolhendo: verdade ou desafio?</p>
        )}
        {amHost && !mine && offline.has(s.playerId) && (
          <button className={linkBtn} onClick={() => game({ type: "pass-turn" })}>
            {pl.name} está sem sinal: passar a vez
          </button>
        )}
      </>
    );
  } else if (s.phase === "do") {
    const vote = (ok: boolean) => game({ type: "vote", ok }, true).then((r) => r && play("tap"));
    body = (
      <>
        {progress}
        {who}
        {cardBox}
        {mine ? (
          <>
            <p className="text-center text-[16px] leading-snug font-bold">{s.kind === "desafio" ? "Cumpra o desafio! A turma vota se valeu." : "Responda em voz alta, com sinceridade. A turma vota se valeu."}</p>
            {!s.swapped && s.voted.length === 0 && (
              <button className={linkBtn} onClick={() => game({ type: "swap" }).then((ok) => ok && play("tap"))}>
                Trocar a carta (só uma vez)
              </button>
            )}
          </>
        ) : (
          <>
            <p className="text-center text-[16px] font-bold">{pl.name} cumpriu?</p>
            <div className="grid grid-cols-2 gap-2.5">
              <button className={`btn ${s.myVote === true ? "btn-gema" : "btn-ghost"} min-h-[64px] text-[19px]`} aria-pressed={s.myVote === true} onClick={() => vote(true)}>
                👏 Valeu!
              </button>
              <button className={`btn ${s.myVote === false ? "btn-gema" : "btn-ghost"} min-h-[64px] text-[19px]`} aria-pressed={s.myVote === false} onClick={() => vote(false)}>
                🐔 Amarelou
              </button>
            </div>
          </>
        )}
        <Status players={s.players.filter((p) => p.id !== s.playerId)} done={s.voted} offline={offline} label="Quem já votou" me={view.me} />
        {amHost && s.voted.length > 0 && (
          <button className="btn btn-ghost" onClick={() => game({ type: "close" })}>
            Fechar a votação
          </button>
        )}
      </>
    );
  } else if (s.phase === "result") {
    body = (
      <>
        {progress}
        {cardBox}
        <div className="grid justify-items-center gap-2 text-center">
          <Piece kind={pl.piece} accessory={pl.accessory} size={72} mood={s.passed ? "happy" : "sad"} />
          <p className="font-display text-[clamp(28px,9vw,38px)] leading-tight font-black">{s.passed ? `Valeu! +${verdadePoints(s.kind ?? "verdade")}` : "Amarelou!"}</p>
          <p className="text-[15px] text-[var(--fg-2)]">
            {s.yes} {s.yes === 1 ? "voto" : "votos"} de valeu, {s.no} de amarelou
          </p>
        </div>
        <HostNext view={view} room={room} last={s.turn >= s.totalTurns} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.turn >= s.totalTurns ? "win" : "tap"))} />
      </>
    );
  } else {
    body = <EndScreen view={view} room={room} title="Quem não amarelou" players={s.players} scores={s.scores} />;
  }
  return (
    <Shell view={view} room={room} phaseKey={`${s.turn}-${s.phase}`}>
      {body}
    </Shell>
  );
}
