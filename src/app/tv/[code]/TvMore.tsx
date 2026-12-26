"use client";

import { joinNames } from "@/engine/core";
import { motion, useReducedMotion } from "motion/react";
import { Fragment, useEffect, useRef, type ReactNode } from "react";
import type { BombaView } from "@/engine/bomba";
import type { CompleteView } from "@/engine/complete";
import type { Checked } from "@/engine/conferencia";
import type { ConcordoView } from "@/engine/concordo";
import type { Player } from "@/engine/core";
import type { DesenhaView } from "@/engine/desenha";
import type { DicionarioView } from "@/engine/dicionario";
import { digitaWords, type DigitaView } from "@/engine/digita";
import type { EmojiView } from "@/engine/emoji";
import type { EuNuncaView } from "@/engine/eununca";
import type { FakeFatoView } from "@/engine/fakefato";
import { formatNumber, type LimiteView } from "@/engine/limite";
import type { PensaView } from "@/engine/pensa";
import type { PrefereView } from "@/engine/prefere";
import type { QuemDisseView } from "@/engine/quemdisse";
import type { SexoView } from "@/engine/sexo";
import { answered, startsWith, stopCancelled, type StopView } from "@/engine/stop";
import type { TelefoneView } from "@/engine/telefone";
import type { TermometroView } from "@/engine/termometro";
import { verdadePoints, type VerdadeView } from "@/engine/verdade";
import type { TvGame, TvView } from "@/rooms/room";
import { DrawingView } from "@/ui/draw";
import { useSound } from "@/ui/sound";
import { ProvavelTv, QuizTv, ScoreStrip, Waiting } from "./TvGames";
import { TvClock, TvPiece, useBefore } from "./tvUi";
import { TiminhoTv } from "./TiminhoTv";

/** Telas do telão dos outros jogos. Só mostram o que qualquer pessoa da sala já pode ver. */
interface Props<S> {
  s: S;
  view: TvView;
  serverNow: () => number;
}

const finder = (players: Player[]) => (id: string | null) => players.find((p) => p.id === id) ?? ({ id: id ?? "", name: "?", piece: "bolota" } as Player);
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/* ---------- peças comuns ---------- */

/** Rodada em cima, o que importa no meio, turma embaixo. */
function Frame({ top, clock, children, foot }: { top: string; clock?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="grid h-full grid-rows-[auto_1fr_auto] gap-[1.3em] text-center">
      <div className="relative">
        <p className="text-[1.3em] font-bold text-[var(--fg-2)]">{top}</p>
        {clock && <div className="tv-clock absolute top-0 right-0">{clock}</div>}
      </div>
      <div className="grid min-w-0 content-center justify-items-center gap-[1.4em]">{children}</div>
      <div>{foot}</div>
    </div>
  );
}

/** Frase principal: quanto mais comprida, menor a letra, para caber em qualquer TV. */
function Big({ text, small = false }: { text: string; small?: boolean }) {
  const reduce = useReducedMotion();
  const n = text.length;
  const size = (n < 40 ? 5 : n < 90 ? 4 : n < 160 ? 3 : 2.3) * (small ? 0.56 : 1);
  return (
    <motion.h1 key={text} initial={reduce || small ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="text-balance [overflow-wrap:anywhere]" style={{ fontSize: `${size}em`, maxWidth: `${66 / size}em` }}>
      {text}
    </motion.h1>
  );
}

const Hint = ({ children }: { children: ReactNode }) => <p className="mx-auto max-w-[40em] text-[1.6em] text-[var(--fg-2)] text-balance">{children}</p>;

/** Carimbo da resposta, que cai girando. */
function Stamp({ text, bg }: { text: string; bg: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.b initial={reduce ? false : { scale: 2.2, rotate: -14, opacity: 0 }} animate={{ scale: 1, rotate: text.length > 14 ? -1 : -3, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="font-display rounded-[.3em] px-[.5em] py-[.15em] leading-none font-black text-[var(--color-tinta)]" style={{ background: bg, fontSize: text.length > 14 ? "3.6em" : "5em" }}>
      {text}
    </motion.b>
  );
}

interface Side {
  title: string;
  bg: string;
  people: Player[];
  note?: (id: string) => string;
}

/** A turma dividida em dois lados. */
function Sides({ sides, mood }: { sides: [Side, Side]; mood?: (i: number) => "happy" | "sad" | "wow" | "neutral" }) {
  const reduce = useReducedMotion();
  return (
    <div className="grid w-full max-w-[72em] grid-cols-2 gap-[1.6em]">
      {sides.map((side, i) => (
        <section key={i} className="grid min-w-0 content-start overflow-hidden rounded-[1.6em] bg-[var(--card)]">
          <h2 className="tv-side px-[.8em] py-[.45em] text-balance text-[var(--color-tinta)] [overflow-wrap:anywhere]" style={{ background: side.bg, fontSize: side.title.length > 60 ? "1.6em" : "2.1em" }}>
            {side.title} ({side.people.length})
          </h2>
          <ul className="flex flex-wrap justify-center gap-x-[1em] gap-y-[.9em] px-[1em] pt-[1.3em] pb-[1.1em]">
            {side.people.map((p, k) => (
              <motion.li key={p.id} initial={reduce ? false : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.3 + k * 0.08, type: "spring", stiffness: 320, damping: 18 }} className="grid w-[7em] justify-items-center">
                <TvPiece kind={p.piece} accessory={p.accessory} size={side.people.length > 8 ? 3 : 4.2} mood={mood?.(i) ?? "neutral"} />
                <b className="max-w-full truncate text-[1.2em]">{p.name}</b>
                {side.note && <span className="font-bold">{side.note(p.id)}</span>}
              </motion.li>
            ))}
            {side.people.length === 0 && <li className="text-[1.3em]">Ninguém</li>}
          </ul>
        </section>
      ))}
    </div>
  );
}

interface TextCard {
  id: string;
  text: string;
  /** Quem escreveu e o que mais aparece embaixo; só depois da revelação. */
  by?: ReactNode;
  win?: boolean;
  /** Anulada: riscada. */
  out?: boolean;
}

/** Os textos da turma, em colunas que mudam conforme a quantidade. */
function Cards({ items }: { items: TextCard[] }) {
  const reduce = useReducedMotion();
  const cols = items.length > 8 ? 3 : items.length > 3 ? 2 : 1;
  const longest = Math.max(0, ...items.map((i) => i.text.length));
  const size = items.length > 8 || longest > 90 ? 1.35 : items.length > 4 ? 1.7 : 2.1;
  return (
    <ul className="tv-cols grid w-full max-w-[72em] gap-[.8em]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, ${cols === 1 ? "46em" : "1fr"}))`, justifyContent: "center" }}>
      {items.map((it, i) => (
        <motion.li key={it.id} layout={!reduce} initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className={`grid content-center gap-[.4em] rounded-[1.3em] px-[1.3em] py-[.8em] text-left ${it.win ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "bg-[var(--card)]"}`}>
          <b className={`leading-tight [overflow-wrap:anywhere] ${it.out ? "line-through opacity-60" : ""}`} style={{ fontSize: `${size}em` }}>
            {it.text}
          </b>
          {it.by && <span className="flex flex-wrap items-center gap-x-[1em] gap-y-[.2em] text-[1.1em] font-semibold">{it.by}</span>}
        </motion.li>
      ))}
    </ul>
  );
}

function Name({ p, mood = "neutral", extra }: { p: Player; mood?: "happy" | "neutral" | "sad" | "wow"; extra?: string }) {
  return (
    <span className="inline-flex items-center gap-[.4em]">
      <TvPiece kind={p.piece} accessory={p.accessory} size={2} mood={mood} />
      {p.name}
      {extra && <span className="num">{extra}</span>}
    </span>
  );
}

const names = (ids: string[], P: (id: string) => Player) => ids.map((id) => P(id).name).join(", ");

/* ---------- a turma responde ---------- */

function EuNuncaTv({ s, view }: Props<EuNuncaView>) {
  const top = `Frase ${s.round} de ${s.config.rounds}`;
  if (s.phase === "answer")
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.answered} view={view} />}>
        <Big text={s.prompt.text} />
      </Frame>
    );
  return (
    <Frame top={top} foot={<Hint>Quem já fez conta a história. A turma tem direito a perguntas.</Hint>}>
      <Big text={s.prompt.text} small />
      <Sides
        mood={(i) => (i === 0 ? "wow" : "happy")}
        sides={[
          { title: "Já fizeram", bg: "var(--color-chiclete)", people: s.players.filter((p) => s.answers[p.id] === true) },
          { title: "Nunca fizeram", bg: "var(--color-ceu)", people: s.players.filter((p) => s.answers[p.id] === false) },
        ]}
      />
    </Frame>
  );
}

const VERDICT = { sexo: ["É sexo 🔥", "var(--color-chiclete)"], nao: ["Não é 🧊", "var(--color-ceu)"], empate: ["Polêmica 🤔", "var(--color-gema)"] } as const;

function SexoTv({ s, view }: Props<SexoView>) {
  const top = `Julgamento ${s.round} de ${s.config.rounds}`;
  if (s.phase === "vote" || !s.verdict)
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.voted} view={view} />}>
        <Big text={s.item.text} />
        <p className="font-display text-[2.6em] font-extrabold text-[var(--color-chiclete)]">É sexo ou não é?</p>
      </Frame>
    );
  const [text, bg] = VERDICT[s.verdict];
  return (
    <Frame top={top} foot={<ScoreStrip players={s.players} scores={s.scores} />}>
      <Big text={s.item.text} small />
      <Stamp text={text} bg={bg} />
      <Sides
        sides={[
          { title: "Acharam que é", bg: "var(--color-chiclete)", people: s.players.filter((p) => s.votes[p.id] === true) },
          { title: "Acharam que não", bg: "var(--color-ceu)", people: s.players.filter((p) => s.votes[p.id] === false) },
        ]}
      />
    </Frame>
  );
}

function FakeFatoTv({ s, view }: Props<FakeFatoView>) {
  const top = `Curiosidade ${s.round} de ${s.config.rounds}: ${s.item.theme}`;
  if (s.phase === "vote")
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.voted} view={view} />}>
        <Big text={s.item.text} />
        <p className="font-display text-[2.6em] font-extrabold text-[var(--color-gema)]">Fato ou fake?</p>
      </Frame>
    );
  const truth = s.item.truth === true;
  return (
    <Frame top={top} foot={<ScoreStrip players={s.players} scores={s.scores} />}>
      <Big text={s.item.text} small />
      <Stamp text={truth ? "É fato!" : "É fake!"} bg={truth ? "var(--color-menta)" : "var(--color-chiclete)"} />
      <Hint>{s.item.why}</Hint>
      <Sides
        mood={(i) => (i === 0 ? "happy" : "sad")}
        sides={[
          { title: "Acertaram", bg: "var(--color-menta)", people: s.players.filter((p) => s.votes[p.id] === truth) },
          { title: "Caíram", bg: "var(--color-chiclete)", people: s.players.filter((p) => s.votes[p.id] === !truth) },
        ]}
      />
    </Frame>
  );
}

function ConcordoTv({ s, view }: Props<ConcordoView>) {
  const top = `Frase ${s.round} de ${s.config.rounds}`;
  if (s.phase === "vote")
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.answered} view={view} />}>
        <Big text={s.item.text} />
        <Hint>Diga se concorda e chute quantos vão concordar. Ninguém vê quem votou o quê.</Hint>
      </Frame>
    );
  const agreed = s.agreed ?? 0;
  const P = finder(s.players);
  const guesses = Object.entries(s.guesses).sort((a, b) => Math.abs(a[1] - agreed) - Math.abs(b[1] - agreed));
  return (
    <Frame top={top} foot={<ScoreStrip players={s.players} scores={s.scores} />}>
      <Big text={s.item.text} small />
      <div className="grid w-full max-w-[44em] grid-cols-2 gap-[1.6em] text-[var(--color-tinta)]">
        {(
          [
            [agreed, "concorda", "concordam", "var(--color-menta)"],
            [s.revealed - agreed, "discorda", "discordam", "var(--color-chiclete)"],
          ] as const
        ).map(([n, one, more, bg]) => (
          <div key={one} className="rounded-[1.6em] p-[1em]" style={{ background: bg }}>
            <b className="num block text-[7em] leading-none">{n}</b>
            <b className="text-[1.8em]">{n === 1 ? one : more}</b>
          </div>
        ))}
      </div>
      <ul className="flex max-w-[66em] flex-wrap justify-center gap-[.7em] text-[1.2em] font-semibold" aria-label="Chutes">
        {guesses.map(([id, g]) => (
          <li key={id} className="rounded-[1em] bg-[var(--card)] px-[.9em] py-[.4em]">
            <Name p={P(id)} mood={g === agreed ? "happy" : "neutral"} extra={`chutou ${g}${s.gained[id] ? ` (+${s.gained[id]})` : ""}`} />
          </li>
        ))}
      </ul>
    </Frame>
  );
}

function PrefereTv({ s, view }: Props<PrefereView>) {
  const top = `Dilema ${s.round} de ${s.config.rounds}`;
  const { a, b } = s.dilemma;
  if (s.phase === "question" || s.phase === "vote") {
    const size = Math.max(a.length, b.length) > 90 ? 2.2 : Math.max(a.length, b.length) > 50 ? 2.8 : 3.6;
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.voted} view={view} />}>
        <h1 className="!text-[3em]">Você prefere…</h1>
        <div className="tv-cols tv-duel grid w-full max-w-[74em] grid-cols-[1fr_auto_1fr] items-stretch gap-[1.4em]">
          {[a, b].map((text, i) => (
            <Fragment key={i}>
              {i === 1 && <b className="font-display self-center text-[2.4em]">ou</b>}
              <div className="grid min-h-[13em] place-items-center rounded-[1.8em] p-[1.6em] text-[var(--color-tinta)]" style={{ background: i ? "var(--color-ceu)" : "var(--color-chiclete)" }}>
                <b className="font-display leading-tight font-black text-balance [overflow-wrap:anywhere]" style={{ fontSize: `${size}em` }}>
                  {text}
                </b>
              </div>
            </Fragment>
          ))}
        </div>
      </Frame>
    );
  }
  const side = (c: "a" | "b") => s.players.filter((p) => s.votes?.[p.id] === c);
  const [na, nb] = [side("a").length, side("b").length];
  return (
    <Frame top={top}>
      <h1 className="!text-[3.4em]">{na === nb ? "Turma dividida ao meio!" : Math.min(na, nb) === 0 ? "Todo mundo igual!" : `${Math.max(na, nb)} contra ${Math.min(na, nb)}`}</h1>
      <Sides
        mood={(i) => ((i === 0 ? na >= nb : nb >= na) ? "happy" : "neutral")}
        sides={[
          { title: a, bg: "var(--color-chiclete)", people: side("a") },
          { title: b, bg: "var(--color-ceu)", people: side("b") },
        ]}
      />
    </Frame>
  );
}

function LimiteTv({ s, view }: Props<LimiteView>) {
  const top = `Pergunta ${s.round} de ${s.config.rounds}`;
  if (s.phase === "guess")
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.guessed} view={view} />}>
        <Big text={s.item.question} />
        {s.item.unit && <Hint>Resposta em {s.item.unit}</Hint>}
      </Frame>
    );
  const answer = s.item.answer ?? 0;
  const P = finder(s.players);
  const rows = Object.entries(s.guesses ?? {}).sort((x, y) => Math.abs(x[1] - answer) - Math.abs(y[1] - answer));
  return (
    <Frame top={top} foot={<ScoreStrip players={s.players} scores={s.scores} />}>
      <Big text={s.item.question} small />
      <Stamp text={`${formatNumber(answer)}${s.item.unit ? ` ${s.item.unit}` : ""}`} bg="var(--color-gema)" />
      {s.item.fact && <Hint>{s.item.fact}</Hint>}
      <ul className="flex max-w-[70em] flex-wrap justify-center gap-[.7em] text-[1.3em] font-semibold" aria-label="Chutes, do mais perto ao mais longe">
        {rows.map(([id, v]) => {
          const win = s.winners.includes(id);
          return (
            <li key={id} className={`rounded-[1em] px-[1em] py-[.5em] ${win ? "bg-[var(--color-menta)] text-[var(--color-tinta)]" : "bg-[var(--card)]"}`}>
              <Name p={P(id)} mood={win ? "happy" : "neutral"} extra={`${formatNumber(v)}${s.gained[id] ? ` (+${s.gained[id]})` : ""}`} />
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

/** Régua de 0 a 10: os chutes ficam em cima da nota de cada um e a nota de verdade cai no meio. */
function TermometroTv({ s, view }: Props<TermometroView>) {
  const reduce = useReducedMotion();
  const P = finder(s.players);
  const target = P(s.targetId);
  const top = `Rodada ${s.round} de ${s.config.rounds}`;
  const open = s.phase === "guess";
  const who = (
    <div className="flex items-center gap-[1em]">
      <TvPiece kind={target.piece} accessory={target.accessory} size={open ? 8 : 5} mood="sus" />
      <h2 className="!text-[2.6em] text-left">{open ? `Que nota ${target.name} dá para:` : `A nota de ${target.name} para:`}</h2>
    </div>
  );
  if (open)
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.set} view={view} />}>
        {who}
        <Big text={s.item.text} />
      </Frame>
    );
  const real = s.values[s.targetId];
  return (
    <Frame top={top} foot={<ScoreStrip players={s.players} scores={s.scores} />}>
      {who}
      <Big text={s.item.text} small />
      <ol className="tv-ruler grid w-full max-w-[74em] grid-cols-11 items-end gap-[.5em]" aria-label="Notas de 0 a 10">
        {Array.from({ length: 11 }, (_, n) => (
          <li key={n} className="grid min-w-0 justify-items-center gap-[.5em]">
            {s.players
              .filter((p) => p.id !== s.targetId && s.values[p.id] === n)
              .map((p) => (
                <span key={p.id} className="grid w-full justify-items-center">
                  <TvPiece kind={p.piece} accessory={p.accessory} size={2.8} mood={n === real ? "happy" : "neutral"} />
                  <b className="max-w-full truncate">{p.name}</b>
                </span>
              ))}
            <motion.span initial={reduce || n !== real ? false : { scale: 0.4 }} animate={{ scale: 1 }} transition={{ delay: 0.7, type: "spring", stiffness: 260, damping: 12 }} className={`num grid w-full place-items-center rounded-[.35em] py-[.35em] text-[2.4em] ${n === real ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "bg-[var(--card)]"}`}>
              {n}
            </motion.span>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

/* ---------- a turma escreve ---------- */

/** Aplausos e relógio da revelação (src/engine/conferencia.ts). */
const clapsOf = (s: Checked, id: string) => {
  const n = s.check?.claps[id]?.length ?? 0;
  return n > 0 && <span className="whitespace-nowrap">👏 {n}</span>;
};
const checkClock = (s: Checked & { round: number }, serverNow: () => number) => typeof s.check?.until === "number" && <TvClock key={`${s.round}-${s.check.until}`} end={s.check.until} total={60} serverNow={serverNow} />;

function CompleteTv({ s, view, serverNow }: Props<CompleteView & Checked>) {
  const top = `Frase ${s.round} de ${s.config.rounds}`;
  const P = finder(s.players);
  const blank = s.prompt.text.replace(/___/g, "______");
  if (s.phase === "write")
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.answered} view={view} />}>
        <Big text={blank} />
        <Hint>Complete no celular. Quanto mais absurda, melhor.</Hint>
      </Frame>
    );
  const open = s.phase !== "vote";
  const votes = (id: string) => Object.values(s.votes).filter((v) => v === id).length;
  const top1 = Math.max(0, ...s.ballot.map((b) => votes(b.id)));
  const list = open ? [...s.ballot].sort((a, b) => votes(b.id) - votes(a.id)) : s.ballot;
  return (
    <Frame top={top} clock={checkClock(s, serverNow)} foot={open ? <ScoreStrip players={s.players} scores={s.scores} /> : <Waiting players={s.players} done={s.voted} view={view} />}>
      <Big text={blank} small />
      <Cards items={list.map((b) => ({ id: b.id, text: b.text, win: open && top1 > 0 && votes(b.id) === top1, by: b.author && <><Name p={P(b.author)} mood={votes(b.id) === top1 && top1 > 0 ? "happy" : "neutral"} extra={many(votes(b.id), "voto", "votos")} />{clapsOf(s, b.id)}</> }))} />
    </Frame>
  );
}

function QuemDisseTv({ s, view, serverNow }: Props<QuemDisseView & Checked>) {
  const top = `Pergunta ${s.round} de ${s.config.rounds}`;
  const P = finder(s.players);
  if (s.phase === "write")
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.answered} view={view} />}>
        <Big text={s.prompt.text} />
        <Hint>Responda no celular, sem contar a ninguém.</Hint>
      </Frame>
    );
  const open = s.phase !== "guess";
  const hits = (b: { id: string; author: string | null }) => Object.entries(s.guesses).filter(([who, g]) => who !== b.author && g[b.id] === b.author).map(([who]) => who);
  return (
    <Frame top={top} clock={checkClock(s, serverNow)} foot={open ? <ScoreStrip players={s.players} scores={s.scores} /> : <Waiting players={s.players} done={s.done} view={view} />}>
      <Big text={s.prompt.text} small />
      <Cards
        items={s.ballot.map((b) => {
          const right = open ? hits(b) : [];
          return {
            id: b.id,
            text: b.text,
            by: b.author && (
              <>
                <Name p={P(b.author)} mood={right.length ? "neutral" : "happy"} />
                <span className="text-[var(--fg-2)]">{right.length ? `Descobriram: ${names(right, P)}` : "Ninguém descobriu"}</span>
                {clapsOf(s, b.id)}
              </>
            ),
          };
        })}
      />
    </Frame>
  );
}

function DicionarioTv({ s, view, serverNow }: Props<DicionarioView & Checked>) {
  const top = `Palavra ${s.round} de ${s.config.rounds}`;
  const P = finder(s.players);
  if (s.phase === "write")
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.answered} view={view} />}>
        <Big text={s.word.word} />
        <Hint>Essa palavra existe. Invente um significado que engane a turma.</Hint>
      </Frame>
    );
  const open = s.phase !== "vote";
  const voters = (id: string) => Object.keys(s.votes).filter((v) => s.votes[v] === id);
  return (
    <Frame top={top} clock={checkClock(s, serverNow)} foot={open ? <ScoreStrip players={s.players} scores={s.scores} /> : <Waiting players={s.players} done={s.voted} view={view} />}>
      <Big text={open ? s.word.word : `O que é ${s.word.word}?`} small />
      <Cards
        items={s.options.map((o) => {
          const who = voters(o.id);
          return {
            id: o.id,
            text: o.text,
            win: open && o.real === true,
            by: open && (
              <>
                {o.author ? <Name p={P(o.author)} mood={who.length ? "happy" : "neutral"} /> : <span>Significado de verdade</span>}
                {who.length > 0 && <span className={o.real ? "" : "text-[var(--fg-2)]"}>{o.real ? `Acertaram: ${names(who, P)}` : `Enganou ${names(who, P)}`}</span>}
                {clapsOf(s, o.id)}
              </>
            ),
          };
        })}
      />
    </Frame>
  );
}

function PensaTv({ s, view, serverNow }: Props<PensaView & Checked>) {
  const top = `Rodada ${s.round} de ${s.config.rounds}`;
  const P = finder(s.players);
  if (s.phase === "write")
    return (
      <Frame top={top} foot={<Waiting players={s.players} done={s.written} view={view} />}>
        <Big text={s.item.text} />
        <Hint>Escreva o que você acha que a turma também vai escrever.</Hint>
      </Frame>
    );
  return (
    <Frame top={top} clock={checkClock(s, serverNow)} foot={<ScoreStrip players={s.players} scores={s.scores} />}>
      <Big text={s.item.text} small />
      <Cards items={s.groups.map((g) => ({ id: g.key, text: g.label, win: g.ids.length > 1, by: <>{g.ids.map((id) => <Name key={id} p={P(id)} mood={g.ids.length > 1 ? "happy" : "sad"} extra={s.gained[id] ? `+${s.gained[id]}` : undefined} />)}{clapsOf(s, g.key)}</> }))} />
    </Frame>
  );
}

/* ---------- corrida contra o tempo ---------- */

function EmojiTv({ s, view, serverNow }: Props<EmojiView>) {
  const P = finder(s.players);
  const open = s.phase === "guess";
  return (
    <Frame
      top={`Charada ${s.round} de ${s.config.rounds}: ${s.puzzle.theme}`}
      clock={open && view.deadline !== null && <TvClock key={view.deadline} end={view.deadline} total={s.config.seconds} serverNow={serverNow} />}
      foot={open ? <Waiting players={s.players} done={s.solved} view={view} label="Quem já acertou" /> : <ScoreStrip players={s.players} scores={s.scores} />}
    >
      <p className="leading-tight" style={{ fontSize: `${s.puzzle.emojis.length > 14 ? 6 : 9}em` }} role="img" aria-label="Charada em emojis">
        {s.puzzle.emojis}
      </p>
      {!open && (
        <>
          <Big text={s.puzzle.answer ?? ""} />
          <p className="flex flex-wrap justify-center gap-[1.2em] text-[1.5em] font-semibold">{s.solved.length === 0 ? "Ninguém acertou esta." : s.solved.map((id, i) => <Name key={id} p={P(id)} mood="happy" extra={`${i + 1}º, +${s.gained[id] ?? 0}`} />)}</p>
        </>
      )}
    </Frame>
  );
}

/** Só a bomba e com quem ela está. Nada aqui diz quanto falta: esse segredo não sai do servidor. */
function BombaTv({ s }: Props<BombaView>) {
  const reduce = useReducedMotion();
  const { play } = useSound();
  const P = finder(s.players);
  const boom = s.phase !== "play";
  const last = useRef(s.holderId);
  useEffect(() => {
    if (!boom && last.current !== s.holderId) play("tap");
    last.current = s.holderId;
  }, [s.holderId, boom, play]);
  const who = P(boom ? s.loserId : s.holderId);
  return (
    <Frame
      top={`Bomba ${s.round} de ${s.config.rounds}`}
      foot={
        boom ? (
          <ScoreStrip players={s.players} scores={s.scores} />
        ) : (
          <ul className="flex flex-wrap items-end justify-center gap-[1.2em]" aria-label="Ordem da roda">
            {s.order.map((id) => (
              <li key={id} className="grid w-[6em] justify-items-center">
                <TvPiece kind={P(id).piece} accessory={P(id).accessory} size={3.4} mood={id === s.holderId ? "wow" : "neutral"} dim={id !== s.holderId} />
                <b className={`max-w-full truncate ${id === s.holderId ? "text-[var(--color-gema)]" : "text-[var(--fg-2)]"}`}>{P(id).name}</b>
              </li>
            ))}
          </ul>
        )
      }
    >
      <Big text={s.topic.text} small={boom} />
      <div className="tv-row flex items-center justify-center gap-[3em]">
        <motion.span key={boom ? "boom" : "tick"} aria-hidden="true" className="text-[11em] leading-none" animate={reduce ? undefined : boom ? { scale: [1, 1.6, 1.15], rotate: [0, -8, 6, 0] } : { scale: [1, 1.12, 1] }} transition={boom ? { duration: 0.6 } : { duration: Math.max(0.28, 1.1 - s.passes * 0.07), repeat: Infinity, ease: "easeInOut" }}>
          {boom ? "💥" : "💣"}
        </motion.span>
        <motion.div key={who.id} initial={reduce ? false : { x: "3em", opacity: 0 }} animate={{ x: "0em", opacity: 1 }} className="grid justify-items-center gap-[.4em]">
          <TvPiece kind={who.piece} accessory={who.accessory} size={9} mood={boom ? "sad" : "wow"} />
          <b className="font-display text-[2.8em] leading-tight font-black">{boom ? `Explodiu com ${who.name}!` : who.name}</b>
        </motion.div>
      </div>
    </Frame>
  );
}

function DigitaTv({ s, serverNow }: Props<DigitaView>) {
  const total = digitaWords(s.text.text).length;
  const waiting = useBefore(s.startAt, serverNow) && s.phase === "play";
  const small = s.players.length > 7;
  return (
    <Frame top={`Corrida ${s.round} de ${s.config.rounds}`} clock={waiting && <TvClock key={s.startAt} end={s.startAt} total={4} serverNow={serverNow} />} foot={s.phase === "result" ? <ScoreStrip players={s.players} scores={s.scores} /> : null}>
      <Big text={s.text.text} small />
      <ul className={`grid w-full max-w-[76em] ${small ? "gap-[.3em]" : "gap-[.7em]"}`} aria-label="Pista">
        {s.players.map((p) => {
          const r = s.race[p.id];
          const done = r?.finishedAt != null;
          const x = Math.min(1, (r?.words ?? 0) / total);
          const place = done ? 1 + s.players.filter((o) => (s.race[o.id]?.finishedAt ?? Infinity) < r!.finishedAt!).length : null;
          return (
            <li key={p.id} className="tv-race grid grid-cols-[9em_1fr_5em] items-center gap-[1em] text-[1.2em]">
              <b className="truncate text-right">{p.name}</b>
              <span className="relative block rounded-full border-b-[.15em] border-dashed border-[var(--line)] bg-[var(--card)]" style={{ height: small ? "2em" : "2.8em" }}>
                <span className="absolute inset-y-0 right-[2.8em] left-0">
                  <motion.span className="absolute top-0" initial={false} animate={{ left: `${x * 100}%` }} transition={{ duration: 0.9, ease: "linear" }}>
                    <TvPiece kind={p.piece} accessory={p.accessory} size={small ? 2 : 2.8} mood={done ? "happy" : "neutral"} />
                  </motion.span>
                </span>
              </span>
              <span className="num text-left text-[1.3em]">{place ? `${place}º` : `${Math.round(x * 100)}%`}</span>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}

/* ---------- stop ---------- */

function StopTv({ s, view, serverNow }: Props<StopView>) {
  const P = finder(s.players);
  const reduce = useReducedMotion();
  const waiting = useBefore(s.startsAt, serverNow);
  const top = `Letra ${s.round} de ${s.config.rounds}`;
  const letter = (size: number) => (
    <motion.span key={s.letter} initial={reduce ? false : { scale: 1.8, rotate: -20 }} animate={{ scale: 1, rotate: -4 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} className="font-display grid size-[1.4em] shrink-0 place-items-center rounded-[.3em] bg-[var(--color-menta)] leading-none font-black text-[var(--color-tinta)]" style={{ fontSize: `${size}em` }} aria-label={`Letra ${s.letter}`}>
      {s.letter}
    </motion.span>
  );
  if (s.phase === "write") {
    // A letra chega junto com a rodada; a TV espera a mesma hora dos celulares para mostrar.
    const drawing = waiting;
    const total = drawing ? 4 : s.config.seconds;
    const end = drawing ? s.startsAt : s.deadline;
    return (
      <Frame top={top} clock={end !== null && s.stopAt === null && <TvClock key={end} end={end} total={total} serverNow={serverNow} />}>
        {s.stopAt !== null ? <Stamp text={s.stoppedBy ? `STOP! ${P(s.stoppedBy).name}` : "Acabou o tempo!"} bg="var(--color-chiclete)" /> : drawing ? <Big text="A letra é…" /> : letter(9)}
        <ul className="flex max-w-[60em] flex-wrap justify-center gap-[.7em] text-[1.6em] font-bold" aria-label="Categorias">
          {s.categories.map((c) => (
            <li key={c} className="rounded-[.8em] bg-[var(--card)] px-[.9em] py-[.35em]">
              {c}
            </li>
          ))}
        </ul>
        <ul className="flex flex-wrap justify-center gap-[1.2em]" aria-label="Quanto cada um já preencheu">
          {s.players.map((p) => {
            const n = s.filled[p.id] ?? 0;
            return (
              <li key={p.id} className="grid w-[7em] justify-items-center gap-[.2em]">
                <TvPiece kind={p.piece} accessory={p.accessory} size={3.4} mood={n === s.categories.length ? "happy" : "neutral"} />
                <b className="max-w-full truncate">{p.name}</b>
                <span className="block h-[.6em] w-full overflow-hidden rounded-full bg-[var(--card)]" role="img" aria-label={`${n} de ${s.categories.length}`}>
                  <span className="block h-full rounded-full bg-[var(--color-menta)] transition-[width] duration-500" style={{ width: `${(n / s.categories.length) * 100}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      </Frame>
    );
  }
  if (s.phase === "check") {
    const f = s.field;
    return (
      <Frame top={`${top}, categoria ${f + 1} de ${s.categories.length}`} clock={s.until !== null && <TvClock key={`${s.round}-${f}`} end={s.until} total={60} serverNow={serverNow} />} foot={<Waiting players={s.players} done={s.ready} view={view} label="Quem já conferiu" />}>
        <div className="flex items-center gap-[1.4em]">
          {letter(3)}
          <Big text={s.categories[f] ?? ""} small />
        </div>
        <Cards
          items={answered(s, f).map((p) => {
              const marks = s.marks[`${p.id}:${f}`]?.length ?? 0;
              const likes = s.likes[`${p.id}:${f}`]?.length ?? 0;
              const out = !startsWith(s.answers[p.id]![f]!, s.letter) || stopCancelled(s, p.id, f);
              return {
                id: p.id,
                text: s.answers[p.id]![f]!,
                out,
                by: (
                  <>
                    <Name p={p} mood={out ? "sad" : "neutral"} extra={`${s.points[p.id]?.[f] ?? 0}`} />
                    {s.doubles[p.id] === f && <span className="text-[var(--color-gema)]">usou o dobro</span>}
                    {likes > 0 && <span>👏 {likes}</span>}
                    {marks > 0 && <span className="text-[var(--color-chiclete)]">{marks} "não vale"</span>}
                  </>
                ),
              };
            })}
        />
      </Frame>
    );
  }
  const rows = [...s.players].sort((a, b) => (s.scores[b.id] ?? 0) - (s.scores[a.id] ?? 0));
  const best = Math.max(0, ...s.players.map((p) => s.lastPoints[p.id] ?? 0));
  const won = s.players.filter((p) => best > 0 && s.lastPoints[p.id] === best);
  return (
    <Frame top={top}>
      <div className="flex items-center gap-[1.4em]">
        {letter(3)}
        <Big text={won.length ? `${joinNames(won.map((p) => p.name))} ${won.length > 1 ? "levaram" : "levou"} a letra` : "Ninguém pontuou"} small />
      </div>
      <ol className="tv-cols grid w-full max-w-[64em] gap-[.6em]" style={{ gridTemplateColumns: rows.length > 5 ? "1fr 1fr" : "minmax(0, 36em)", justifyContent: "center" }}>
        {rows.map((p) => (
          <motion.li layout={!reduce} key={p.id} className="flex items-center gap-[.8em] rounded-[1.2em] bg-[var(--card)] px-[1.1em] py-[.5em] text-[1.4em]">
            <TvPiece kind={p.piece} accessory={p.accessory} size={2.2} mood={best > 0 && s.lastPoints[p.id] === best ? "happy" : "neutral"} />
            <b className="min-w-0 flex-1 truncate text-left">{p.name}</b>
            <span className="num text-[var(--color-menta)]">+{s.lastPoints[p.id] ?? 0}</span>
            <span className="num min-w-[2.4em] text-right text-[1.3em]">{s.scores[p.id] ?? 0}</span>
          </motion.li>
        ))}
      </ol>
    </Frame>
  );
}

/* ---------- desenho ---------- */

function DesenhaTv({ s, serverNow }: Props<DesenhaView>) {
  const P = finder(s.players);
  const artist = P(s.drawerId);
  const top = `Desenho ${Math.min(s.turn + 1, s.totalTurns)} de ${s.totalTurns}`;
  if (s.phase === "choose")
    return (
      <Frame top={top} foot={<ScoreStrip players={s.players} scores={s.scores} />}>
        <TvPiece kind={artist.piece} accessory={artist.accessory} size={11} mood="sus" />
        <Big text={`${artist.name} está escolhendo o que desenhar`} />
      </Frame>
    );
  const open = s.phase === "draw";
  const letters = s.mask?.replace(/[\s-]/g, "").length ?? 0;
  return (
    <div className="tv-cols grid h-full grid-cols-[minmax(0,1fr)_21em] items-center gap-[2em]">
      <DrawingView strokes={s.strokes} label={`Desenho de ${artist.name}`} className="mx-auto !w-[min(100%,46em)]" />
      <aside className="grid content-center gap-[1.2em]">
        <div className="flex items-center justify-between gap-[1em]">
          <p className="text-[1.2em] font-bold text-[var(--fg-2)]">{top}</p>
          {open && s.deadline !== null && <TvClock key={s.deadline} end={s.deadline} total={s.config.seconds} serverNow={serverNow} />}
        </div>
        <div className="flex items-center gap-[.7em]">
          <TvPiece kind={artist.piece} accessory={artist.accessory} size={3.6} mood="happy" />
          <b className="text-[1.5em] leading-tight">{artist.name} desenha</b>
        </div>
        {open ? (
          <p aria-label={`Palavra com ${letters} letras`}>
            <b className="font-display text-[2em] leading-tight font-black tracking-[.18em] [overflow-wrap:anywhere]">{s.mask}</b>
            <span className="block text-[1.1em] text-[var(--fg-2)]">{many(letters, "letra", "letras")}</span>
          </p>
        ) : (
          <p className="text-[1.2em]">
            Era <b className="font-display block text-[2em] leading-tight font-black text-[var(--color-gema)] [overflow-wrap:anywhere]">{s.word}</b>
          </p>
        )}
        <ul className="grid gap-[.4em] text-[1.2em]" aria-label="Chutes da turma">
          {s.feed.slice(-5).map((f) => (
            <motion.li key={f.n} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className={`rounded-[.8em] px-[.8em] py-[.35em] [overflow-wrap:anywhere] ${f.ok ? "bg-[var(--color-menta)] font-bold text-[var(--color-tinta)]" : "bg-[var(--card)]"}`}>
              <b>{P(f.by).name}</b> {f.ok ? "acertou!" : f.text}
            </motion.li>
          ))}
        </ul>
        {!open && s.solved.length === 0 && <p className="text-[1.2em]">Ninguém acertou.</p>}
        {open && s.feed.length === 0 && <p className="text-[1.2em] text-[var(--fg-2)]">Mandem os chutes pelo celular.</p>}
      </aside>
    </div>
  );
}

/** Na apresentação, a etapa de antes e a de agora lado a lado: é a comparação que faz rir. */
function TelefoneTv({ s, view }: Props<TelefoneView>) {
  const reduce = useReducedMotion();
  const P = finder(s.players);
  if (s.phase === "play")
    return (
      <Frame top={`Etapa ${s.step + 1} de ${s.steps}`} foot={<Waiting players={s.players} done={s.submitted} view={view} />}>
        <Big text={s.task?.kind === "drawing" ? "Todo mundo desenhando" : s.step === 0 ? "Escreva uma frase para alguém desenhar" : "O que é esse desenho?"} />
        <Hint>Cada um no seu celular. No fim, as sequências aparecem aqui.</Hint>
      </Frame>
    );
  const chain = s.chains[s.chains.length - 1];
  if (!chain) return null;
  const from = Math.max(0, chain.items.length - 2);
  return (
    <Frame top={`Sequência ${s.chains.length} de ${s.order.length}`} foot={<Hint>Passo {chain.items.length} de {s.chainLength}</Hint>}>
      <h1 className="!text-[2.6em]">Começou com {P(chain.owner).name}</h1>
      <div className="tv-row flex w-full items-center justify-center gap-[2em]">
        {chain.items.slice(from).map((it, i) => (
          <motion.section key={`${chain.owner}-${from + i}`} layout={!reduce} initial={reduce ? false : { opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 20 }} className="grid w-[34em] max-w-full gap-[.7em]">
            <span className="flex items-center justify-center gap-[.4em] text-[1.4em] font-bold">
              <Name p={P(it.by)} /> {it.kind === "drawing" ? "desenhou" : from + i === 0 ? "escreveu" : "achou que era"}
            </span>
            {it.kind === "text" ? (
              <p className="font-display rounded-[.8em] bg-[var(--color-gema)] px-[.8em] py-[.7em] text-[2.4em] leading-tight font-black text-balance text-[var(--color-tinta)] [overflow-wrap:anywhere]">{it.text}</p>
            ) : it.strokes.length ? (
              <DrawingView strokes={it.strokes} label={`Desenho de ${P(it.by).name}`} />
            ) : (
              <p className="rounded-[1em] bg-[var(--card)] p-[2em] text-[1.6em]">Não desenhou nada.</p>
            )}
          </motion.section>
        ))}
      </div>
    </Frame>
  );
}

/* ---------- verdade ou desafio ---------- */

function VerdadeTv({ s, view }: Props<VerdadeView>) {
  const p = finder(s.players)(s.playerId);
  const top = `Vez ${s.turn} de ${s.totalTurns}`;
  const who = (
    <div className="flex items-center gap-[1em]">
      <TvPiece kind={p.piece} accessory={p.accessory} size={7} mood={s.phase === "result" ? (s.passed ? "happy" : "sad") : "sus"} />
      <h2 className="!text-[3em]">{p.name}</h2>
    </div>
  );
  if (s.phase === "choose" || !s.card)
    return (
      <Frame top={top} foot={<ScoreStrip players={s.players} scores={s.scores} />}>
        {who}
        <Big text="Verdade ou desafio?" />
      </Frame>
    );
  const done = s.phase !== "do";
  return (
    <Frame top={top} foot={done ? <ScoreStrip players={s.players} scores={s.scores} /> : <Waiting players={s.players.filter((x) => x.id !== s.playerId)} done={s.voted} view={view} />}>
      {who}
      <b className="rounded-full px-[1em] py-[.2em] text-[1.6em] text-[var(--color-tinta)]" style={{ background: s.kind === "desafio" ? "var(--color-chiclete)" : "var(--color-ceu)" }}>
        {s.kind === "desafio" ? "Desafio" : "Verdade"}
      </b>
      <Big text={s.card.text} small={done} />
      {done && (
        <>
          <Stamp text={s.passed ? `Valeu! +${verdadePoints(s.kind ?? "verdade")}` : "Amarelou!"} bg={s.passed ? "var(--color-menta)" : "var(--color-gema)"} />
          <Hint>
            {many(s.yes ?? 0, "voto", "votos")} de valeu, {s.no ?? 0} de amarelou
          </Hint>
        </>
      )}
    </Frame>
  );
}

/** Uma tela para cada jogo de TV_GAMES: faltando alguma, o TypeScript reclama. */
const STAGES = {
  quiz: QuizTv,
  provavel: ProvavelTv,
  "voce-prefere": PrefereTv,
  limite: LimiteTv,
  "eu-nunca": EuNuncaTv,
  complete: CompleteTv,
  desenha: DesenhaTv,
  telefone: TelefoneTv,
  sexo: SexoTv,
  "quem-disse": QuemDisseTv,
  dicionario: DicionarioTv,
  termometro: TermometroTv,
  emoji: EmojiTv,
  bomba: BombaTv,
  fakefato: FakeFatoTv,
  concordo: ConcordoTv,
  pensa: PensaTv,
  verdade: VerdadeTv,
  digita: DigitaTv,
  stop: StopTv,
  timinho: TiminhoTv,
} satisfies Record<TvGame, (p: Props<never>) => ReactNode>;

/** O estado chega sem tipo da sala; quem escolhe a tela pelo jogo garante que os dois combinam. */
export const TV_STAGE = STAGES as unknown as Record<TvGame, (p: Props<unknown>) => ReactNode>;
