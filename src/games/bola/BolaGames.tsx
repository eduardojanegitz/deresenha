"use client";

import { useEffect, useMemo, useState } from "react";
import type { Player } from "@/engine/core";
import { BINGO_SECONDS, createBingo, DEFAULT_BINGO_CONFIG, reduceBingo, viewBingoFor, type BingoAction, type BingoConfig, type BingoState } from "@/engine/bingo";
import { createGrade, reduceGrade, viewGradeFor, type GradeAction, type GradeState } from "@/engine/grade";
import { EndActions, MatchFrame, SetupShell } from "@/ui/frame";
import { ChipGroup, ErrorNote, useEngine } from "@/ui/play";
import { BingoCard } from "./ui";
import { BingoPlay, GradePlay } from "./Play";

/* Modo sozinho do Bingo da Bola e da Grade da Bola (um aparelho, uma pessoa). */

const reduceBingoSolo = (st: BingoState, a: BingoAction) => reduceBingo(st, a);
const reduceGradeSolo = (st: GradeState, a: GradeAction, rng: () => number) => reduceGrade(st, a, rng);

const ME: Player = { id: "eu", name: "Você", piece: "estrela" };
const BEST = (g: string) => `deresenha:recorde:${g}`;
function useBest(game: string) {
  const [best, setBest] = useState<number | null>(null);
  useEffect(() => {
    try {
      const v = localStorage.getItem(BEST(game));
      setBest(v ? Number(v) : null);
    } catch {}
  }, [game]);
  const save = (n: number) => {
    try {
      if (best === null || n > best) {
        localStorage.setItem(BEST(game), String(n));
        setBest(n);
        return true;
      }
    } catch {}
    return false;
  };
  return { best, save };
}

/** Relógio local, atualizado algumas vezes por segundo. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

/* ---------- Bingo ---------- */

export function BingoGame() {
  const [config, setConfig] = useState<BingoConfig>(DEFAULT_BINGO_CONFIG);
  const [key, setKey] = useState<number | null>(null);
  const { best } = useBest("bingo-bola");
  if (key !== null) return <BingoSolo key={key} config={config} onRematch={() => setKey(Date.now())} onSetup={() => setKey(null)} />;
  return (
    <SetupShell title="Bingo da Bola" subtitle="Aparece um jogador de futebol por vez. Coloque cada um numa casa da cartela em que ele se encaixa. Errou, perde uma vida." canStart onStart={() => setKey(Date.now())} startLabel="Jogar sozinho">
      <ChipGroup label="Tempo para cada jogador" options={BINGO_SECONDS.map((v) => ({ value: v, label: `${v} s` }))} value={[config.seconds]} onToggle={(seconds) => setConfig((c) => ({ ...c, seconds }))} />
      {best !== null && <p className="text-center text-[16px]">Seu recorde: <b>{best} pontos</b></p>}
      <p className="muted text-[15px]">Para jogar com a turma, cada um no seu celular, crie uma sala no Modo Sala.</p>
    </SetupShell>
  );
}

function BingoSolo({ config, onRematch, onSetup }: { config: BingoConfig; onRematch: () => void; onSetup: () => void }) {
  const { state: s, dispatch, error } = useEngine<BingoState, BingoAction>(() => createBingo(config, [ME], Math.random, Date.now()), reduceBingoSolo);
  const now = useNow(s.phase !== "end");
  const { best, save } = useBest("bingo-bola");
  const [record, setRecord] = useState(false);
  // Prazo local: acabou o tempo de escolher, revela; acabou a revelação, próximo.
  useEffect(() => {
    if (!s.deadline) return;
    const t = window.setTimeout(() => dispatch({ type: "time-up", now: Date.now() }), Math.max(0, s.deadline - Date.now()));
    return () => window.clearTimeout(t);
  }, [s.deadline, dispatch]);
  useEffect(() => {
    if (s.phase === "end") setRecord(save(s.scores.eu ?? 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase]);
  const pick = (cell: number | null) => {
    if (dispatch({ type: "pick", playerId: "eu", cell, now: Date.now() })) dispatch({ type: "auto", now: Date.now(), absent: [] });
  };
  const score = s.scores.eu ?? 0;
  const result = useMemo(() => (s.phase === "end" ? { game: "bingo-bola" as const, gameName: "Bingo da Bola", scored: true, unit: "pts", players: [{ id: "eu", name: "Você", score }] } : undefined), [s.phase, score]);
  if (s.phase === "end") {
    return (
      <MatchFrame onExit={onSetup}>
        <div className="grid gap-5">
          <h1 className="text-center">{s.full.length ? "Cartela cheia! 🏆" : (s.lives.eu ?? 0) <= 0 ? "Acabaram as vidas!" : "Fim do baralho!"}</h1>
          <p className="text-center font-display text-[40px] font-black">{score} {score === 1 ? "ponto" : "pontos"}</p>
          <p className="text-center text-[16px]">{record ? "🎉 Novo recorde!" : best !== null ? `Seu recorde: ${best}` : ""}</p>
          <BingoCard cells={s.cells} board={s.boards.eu ?? []} disabled />
          <EndActions onRematch={onRematch} onSetup={onSetup} result={result} />
        </div>
      </MatchFrame>
    );
  }
  return (
    <MatchFrame onExit={onSetup}>
      <BingoPlay s={viewBingoFor(s, "eu")} now={now} onPick={pick} onNext={() => dispatch({ type: "next", now: Date.now() })} solo />
      <ErrorNote message={error} />
    </MatchFrame>
  );
}

/* ---------- Grade ---------- */

export function GradeGame() {
  const [key, setKey] = useState<number | null>(null);
  const { best } = useBest("grade-bola");
  if (key !== null) return <GradeSolo key={key} onRematch={() => setKey(Date.now())} onSetup={() => setKey(null)} />;
  return (
    <SetupShell title="Grade da Bola" subtitle="Jogo da velha de futebol: cada quadrado cruza uma linha e uma coluna (um clube e um título, por exemplo). Ache um jogador que cumpra as duas." canStart onStart={() => setKey(Date.now())} startLabel="Jogar sozinho">
      <p className="text-[16px]">Sozinho: complete os 9 quadrados com até 12 tentativas. Cada jogador só vale uma vez.</p>
      {best !== null && <p className="text-center text-[16px]">Seu recorde: <b>{best} de 9</b></p>}
      <p className="muted text-[15px]">Com a turma, dá para jogar em dois times no Modo Sala.</p>
    </SetupShell>
  );
}

function GradeSolo({ onRematch, onSetup }: { onRematch: () => void; onSetup: () => void }) {
  const { state: s, dispatch, error } = useEngine<GradeState, GradeAction>(() => createGrade({ rounds: 1, seconds: 0 }, [ME], Math.random, Date.now()), reduceGradeSolo);
  const { save } = useBest("grade-bola");
  const [record, setRecord] = useState(false);
  useEffect(() => {
    if (s.phase === "result") setRecord(save(s.cells.filter(Boolean).length));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.phase]);
  const filled = s.cells.filter(Boolean).length;
  const result = useMemo(() => (s.phase !== "play" ? { game: "grade-bola" as const, gameName: "Grade da Bola", scored: true, unit: "de 9", players: [{ id: "eu", name: "Você", score: filled }] } : undefined), [s.phase, filled]);
  return (
    <MatchFrame onExit={onSetup}>
      <div className="grid gap-4">
        <GradePlay s={viewGradeFor(s, "eu")} now={Date.now()} onAnswer={(cell, fid) => dispatch({ type: "answer", playerId: "eu", cell, fid, now: Date.now() })} onPass={() => dispatch({ type: "pass", playerId: "eu", now: Date.now() })} />
        <ErrorNote message={error} />
        {s.phase !== "play" && (
          <>
            {record && <p className="text-center text-[16px]">🎉 Novo recorde!</p>}
            <EndActions onRematch={onRematch} onSetup={onSetup} result={result} />
          </>
        )}
      </div>
    </MatchFrame>
  );
}
