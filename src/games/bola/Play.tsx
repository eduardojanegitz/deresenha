"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, useMemo } from "react";
import { Piece } from "@/brand/Piece";
import { FOOTBALLER_BY_ID } from "@/content/futebol";
import {
  BINGO_LIVES,
  bingoFits,
  bingoFootballer,
  type BingoView,
} from "@/engine/bingo";
import {
  gradeAnswers,
  gradeTeamOf,
  GRADE_SOLO_TRIES,
  type GradeView,
} from "@/engine/grade";
import type { Player } from "@/engine/core";
import { useSound } from "@/ui/sound";
import {
  BingoCard,
  condLabel,
  FootballerCard,
  GradeBoard,
  Lives,
  PlayerPhoto,
  PlayerSearch,
  prefetchPhotos,
  TEAM_COLORS,
  TimeBar,
} from "./ui";

/* Telas de jogo do Bingo da Bola e da Grade da Bola, iguais no modo sozinho e na sala.
   Quem chama cuida de mandar as ações (local ou para o servidor). */

const nameOf = (players: Player[], id: string, me: string) =>
  id === me ? "Você" : (players.find((p) => p.id === id)?.name ?? "?");

/* ====================================================================== */
/* Bingo                                                                   */
/* ====================================================================== */

const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

export function BingoPlay({
  s,
  now,
  onPick,
  onNext,
  solo = false,
  offline = new Set<string>(),
}: {
  s: BingoView;
  now: number;
  onPick: (cell: number | null) => void;
  onNext?: () => void;
  solo?: boolean;
  offline?: Set<string>;
}) {
  const { play } = useSound();
  const me = s.me;
  const f = bingoFootballer(s);
  const myPick = s.picks[me];
  const mine = myPick && myPick !== "done" ? myPick : null;
  const lives = s.lives[me] ?? 0;
  const out = lives <= 0;
  const fitsCells = bingoFits(s);
  const reveal = s.phase === "reveal";
  const board = s.boards[me] ?? [];
  const filled = board.filter(Boolean).length;
  const left = s.deadline ? s.deadline - now : 0;

  // Fotos dos próximos já vão carregando.
  useEffect(
    () => prefetchPhotos(s.deck.slice(s.pos + 1, s.pos + 4)),
    [s.deck, s.pos],
  );
  // Sons da revelação e do BINGO.
  const heard = useRef<string>("");
  useEffect(() => {
    const key = `${s.pos}-${s.phase}`;
    if (heard.current === key || s.phase !== "reveal") return;
    heard.current = key;
    if (s.bingos.length) play("win");
    else if (mine?.ok) play("hit");
    else if (mine && mine.cell !== null) play("miss");
  }, [s.pos, s.phase, s.bingos.length, mine, play]);

  const status = (() => {
    if (out)
      return (
        <p className="rounded-[18px] bg-[var(--color-chiclete-t)] p-3 text-center font-semibold text-[var(--color-tinta)]">
          Suas vidas acabaram. Agora é secar a turma! 😅
        </p>
      );
    if (reveal) {
      return (
        <div className="grid gap-1 rounded-[18px] bg-[var(--card)] p-3 text-center">
          <p className="font-display text-[18px] font-black">
            {mine?.ok
              ? "✅ Na mosca!"
              : mine && mine.cell !== null
                ? "❌ Não era!"
                : mine
                  ? "Você passou."
                  : "Não deu tempo!"}
          </p>
          <p className="text-[14px] text-[var(--fg-2)]">
            {fitsCells.length
              ? `Ele cabia em: ${fitsCells.map((i) => condLabel(s.cells[i]!)).join(", ")}.`
              : "Ele não cabia em nenhuma casa. Quem passou se deu bem!"}
          </p>
        </div>
      );
    }
    if (mine)
      return (
        <p className="text-center font-semibold text-[var(--fg-2)]">
          {mine.ok
            ? "✅ Boa!"
            : mine.cell === null
              ? "Você passou."
              : "❌ Errou, perdeu uma vida."}{" "}
          {solo ? "" : "Esperando a turma…"}
        </p>
      );
    return null;
  })();

  const rank = [...s.players].sort(
    (a, b) => (s.scores[b.id] ?? 0) - (s.scores[a.id] ?? 0),
  );
  const others = !solo && (
    <ol className="grid gap-1.5" aria-label="Placar">
      {rank.map((p) => {
        const pk = s.picks[p.id];
        const n = (s.boards[p.id] ?? []).filter(Boolean).length;
        return (
          <li
            key={p.id}
            className={`flex items-center gap-2 rounded-[16px] border-2 bg-[var(--card)] px-2.5 py-1.5 ${p.id === me ? "border-[var(--fg)]" : "border-[var(--line)]"} ${offline.has(p.id) ? "opacity-50" : ""}`}
          >
            <Piece
              kind={p.piece}
              accessory={p.accessory}
              size={28}
              mood={
                s.bingos.includes(p.id)
                  ? "happy"
                  : (s.lives[p.id] ?? 0) <= 0
                    ? "sad"
                    : "neutral"
              }
            />
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
              {nameOf(s.players, p.id, me)}
            </span>
            <span className="text-[12px] text-[var(--fg-2)]">{n}/16</span>
            <span className="text-[12px]">
              {"❤️".repeat(Math.max(0, s.lives[p.id] ?? 0))}
            </span>
            {s.phase === "pick" && (
              <span className="w-4 text-center text-[13px]">
                {pk ? "✓" : "…"}
              </span>
            )}
            {reveal && pk && pk !== "done" && (
              <span className="w-4 text-center text-[13px]">
                {pk.ok ? "✅" : pk.cell === null ? "–" : "❌"}
              </span>
            )}
            <span className="num w-8 text-right text-[16px]">
              {s.scores[p.id] ?? 0}
            </span>
          </li>
        );
      })}
    </ol>
  );

  return (
    <div className="@container">
      <div className="grid gap-4 @3xl:grid-cols-[minmax(0,560px)_minmax(260px,1fr)] @3xl:items-start @3xl:gap-8">
        <div className="grid gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-[15px] font-extrabold text-[var(--fg-2)]">
              Jogador {s.pos + 1} de {s.deck.length}
            </p>
            <div className="flex items-center gap-3">
              <Lives n={lives} max={BINGO_LIVES} />
              <span className="num text-[22px]">{s.scores[me] ?? 0}</span>
            </div>
          </div>
          {s.phase === "pick" && (
            <TimeBar left={left} total={s.config.seconds * 1000} />
          )}
          {f && <FootballerCard f={f} compact />}
          <AnimatePresence>
            {reveal && s.bingos.length > 0 && (
              <motion.p
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ opacity: 0 }}
                className="rounded-[20px] bg-[var(--color-gema)] p-3 text-center font-display text-[28px] font-black text-[var(--color-tinta)]"
              >
                BINGO! 🎉{" "}
                {s.bingos.map((id) => nameOf(s.players, id, me)).join(", ")}
              </motion.p>
            )}
          </AnimatePresence>
          {status}
          <BingoCard
            cells={s.cells}
            board={board}
            onPick={(i) => onPick(i)}
            disabled={s.phase !== "pick" || !!mine || out}
            fitsCells={reveal ? fitsCells : undefined}
            wrongCell={reveal && mine && !mine.ok ? mine.cell : null}
            lastCell={reveal && mine?.ok ? mine.cell : null}
          />
          {s.phase === "pick" && !mine && !out && (
            <button className="btn btn-ghost" onClick={() => onPick(null)}>
              Passar (não cabe ou não sei)
            </button>
          )}
          {reveal && onNext && (
            <button className="btn btn-ghost" onClick={onNext}>
              Próximo jogador
            </button>
          )}
          <p className="text-center text-[13px] text-[var(--fg-2)]">
            {filled}/16 casas · linha ou coluna completa é BINGO · errar custa
            uma vida
          </p>
        </div>
        {others && <div className="@3xl:sticky @3xl:top-4">{others}</div>}
      </div>
    </div>
  );
}

/* ====================================================================== */
/* Grade                                                                   */
/* ====================================================================== */

export function GradePlay({
  s,
  now,
  onAnswer,
  onPass,
  onNext,
  nextLabel,
}: {
  s: GradeView;
  now: number;
  onAnswer: (cell: number, fid: string) => void;
  onPass: () => void;
  onNext?: () => void;
  nextLabel?: string;
}) {
  const { play } = useSound();
  const me = s.me;
  const myTeam = s.solo ? 0 : gradeTeamOf(s, me);
  const myTurn = s.phase === "play" && (s.solo || myTeam === s.turn);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => setSel(null), [s.turn, s.round, s.cells]);
  const lastKey = useRef("");
  useEffect(() => {
    const l = s.last;
    if (!l) return;
    const key = `${s.round}-${l.cell}-${l.fid}-${l.reason}-${s.cells.filter(Boolean).length}-${s.turn}-${s.tries}`;
    if (lastKey.current === key) return;
    lastKey.current = key;
    play(l.ok ? "hit" : l.reason === "time" ? "tick" : "miss");
  }, [s.last, s.round, s.cells, s.turn, s.tries, play]);
  useEffect(() => {
    if (s.phase === "result")
      play(s.solo || s.winner === myTeam ? "win" : "reveal");
  }, [s.phase, s.solo, s.winner, myTeam, play]);

  const left = s.deadline ? s.deadline - now : 0;
  const teamName = (t: number) => (s.solo ? "Você" : TEAM_COLORS[t]!.name);
  const lastMsg = (() => {
    const l = s.last;
    if (!l) return null;
    const who = l.by ? nameOf(s.players, l.by, me) : teamName(l.team);
    const f = l.fid ? FOOTBALLER_BY_ID.get(l.fid) : null;
    if (l.reason === "ok") return `✅ ${who} marcou com ${f?.name}!`;
    if (l.reason === "used") return `🔁 ${f?.name} já foi usado nesta grade.`;
    if (l.reason === "wrong" && l.cell !== null)
      return `❌ ${f?.name} não serve: ${condLabel(s.rows[Math.floor(l.cell / 3)]!)} e ${lowerFirst(condLabel(s.cols[l.cell % 3]!))}.`;
    if (l.reason === "time")
      return `⏰ Tempo esgotado para o ${teamName(l.team)}.`;
    if (l.reason === "pass") return `${who} passou a vez.`;
    return null;
  })();
  const examples = useMemo(() => {
    if (s.phase === "play") return undefined;
    // Um exemplo diferente em cada quadrado vazio, quando der.
    const taken = new Set(s.used);
    return s.cells.map((c, i) => {
      if (c) return null;
      const all = gradeAnswers(s.rows[Math.floor(i / 3)]!, s.cols[i % 3]!).filter((f) => !s.used.includes(f.id));
      const pick = all.find((f) => !taken.has(f.id)) ?? all[0];
      if (pick) taken.add(pick.id);
      return pick?.id ?? null;
    });
  }, [s.phase, s.cells, s.rows, s.cols, s.used]);
  const filled = s.cells.filter(Boolean).length;

  const header = s.solo ? (
    <div className="flex items-center justify-between">
      <p className="font-display text-[16px] font-extrabold">
        {filled}/9 quadrados
      </p>
      <p className="text-[15px] text-[var(--fg-2)]">
        Restam <b className="num text-[var(--fg)]">{s.tries}</b> de {GRADE_SOLO_TRIES} tentativas
      </p>
    </div>
  ) : (
    <div className="grid grid-cols-2 gap-2">
      {[0, 1].map((t) => (
        <div
          key={t}
          className={`rounded-[18px] border-[3px] p-2.5 ${s.phase === "play" && s.turn === t ? "" : "opacity-70"}`}
          style={{
            borderColor: TEAM_COLORS[t]!.c,
            background:
              s.phase === "play" && s.turn === t
                ? TEAM_COLORS[t]!.t
                : "var(--card)",
            color:
              s.phase === "play" && s.turn === t
                ? "var(--color-tinta)"
                : undefined,
          }}
        >
          <div className="flex items-center justify-between">
            <p className="font-display text-[15px] font-black">
              {TEAM_COLORS[t]!.name}
            </p>
            <p className="num text-[22px]">{s.wins[t]}</p>
          </div>
          <div className="mt-1 flex flex-wrap gap-1">
            {s.teams[t as 0 | 1].map((id) => {
              const p = s.players.find((x) => x.id === id)!;
              return (
                <span
                  key={id}
                  className="flex items-center gap-1 text-[12px] font-semibold"
                >
                  <Piece kind={p.piece} accessory={p.accessory} size={20} />{" "}
                  {id === me ? "Você" : p.name}
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="@container">
      <div className="grid gap-4 @3xl:grid-cols-[minmax(0,560px)_minmax(280px,1fr)] @3xl:items-start @3xl:gap-8">
        <div className="grid gap-3">
          {header}
          {s.phase === "play" && !s.solo && (
            <>
              <p className="text-center font-display text-[20px] font-black">
                {myTurn
                  ? "Sua vez! Escolha um quadrado"
                  : `Vez do ${teamName(s.turn)}`}
              </p>
              {s.deadline && (
                <TimeBar left={left} total={s.config.seconds * 1000} />
              )}
            </>
          )}
          {s.phase === "result" && (
            <p className="rounded-[20px] bg-[var(--color-gema)] p-3 text-center font-display text-[24px] font-black text-[var(--color-tinta)]">
              {s.solo
                ? `Você completou ${filled} de 9! ${filled === 9 ? "🏆" : filled >= 6 ? "👏" : "😅"}`
                : s.winner === null
                  ? "Empate na grade!"
                  : `${teamName(s.winner)} ganhou a grade! 🎉`}
            </p>
          )}
          <AnimatePresence mode="wait">
            {lastMsg && s.phase === "play" && (
              <motion.p
                key={lastMsg}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="text-center text-[15px] font-semibold"
              >
                {lastMsg}
              </motion.p>
            )}
          </AnimatePresence>
          <GradeBoard
            rows={s.rows}
            cols={s.cols}
            cells={s.cells}
            onCell={myTurn ? (i) => setSel(i) : undefined}
            selected={sel}
            winLine={s.winLine}
            examples={examples}
            solo={s.solo}
          />
        </div>
        <div className="grid gap-3 @3xl:sticky @3xl:top-4">
          {myTurn && sel !== null && (
            <div className="grid gap-2 rounded-[22px] border-2 border-[var(--line)] bg-[var(--card)] p-3">
              <p className="text-[15px] font-semibold">
                {condLabel(s.rows[Math.floor(sel / 3)]!)} +{" "}
                {lowerFirst(condLabel(s.cols[sel % 3]!))}
              </p>
              <PlayerSearch
                key={sel}
                used={s.used}
                onPick={(f) => onAnswer(sel, f.id)}
              />
            </div>
          )}
          {myTurn && sel === null && (
            <p className="muted text-center">
              Toque num quadrado vazio e diga um jogador que cumpra a linha e a
              coluna.
            </p>
          )}
          {s.phase === "play" && myTurn && (
            <button className="btn btn-ghost" onClick={onPass}>
              {s.solo ? "Encerrar a grade" : "Passar a vez"}
            </button>
          )}
          {s.phase === "play" && !myTurn && !s.solo && (
            <p className="muted text-center">
              O outro time está pensando… pode secar à vontade.
            </p>
          )}
          {s.phase !== "play" && filled < 9 && (
            <p className="muted text-center text-[14px]">
              Nos quadrados vazios aparece uma resposta que valia.
            </p>
          )}
          {s.phase === "result" && onNext && (
            <button className="btn btn-gema" onClick={onNext}>
              {nextLabel ?? "Próxima grade"}
            </button>
          )}
          {s.last?.fid && s.phase === "play" && (
            <div className="hidden items-center gap-3 rounded-[18px] bg-[var(--card)] p-3 @3xl:flex">
              <PlayerPhoto
                f={FOOTBALLER_BY_ID.get(s.last.fid)!}
                size={56}
                ring={s.last.ok ? "var(--color-ok)" : "var(--color-erro)"}
              />
              <p className="text-[14px]">{lastMsg}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
