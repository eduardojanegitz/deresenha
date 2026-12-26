"use client";

import { joinNames } from "@/engine/core";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { Piece } from "@/brand/Piece";
import { themeLabel } from "@/content/library";
import type { Player } from "@/engine/core";
import type { CompleteView } from "@/engine/complete";
import type { Checked } from "@/engine/conferencia";
import type { EuNuncaView } from "@/engine/eununca";
import type { ProvavelView } from "@/engine/provavel";
import type { SexoView } from "@/engine/sexo";
import type { ExtraConfig, ExtraGame } from "@/rooms/extra";
import type { RoomView } from "@/rooms/room";
import type { PieceKind } from "@/engine/core";
import { ErrorNote, PhaseStage, Podium, Progress, PromptCard, Scoreboard, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { DesenhaRoom, TelefoneRoom } from "./DrawRooms";
import { BombaRoom, ConcordoRoom, EmojiRoom, FakeFatoRoom } from "./FestaRooms";
import { PensaRoom, TabuRoom, VerdadeRoom } from "./JogosRooms";
import { TrucoRoom } from "./TrucoRoom";
import { DigitaRoom, GuitarraRoom } from "./RitmoRooms";
import { DjBattleRoom } from "./DjRooms";
import { BingoRoom, GradeRoom } from "./BolaRooms";
import { DicionarioRoom, QuemDisseRoom, TermometroRoom } from "./MoreRooms";
import { StopRoom } from "./StopRoom";
import { BestAnswers, CheckFoot, Clap } from "./Conferencia";
import { RespostasRoom } from "./RespostasRoom";
import { TIMINHO } from "@/content/timinho";
import { TiminhoRoom } from "./TiminhoRoom";
import type { Room } from "./RoomScreen";

/** Nome, peça, configuração e resumo de cada jogo extra no lobby. */
export const EXTRA_UI: Record<
  ExtraGame,
  {
    name: string;
    piece: PieceKind;
    roundsLabel: string;
    max: number;
    min: number;
    summary: (c: ExtraConfig) => string;
    seconds?: number[];
    secondsLabel?: string;
    noThemes?: boolean;
    options?: { key: string; label: string; values: { value: string; label: string }[] }[];
    /** Combinações prontas que aparecem no lobby como atalho (quem comanda ainda pode ajustar tudo). */
    presets?: { label: string; hint: string; config: Record<string, string | number> }[];
  }
> = {
  respostas: {
    name: "Respostas Sem Perguntas",
    piece: "pino",
    roundsLabel: "Rodadas",
    min: 3,
    max: 15,
    seconds: [15, 20, 30, 45],
    secondsLabel: "Tempo de cada vez",
    options: [
      {
        key: "mode",
        label: "Modo",
        values: [
          { value: "classico", label: "Clássico (um de cada vez)" },
          { value: "caos", label: "Caos (todo mundo chuta)" },
          { value: "relampago", label: "Relâmpago (palavras saem sozinhas)" },
        ],
      },
      {
        key: "level",
        label: "Dificuldade",
        values: [
          { value: "misto", label: "Misturado" },
          { value: "facil", label: "Fácil" },
          { value: "medio", label: "Médio" },
          { value: "dificil", label: "Difícil" },
        ],
      },
      { key: "offTurn", label: "Chute fora da vez (Clássico)", values: [{ value: "false", label: "Não, só na sua vez" }, { value: "true", label: "Sim, um por vez de cada um" }] },
      { key: "maxPlayers", label: "Máximo de pessoas", values: ["2", "4", "6", "8", "10", "12"].map((n) => ({ value: n, label: n })) },
    ],
    presets: [
      { label: "Rapidinha", hint: "4 rodadas, Relâmpago", config: { rounds: 4, seconds: 20, mode: "relampago", level: "facil" } },
      { label: "Clássica", hint: "6 rodadas, um de cada vez", config: { rounds: 6, seconds: 30, mode: "classico", level: "misto" } },
      { label: "Caos total", hint: "8 rodadas, todo mundo chuta", config: { rounds: 8, seconds: 20, mode: "caos", level: "misto" } },
      { label: "Pra quem manja", hint: "8 rodadas difíceis", config: { rounds: 8, seconds: 45, mode: "classico", level: "dificil" } },
    ],
    summary: (c) => {
      const mode = c.mode === "caos" ? "Caos, todo mundo chuta a qualquer hora" : c.mode === "relampago" ? "Relâmpago, as palavras aparecem sozinhas" : `Clássico, ${c.seconds} s por vez`;
      return `${c.rounds} rodadas, ${mode}. Descubra a pergunta com o mínimo de palavras`;
    },
  },
  provavel: { name: "Quem é mais provável?", piece: "pino", roundsLabel: "Perguntas", min: 3, max: 20, summary: (c) => `${c.rounds} perguntas, quem pensar igual à turma pontua` },
  "eu-nunca": { name: "Eu Nunca", piece: "bolota", roundsLabel: "Frases", min: 3, max: 30, summary: (c) => `${c.rounds} frases, cada "já fiz" soma um ponto` },
  complete: { name: "Complete a frase", piece: "capsula", roundsLabel: "Frases", min: 2, max: 15, summary: (c) => `${c.rounds} frases, a resposta mais votada pontua` },
  desenha: {
    name: "Desenha Aí",
    piece: "meialua",
    roundsLabel: "Vezes que cada um desenha",
    min: 1,
    max: 3,
    seconds: [60, 80, 120, 0],
    secondsLabel: "Tempo por desenho",
    summary: (c) => `cada um desenha ${c.rounds} ${c.rounds === 1 ? "vez" : "vezes"}, ${c.seconds ? `${c.seconds} s por desenho` : "sem tempo"}`,
  },
  sexo: { name: "É sexo ou não é?", piece: "bolota", roundsLabel: "Coisas para julgar", min: 3, max: 30, summary: (c) => `${c.rounds} coisas para julgar, quem vota com a maioria pontua` },
  telefone: { name: "Telefone sem fio desenhado", piece: "estrela", roundsLabel: "", min: 0, max: 0, noThemes: true, summary: () => "frase, desenho, frase… até o fim da roda" },
  stop: {
    name: "Stop",
    piece: "capsula",
    roundsLabel: "Letras",
    min: 2,
    max: 12,
    noThemes: true,
    seconds: [60, 90, 120, 0],
    secondsLabel: "Tempo por letra",
    options: [
      {
        key: "letters",
        label: "Letras",
        values: [
          { value: "comuns", label: "Só as boas de jogar" },
          { value: "todas", label: "Todas, até K, W e Y" },
        ],
      },
      { key: "double", label: "Dobro (cada um dobra uma categoria por partida)", values: [{ value: "true", label: "Com dobro" }, { value: "false", label: "Sem dobro" }] },
    ],
    presets: [
      { label: "Rapidinha", hint: "3 letras, 60 s cada", config: { rounds: 3, seconds: 60, letters: "comuns" } },
      { label: "Clássica", hint: "5 letras, 90 s cada", config: { rounds: 5, seconds: 90, letters: "comuns" } },
      { label: "Raiz", hint: "5 letras, só o STOP acaba", config: { rounds: 5, seconds: 0, letters: "comuns" } },
      { label: "Pra quem manja", hint: "8 letras, até as difíceis", config: { rounds: 8, seconds: 60, letters: "todas" } },
    ],
    summary: (c) => `${c.rounds} letras, ${c.seconds ? `${c.seconds} s por letra` : "sem tempo, vale o STOP"}, ${c.fields ? `${String(c.fields).split("|").length} categorias da turma` : "6 categorias sorteadas"}`,
  },
  "quem-disse": { name: "Quem disse isso?", piece: "pino", roundsLabel: "Perguntas", min: 2, max: 12, summary: (c) => `${c.rounds} perguntas, acerte quem escreveu cada resposta` },
  dicionario: { name: "Dicionário maluco", piece: "tijolo", roundsLabel: "Palavras", min: 2, max: 15, noThemes: true, summary: (c) => `${c.rounds} palavras difíceis, invente e engane a turma` },
  termometro: { name: "Termômetro", piece: "meialua", roundsLabel: "Assuntos", min: 3, max: 20, summary: (c) => `${c.rounds} assuntos, adivinhe a nota de 0 a 10 da pessoa da vez` },
  emoji: {
    name: "Emoji Charada",
    piece: "estrela",
    roundsLabel: "Charadas",
    min: 3,
    max: 20,
    noThemes: true,
    seconds: [30, 45, 60, 90],
    secondsLabel: "Tempo por charada",
    summary: (c) => `${c.rounds} charadas de ${c.seconds} s, quem decifra primeiro ganha mais`,
  },
  bomba: { name: "Bomba-relógio", piece: "bolota", roundsLabel: "Bombas", min: 3, max: 10, noThemes: true, summary: (c) => `${c.rounds} bombas, não deixe explodir na sua mão` },
  fakefato: { name: "Fake ou fato", piece: "tijolo", roundsLabel: "Curiosidades", min: 5, max: 25, noThemes: true, summary: (c) => `${c.rounds} curiosidades, descubra o que é verdade` },
  concordo: { name: "Concordo ou discordo", piece: "capsula", roundsLabel: "Frases", min: 3, max: 20, summary: (c) => `${c.rounds} frases, adivinhe quantos concordam` },
  pensa: { name: "Pensou igual", piece: "pino", roundsLabel: "Pedidos", min: 3, max: 20, summary: (c) => `${c.rounds} pedidos, pontua quem escrever igual à turma` },
  tabu: {
    name: "Palavra proibida",
    piece: "meialua",
    roundsLabel: "Vezes que cada um descreve",
    min: 1,
    max: 3,
    noThemes: true,
    seconds: [45, 60, 90],
    secondsLabel: "Tempo por vez",
    summary: (c) => `cada um descreve ${c.rounds} ${c.rounds === 1 ? "vez" : "vezes"}, ${c.seconds} s por vez`,
  },
  truco: {
    name: "Truco",
    piece: "tijolo",
    roundsLabel: "",
    min: 0,
    max: 0,
    noThemes: true,
    seconds: [15, 25, 40, 0],
    secondsLabel: "Tempo por jogada",
    options: [{ key: "variant", label: "Regra", values: [{ value: "paulista", label: "Paulista (com vira)" }, { value: "mineiro", label: "Mineiro (manilha fixa)" }] }],
    summary: (c) => `${c.variant === "mineiro" ? "Mineiro" : "Paulista"}, até 12 pontos, ${c.seconds ? `${c.seconds} s por jogada` : "sem tempo"}`,
  },
  guitarra: {
    name: "Duelo de guitarra",
    piece: "estrela",
    roundsLabel: "Músicas",
    min: 1,
    max: 15,
    noThemes: true,
    options: [
      {
        key: "playlist",
        label: "Repertório",
        values: [
          { value: "riffs", label: "Riffs da casa" },
          { value: "classicos", label: "Clássicos no rock" },
          { value: "minha", label: "Sua música (arquivo do aparelho)" },
        ],
      },
      { key: "mode", label: "Modo", values: [{ value: "x1", label: "X1 (quem ganha fica)" }, { value: "todos", label: "Todo mundo junto" }] },
      { key: "level", label: "Dificuldade", values: [{ value: "facil", label: "Fácil" }, { value: "medio", label: "Médio" }, { value: "dificil", label: "Pesado" }] },
    ],
    summary: (c) =>
      `${c.mode === "todos" ? "todo mundo toca junto" : "X1, quem ganha fica"}, ${c.rounds} ${c.rounds === 1 ? "música" : "músicas"}, ${c.level === "facil" ? "fácil" : c.level === "dificil" ? "pesado" : "médio"}${
        c.playlist === "classicos" ? ", clássicos de Beethoven, Mozart, Grieg e cia." : c.playlist === "minha" ? ", quem comanda escolhe as músicas do próprio aparelho e liga numa caixa de som" : ""
      }`,
  },
  dj: {
    name: "Batalha de DJ",
    piece: "estrela",
    roundsLabel: "Vezes de DJ (cada um)",
    min: 1,
    max: 3,
    noThemes: true,
    seconds: [60, 90, 120],
    secondsLabel: "Tempo de cada set",
    options: [{ key: "mode", label: "Modo", values: [{ value: "batalha", label: "Batalha (todo mundo é DJ)" }, { value: "festa", label: "Festa (só quem comanda é DJ)" }] }],
    summary: (c) =>
      c.mode === "festa"
        ? "quem comanda é o DJ da festa, sem tempo; a turma manda 🔥, 🍅 e pedidos de música e no fim dá a nota"
        : `cada um é DJ ${c.rounds} ${c.rounds === 1 ? "vez" : "vezes"}, ${c.seconds} s de set, a turma reage e dá de 1 a 5 estrelas`,
  },
  digita: { name: "Corrida de digitação", piece: "capsula", roundsLabel: "Corridas", min: 1, max: 10, noThemes: true, summary: (c) => `${c.rounds} ${c.rounds === 1 ? "corrida" : "corridas"}, quem digitar a frase primeiro ganha` },
  "bingo-bola": {
    name: "Bingo da Bola",
    piece: "bolota",
    roundsLabel: "",
    min: 0,
    max: 0,
    noThemes: true,
    seconds: [6, 10, 15],
    secondsLabel: "Tempo para cada jogador",
    summary: (c) => `mesma cartela para todos, ${c.seconds} s por jogador, 3 vidas`,
  },
  "grade-bola": {
    name: "Grade da Bola",
    piece: "tijolo",
    roundsLabel: "Grades",
    min: 1,
    max: 5,
    noThemes: true,
    seconds: [15, 25, 40, 0],
    secondsLabel: "Tempo por jogada",
    summary: (c) => `${c.rounds} ${c.rounds === 1 ? "grade" : "grades"}, Time Amarelo contra Time Azul${c.seconds ? `, ${c.seconds} s por jogada` : ""}`,
  },
  verdade: { name: "Verdade ou desafio", piece: "estrela", roundsLabel: "Vezes de cada um", min: 1, max: 5, summary: (c) => `cada um joga ${c.rounds} ${c.rounds === 1 ? "vez" : "vezes"}, desafio vale o dobro` },
  timinho: {
    name: TIMINHO.name,
    piece: "capsula",
    roundsLabel: "Rodadas",
    min: 1,
    max: 6,
    noThemes: true,
    options: [{ key: "modo", label: "O que jogar", values: [{ value: "convocar", label: "Hora da Convocação" }, { value: "copa", label: "Mata-mata" }] }],
    summary: (c) => c.modo === "copa" ? "mata-mata: cada um monta seu time com as figurinhas da turma, e um enfrenta o outro" : `Hora da Convocação, ${c.rounds} ${c.rounds === 1 ? "rodada" : "rodadas"}, ${c.rounds === 1 ? "uma figurinha" : `${c.rounds} figurinhas`} de cada pessoa. Épocas: ${joinNames(String(c.epocas).split("|"))}`,
  },
};

type Act = { type: string } & Record<string, unknown>;
export type Common = { view: RoomView; room: Room };

export function useCommon({ view, room }: Common) {
  const amHost = view.me === view.hostId;
  const hostName = view.players.find((p) => p.id === view.hostId)?.nickname ?? "quem comanda";
  const offline = new Set(view.players.filter((p) => p.left || !p.online).map((p) => p.id));
  const game = (action: Act, quiet = false) => room.act({ type: "game", action } as never, { quiet });
  return { amHost, hostName, offline, game };
}

/** Rodapé comum: botões de quem comanda ou o aviso de espera, e o "assumir o comando". */
export function Shell({ view, room, phaseKey, children }: Common & { phaseKey: string; children: React.ReactNode }) {
  const { amHost, hostName } = useCommon({ view, room });
  return (
    <>
      <PhaseStage phaseKey={phaseKey}>
        {children}
        <ErrorNote message={room.actionError} />
      </PhaseStage>
      {!amHost && view.players.find((p) => p.id === view.hostId && !p.online) && (
        <button className="btn btn-ghost mt-6" onClick={() => room.act({ type: "claim-host" })}>
          {hostName} está sem sinal. Assumir o comando
        </button>
      )}
    </>
  );
}

export function Status({ players, done, offline, label, me }: { players: Player[]; done: string[]; offline: Set<string>; label: string; me: string }) {
  return (
    <ul className="flex flex-wrap justify-center gap-2" aria-label={label}>
      {players.map((p) => {
        const ok = done.includes(p.id);
        return (
          <li key={p.id} className={`inline-flex items-center gap-1.5 rounded-full border-2 bg-[var(--card)] py-[3px] pr-3 pl-1 font-semibold ${ok ? "border-[var(--color-ok)]" : "border-[var(--line)]"} ${offline.has(p.id) ? "opacity-50" : ""}`}>
            <Piece kind={p.piece} accessory={p.accessory} size={26} />
            {p.id === me ? "Você" : p.name}
            <span className={`font-display text-[13px] font-extrabold ${ok ? "text-[var(--color-ok)]" : "text-[var(--fg-2)]"}`}>{ok ? "pronto" : offline.has(p.id) ? "sem sinal" : "…"}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function EndButtons({ view, room }: Common) {
  const { amHost, hostName } = useCommon({ view, room });
  return amHost ? (
    <div className="mt-2 grid gap-2.5">
      <button className="btn btn-gema" onClick={() => room.act({ type: "back-to-lobby" })}>
        Jogar de novo com a turma
      </button>
      <button className="btn btn-ghost" onClick={() => room.act({ type: "close" })}>
        Encerrar a sala
      </button>
    </div>
  ) : (
    <p className="muted py-2 text-center">Esperando {hostName} decidir a revanche.</p>
  );
}

export function HostNext({ view, room, last, onNext }: Common & { last: boolean; onNext: () => void }) {
  const { amHost, hostName } = useCommon({ view, room });
  return amHost ? (
    <button className="btn btn-gema" onClick={onNext}>
      {last ? "Ver o resultado" : "Próxima"}
    </button>
  ) : (
    <p className="muted py-2 text-center">Esperando {hostName} passar para a próxima.</p>
  );
}

/* ---------- Quem é mais provável? ---------- */

export function ProvavelRoom({ view, room }: Common) {
  const s = view.match!.state as ProvavelView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = (id: string) => s.players.find((p) => p.id === id) ?? ({ id, name: "?", piece: "bolota" } as Player);
  const tally: Record<string, number> = {};
  Object.values(s.votes).forEach((id) => (tally[id] = (tally[id] ?? 0) + 1));
  const total = Math.max(1, Object.values(tally).reduce((a, b) => a + b, 0));

  let body: React.ReactNode;
  if (s.phase === "vote") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Pergunta" />
        <PromptCard tag={themeLabel(s.prompt.theme)} text={s.prompt.text} />
        <p className="muted text-center">{s.myVote ? "Voto registrado. Dá para trocar até todo mundo votar." : "Toque em quem tem mais a cara disso. Vale votar em você."}</p>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Em quem votar">
          {s.players.map((p) => {
            const on = s.myVote === p.id;
            return (
              <button
                key={p.id}
                role="radio"
                aria-checked={on}
                disabled={room.pending}
                onClick={() => game({ type: "vote", targetId: p.id }).then((ok) => ok && play("confirm"))}
                className={`grid justify-items-center gap-1.5 rounded-[22px] border-[2.5px] bg-[var(--card)] p-3.5 transition-transform active:scale-95 ${on ? "border-[var(--color-gema)] shadow-[inset_0_0_0_1.5px_var(--color-gema)]" : "border-[var(--line)]"}`}
              >
                <Piece kind={p.piece} accessory={p.accessory} mood={on ? "wow" : "neutral"} size={50} />
                <b className="truncate">{p.id === view.me ? `${p.name} (você)` : p.name}</b>
              </button>
            );
          })}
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
              <button className="py-2 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => game({ type: "swap" })}>
                Trocar a pergunta
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    const ranked = s.players.filter((p) => tally[p.id]).sort((a, b) => (tally[b.id] ?? 0) - (tally[a.id] ?? 0));
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Pergunta" />
        <p className="muted text-center text-[15px]">{s.prompt.text}</p>
        <div className="grid justify-items-center gap-2 text-center">
          <div className="flex justify-center gap-2">
            {s.winners.map((id) => (
              <motion.div key={id} initial={reduce ? false : { scale: 0.3, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 300, damping: 14 }}>
                <Piece kind={P(id).piece} mood="happy" size={96} alive />
              </motion.div>
            ))}
          </div>
          <h1 className="text-[clamp(28px,8vw,40px)]">{joinNames(s.winners.map((id) => (id === view.me ? "Você" : P(id).name)))}!</h1>
          <p className="font-display text-lg font-extrabold">{s.winners.length > 1 ? "Empate! Levam o título juntos." : "A turma decidiu."}</p>
        </div>
        <ul className="grid gap-2" aria-label="Votos">
          {ranked.map((p) => (
            <li key={p.id} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-[18px] bg-[var(--card)] py-2 pr-4 pl-2">
              <Piece kind={p.piece} accessory={p.accessory} size={34} />
              <div className="grid gap-1">
                <b>{p.name}</b>
                <div className="h-2 overflow-hidden rounded-full bg-[var(--color-noite-3)]">
                  <motion.i className="block h-full rounded-full bg-[var(--color-gema)]" initial={{ width: 0 }} animate={{ width: `${((tally[p.id] ?? 0) / total) * 100}%` }} transition={{ duration: 0.6 }} />
                </div>
                <span className="text-[13px] text-[var(--fg-2)]">votos de {Object.entries(s.votes).filter(([, t]) => t === p.id).map(([v]) => (v === view.me ? "você" : P(v).name)).join(", ")}</span>
              </div>
              <span className="num text-xl">{tally[p.id]}</span>
            </li>
          ))}
        </ul>
        <p className="text-center text-[15px] text-[var(--fg-2)]">{Object.keys(s.gained).length ? `Pensaram igual à turma: ${Object.keys(s.gained).map((id) => (id === view.me ? "você" : P(id).name)).join(", ")} (+1)` : "Ninguém votou com a maioria."}</p>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    const entries = s.players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: s.scores[p.id] ?? 0 }));
    body = (
      <>
        <h1 className="text-center">Os títulos da noite</h1>
        <ul className="grid gap-2.5">
          {s.players
            .filter((p) => (s.titles[p.id] ?? []).length > 0)
            .sort((a, b) => (s.titles[b.id]?.length ?? 0) - (s.titles[a.id]?.length ?? 0))
            .map((p) => (
              <li key={p.id} className="card grid grid-cols-[auto_1fr] gap-3 rounded-[22px] p-4">
                <Piece kind={p.piece} accessory={p.accessory} size={48} mood="happy" />
                <div className="grid gap-1">
                  <b className="font-display text-lg font-black">{p.name}</b>
                  <ul className="grid gap-0.5 text-[15px]">
                    {s.titles[p.id]!.map((t, i) => (
                      <li key={i}>🏅 {t}</li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
        </ul>
        <h2 className="mt-2 text-center">Quem mais conhece a turma</h2>
        <Podium entries={entries} />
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

/* ---------- Eu Nunca ---------- */

export function EuNuncaRoom({ view, room }: Common) {
  const s = view.match!.state as EuNuncaView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  useTone(s.phase === "reveal" ? "noite" : null);
  const did = s.players.filter((p) => s.answers[p.id] === true);
  const never = s.players.filter((p) => s.answers[p.id] === false);

  let body: React.ReactNode;
  if (s.phase === "answer") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Frase" />
        <PromptCard tag={themeLabel(s.prompt.theme)} text={s.prompt.text} />
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Sua resposta">
          {(
            [
              [true, "Já fiz", "🙋"],
              [false, "Nunca fiz", "😇"],
            ] as const
          ).map(([value, label, emoji]) => {
            const on = s.myAnswer === value;
            return (
              <button
                key={label}
                role="radio"
                aria-checked={on}
                disabled={room.pending}
                onClick={() => game({ type: "answer", did: value }).then((ok) => ok && play("confirm"))}
                className={`grid justify-items-center gap-1 rounded-[24px] border-[2.5px] p-5 transition-transform active:scale-95 ${on ? (value ? "border-[var(--color-chiclete-d)] bg-[var(--color-chiclete)] text-[var(--color-tinta)]" : "border-[var(--color-ceu-d)] bg-[var(--color-ceu)] text-[var(--color-tinta)]") : "border-[var(--line)] bg-[var(--card)]"}`}
              >
                <span className="text-[40px] leading-none" aria-hidden="true">
                  {emoji}
                </span>
                <b className="font-display text-xl font-black">{label}</b>
              </button>
            );
          })}
        </div>
        <p className="muted text-center text-[15px]">{s.myAnswer === null ? "Ninguém vê sua resposta até todo mundo responder." : "Resposta registrada. Dá para trocar até a revelação."}</p>
        <Status players={s.players} done={s.answered} offline={offline} label="Quem já respondeu" me={view.me} />
        {amHost && (
          <div className="grid gap-2">
            {s.answered.length > 0 && s.answered.length < s.players.length && (
              <button className="btn btn-ghost" onClick={() => game({ type: "reveal" })}>
                Revelar com quem já respondeu
              </button>
            )}
            {s.answered.length === 0 && (
              <button className="py-2 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => game({ type: "swap" })}>
                Trocar a frase
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    const group = (list: Player[], title: string, tone: string) => (
      <section className={`grid gap-2 rounded-[24px] p-4 ${tone}`}>
        <b className="font-display text-lg font-black">
          {title} ({list.length})
        </b>
        {list.length === 0 ? (
          <span className="text-[15px] opacity-75">Ninguém.</span>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {list.map((p, i) => (
              <motion.li key={p.id} initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.08, type: "spring", stiffness: 320, damping: 18 }} className="inline-flex items-center gap-1.5 rounded-full bg-white/70 py-1 pr-3 pl-1 font-semibold text-[var(--color-tinta)]">
                <Piece kind={p.piece} accessory={p.accessory} size={28} mood={title.startsWith("Já") ? "wow" : "happy"} />
                {p.id === view.me ? "Você" : p.name}
              </motion.li>
            ))}
          </ul>
        )}
      </section>
    );
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Frase" />
        <PromptCard tag={themeLabel(s.prompt.theme)} text={s.prompt.text} />
        <h1 className="text-center text-[clamp(26px,7vw,34px)]">{did.length === 0 ? "Turma santinha!" : did.length === s.players.length ? "Todo mundo já fez!" : `${did.length} ${did.length === 1 ? "pessoa já fez" : "pessoas já fizeram"}`}</h1>
        {group(did, "Já fizeram", "bg-[var(--color-chiclete-t)] text-[var(--color-tinta)]")}
        {group(never, "Nunca fizeram", "bg-[var(--color-ceu-t)] text-[var(--color-tinta)]")}
        <p className="muted text-center text-[15px]">Quem já fez conta a história. A turma tem direito a perguntas.</p>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    const entries = s.players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: s.scores[p.id] ?? 0 }));
    const min = Math.min(...entries.map((e) => e.score));
    const saints = entries.filter((e) => e.score === min);
    body = (
      <>
        <h1 className="text-center">O mais vivido da turma</h1>
        <Podium entries={entries} unit="já fiz" />
        <div className="card grid justify-items-center gap-1 rounded-[22px] p-4 text-center">
          <span className="text-[14px] font-semibold text-[var(--fg-2)]">Prêmio santinho</span>
          <b className="font-display text-xl font-black">😇 {joinNames(saints.map((e) => e.name))}</b>
          <span className="text-[14px] text-[var(--fg-2)]">
            {min === 0 ? "nenhum" : `só ${min}`} “já fiz” na partida inteira
          </span>
        </div>
        <Scoreboard players={s.players} scores={s.scores} unit="" afterPodium />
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

/* ---------- Complete a frase ---------- */

export function CompleteRoom({ view, room }: Common) {
  const s = view.match!.state as CompleteView & Checked;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(true);
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = (id: string) => s.players.find((p) => p.id === id) ?? ({ id, name: "?", piece: "bolota" } as Player);
  const promptHtml = s.prompt.text.split("___");
  const promptCard = (fill?: string) => (
    <div className="rounded-[26px] bg-[var(--color-gema)] p-5 text-[var(--color-tinta)] shadow-[0_6px_0_var(--color-gema-d)]">
      <span className="text-[13.5px] font-bold opacity-75">{themeLabel(s.prompt.theme)}</span>
      <p className="font-display mt-1 text-[clamp(22px,6vw,28px)] leading-snug font-black text-balance">
        {promptHtml.map((part, i) => (
          <span key={i}>
            {part}
            {i < promptHtml.length - 1 && <span className={`border-b-[3px] border-current text-[var(--color-chiclete-d)] ${fill ? "" : "mx-1 inline-block min-w-[3ch] px-1"}`}>{fill ?? " "}</span>}
          </span>
        ))}
      </p>
    </div>
  );

  let body: React.ReactNode;
  if (s.phase === "write") {
    const showForm = editing || !s.myAnswer;
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Frase" />
        {promptCard(s.myAnswer && !showForm ? s.myAnswer : undefined)}
        {showForm ? (
          <form
            className="grid gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim())
                void game({ type: "write", text: text.trim() }).then((ok) => {
                  if (ok) {
                    setEditing(false);
                    play("confirm");
                  }
                });
            }}
          >
            <label className="grid gap-1.5">
              <span className="text-[15px] font-bold">Sua resposta, quanto mais absurda melhor</span>
              <input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} size={1} autoComplete="off" placeholder="Complete a frase" />
            </label>
            <button className="btn btn-gema" disabled={!text.trim() || room.pending}>
              Mandar
            </button>
          </form>
        ) : (
          <button className="justify-self-center text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => setEditing(true)}>
            Trocar minha resposta
          </button>
        )}
        <Status players={s.players} done={s.answered} offline={offline} label="Quem já respondeu" me={view.me} />
        {amHost && (
          <div className="grid gap-2">
            {s.answered.length >= 2 && s.answered.length < s.players.length && (
              <button className="btn btn-ghost" onClick={() => game({ type: "open-vote" })}>
                Abrir a votação com quem já respondeu
              </button>
            )}
            {s.answered.length === 0 && (
              <button className="py-2 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => game({ type: "swap" })}>
                Trocar a frase
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "vote") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Frase" />
        {promptCard()}
        <h1 className="text-center text-[clamp(24px,7vw,32px)]">Qual é a melhor?</h1>
        <ul className="grid gap-2.5" role="radiogroup" aria-label="Respostas">
          {s.ballot.map((b, i) => {
            const on = s.myVote === b.id;
            return (
              <motion.li key={b.id} initial={reduce ? false : { y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.05 }}>
                <button
                  role="radio"
                  aria-checked={on}
                  disabled={b.mine || room.pending}
                  onClick={() => game({ type: "vote", ballotId: b.id }).then((ok) => ok && play("confirm"))}
                  className={`w-full rounded-[20px] border-[2.5px] px-4 py-3.5 text-left text-[17px] font-semibold transition-transform active:scale-[.98] ${on ? "border-[var(--color-gema)] bg-[var(--color-gema-t)] text-[var(--color-tinta)]" : "border-[var(--line)] bg-[var(--card)]"} ${b.mine ? "opacity-55" : ""}`}
                >
                  {b.text}
                  {b.mine && <span className="mt-0.5 block text-[13px] font-normal">sua resposta</span>}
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
    const count = (id: string) => Object.values(s.votes).filter((v) => v === id).length;
    const sorted = [...s.ballot].sort((a, b) => count(b.id) - count(a.id));
    const top = sorted[0] ? count(sorted[0].id) : 0;
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Frase" />
        {sorted[0] && top > 0 && promptCard(sorted[0].text)}
        <ul className="grid gap-2.5" aria-label="Quem escreveu o quê">
          {sorted.map((b, i) => {
            const author = b.author ? P(b.author) : null;
            const n = count(b.id);
            return (
              <motion.li
                key={b.id}
                initial={reduce ? false : { x: -14, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                transition={{ delay: i * 0.12 }}
                className={`grid grid-cols-[auto_1fr_auto] items-center gap-3 rounded-[20px] p-3 ${n === top && top > 0 ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "bg-[var(--card)]"}`}
              >
                {author && <Piece kind={author.piece} size={40} mood={n === top && top > 0 ? "happy" : "neutral"} />}
                <div className="grid min-w-0">
                  <b className="text-[16px] leading-snug">{b.text}</b>
                  <span className="text-[13px] opacity-75">{author ? (author.id === view.me ? "você" : author.name) : ""}</span>
                </div>
                <span className="flex items-center gap-2.5">
                  <span className="grid justify-items-center leading-none">
                    <span className="num text-xl leading-none">{n}</span>
                    <span className="text-[13px] opacity-75">{n === 1 ? "voto" : "votos"}</span>
                  </span>
                  <Clap view={view} room={room} id={b.id} text={b.text} mine={b.author === view.me} />
                </span>
              </motion.li>
            );
          })}
        </ul>
        <CheckFoot view={view} room={room} />
      </>
    );
  } else {
    const entries = s.players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: s.scores[p.id] ?? 0 }));
    body = (
      <>
        <h1 className="text-center">Quem fez a turma rir</h1>
        <Podium entries={entries} unit="votos" />
        <Scoreboard players={s.players} scores={s.scores} unit="" afterPodium />
        <BestAnswers top={s.top} players={s.players} me={view.me} />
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

/* ---------- É sexo ou não é? ---------- */

const VERDICT = {
  sexo: { label: "É SEXO", emoji: "🔥", bg: "var(--color-chiclete)", shadow: "var(--color-chiclete-d)" },
  nao: { label: "NÃO É", emoji: "🧊", bg: "var(--color-ceu)", shadow: "var(--color-ceu-d)" },
  empate: { label: "POLÊMICA", emoji: "🤔", bg: "var(--color-gema)", shadow: "var(--color-gema-d)" },
} as const;

export function SexoRoom({ view, room }: Common) {
  const s = view.match!.state as SexoView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  useTone(s.phase === "reveal" ? "noite" : null);
  const P = (id: string) => s.players.find((p) => p.id === id) ?? ({ id, name: "?", piece: "bolota" } as Player);
  const yes = s.players.filter((p) => s.votes[p.id] === true);
  const no = s.players.filter((p) => s.votes[p.id] === false);
  const total = Math.max(1, yes.length + no.length);
  const itemCard = (
    <div className="grid justify-items-center gap-2 rounded-[28px] bg-[var(--card)] px-5 py-7 text-center shadow-[inset_0_0_0_2.5px_var(--line)]">
      <span className="text-[13.5px] font-bold text-[var(--fg-2)]">{themeLabel(s.item.theme)}</span>
      <p className="font-display text-[clamp(28px,8.5vw,42px)] leading-[1.08] font-black text-balance">{s.item.text}</p>
      <span className="font-display text-lg font-extrabold text-[var(--color-chiclete-d)]">é sexo ou não é?</span>
    </div>
  );

  let body: React.ReactNode;
  if (s.phase === "vote") {
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Julgamento" />
        {itemCard}
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Seu voto">
          {(
            [
              [true, "É sexo", "🔥", "chiclete"],
              [false, "Não é", "🧊", "ceu"],
            ] as const
          ).map(([value, label, emoji, color]) => {
            const on = s.myVote === value;
            return (
              <motion.button
                key={label}
                role="radio"
                aria-checked={on}
                disabled={room.pending}
                whileTap={reduce ? undefined : { scale: 0.92, rotate: value ? -3 : 3 }}
                onClick={() => game({ type: "vote", yes: value }).then((ok) => ok && play("confirm"))}
                className="grid justify-items-center gap-1 rounded-[26px] border-[3px] p-5"
                style={{
                  background: on ? `var(--color-${color})` : "var(--card)",
                  borderColor: on ? `var(--color-${color}-d)` : "var(--line)",
                  boxShadow: on ? `0 5px 0 var(--color-${color}-d)` : "none",
                  color: on ? "var(--color-tinta)" : undefined,
                }}
              >
                <span className="text-[44px] leading-none" aria-hidden="true">
                  {emoji}
                </span>
                <b className="font-display text-[22px] font-black">{label}</b>
              </motion.button>
            );
          })}
        </div>
        <p className="muted text-center text-[15px]">{s.myVote === null ? "Ninguém vê seu voto até todo mundo votar." : "Voto registrado. Dá para mudar de ideia até a revelação."}</p>
        <Status players={s.players} done={s.voted} offline={offline} label="Quem já votou" me={view.me} />
        {amHost && (
          <div className="grid gap-2">
            {s.voted.length > 0 && s.voted.length < s.players.length && (
              <button className="btn btn-ghost" onClick={() => game({ type: "reveal" })}>
                Revelar com quem já votou
              </button>
            )}
            {s.voted.length === 0 && (
              <button className="py-2 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => game({ type: "swap" })}>
                Pular esta
              </button>
            )}
          </div>
        )}
      </>
    );
  } else if (s.phase === "reveal" && s.verdict) {
    const v = VERDICT[s.verdict];
    const pctYes = Math.round((yes.length / total) * 100);
    const group = (list: Player[], title: string) => (
      <div className="grid content-start gap-1.5">
        <b className="text-[14px]">{title}</b>
        {list.length === 0 ? (
          <span className="text-[14px] text-[var(--fg-2)]">Ninguém</span>
        ) : (
          list.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1.5 text-[15px] font-semibold">
              <Piece kind={p.piece} size={24} accessory={p.accessory} mood={s.gained[p.id] ? "happy" : "sus"} />
              {p.id === view.me ? "Você" : p.name}
            </span>
          ))
        )}
      </div>
    );
    body = (
      <>
        <Progress round={s.round} total={s.config.rounds} label="Julgamento" />
        <p className="text-center font-display text-[clamp(22px,6vw,28px)] leading-tight font-black text-balance">{s.item.text}</p>
        <motion.div
          initial={reduce ? false : { scale: 2.4, rotate: -18, opacity: 0 }}
          animate={{ scale: 1, rotate: -4, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 13 }}
          className="justify-self-center rounded-[22px] px-7 py-4 text-center text-[var(--color-tinta)]"
          style={{ background: v.bg, boxShadow: `0 6px 0 ${v.shadow}` }}
          role="status"
        >
          <span className="font-display block text-[clamp(34px,11vw,52px)] leading-none font-black tracking-tight">
            {v.label} {v.emoji}
          </span>
        </motion.div>
        <div className="grid gap-1.5">
          <div className="flex h-5 overflow-hidden rounded-full bg-[var(--color-ceu)]" aria-hidden="true">
            <motion.div className="h-full bg-[var(--color-chiclete)]" initial={{ width: "50%" }} animate={{ width: `${pctYes}%` }} transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }} />
          </div>
          <div className="flex justify-between text-[14px] font-bold">
            <span>🔥 {pctYes}% é sexo</span>
            <span>{100 - pctYes}% não é 🧊</span>
          </div>
        </div>
        <div className="card grid grid-cols-2 gap-3 rounded-[22px] p-4">
          {group(yes, "🔥 Acharam sexo")}
          {group(no, "🧊 Acharam que não")}
        </div>
        <p className="text-center text-[15px] text-[var(--fg-2)]">
          {s.verdict === "empate" ? "Empate: a turma está rachada. Ninguém pontua, mas a discussão está liberada." : `Sintonia com a turma: ${Object.keys(s.gained).map((id) => (id === view.me ? "você" : P(id).name)).join(", ")} (+1)`}
        </p>
        <HostNext view={view} room={room} last={s.round >= s.config.rounds} onNext={() => game({ type: "next" }).then((ok) => ok && play(s.round >= s.config.rounds ? "win" : "tap"))} />
      </>
    );
  } else {
    const hall = s.judged.filter((j) => j.verdict === "sexo").sort((a, b) => b.pct - a.pct);
    const not = s.judged.filter((j) => j.verdict !== "sexo");
    const entries = s.players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: s.scores[p.id] ?? 0 }));
    body = (
      <>
        <h1 className="text-center">Hall do Sexo 🔥</h1>
        {hall.length === 0 ? (
          <p className="muted text-center">A turma não aprovou nada. Exigentes!</p>
        ) : (
          <ol className="grid gap-2">
            {hall.map((j, i) => (
              <motion.li key={j.text} initial={reduce ? false : { x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.08 }} className="flex items-center justify-between gap-3 rounded-[18px] bg-[var(--color-chiclete)] px-4 py-3 text-[var(--color-tinta)]">
                <b className="text-[16px] leading-snug">{j.text}</b>
                <span className="font-display shrink-0 font-black">{j.pct}%</span>
              </motion.li>
            ))}
          </ol>
        )}
        {not.length > 0 && (
          <details className="card rounded-[20px] p-4">
            <summary className="cursor-pointer font-bold">Não é sexo, nem de longe ({not.length})</summary>
            <ul className="mt-2 grid gap-1 text-[15px]">
              {not.map((j) => (
                <li key={j.text}>
                  {j.verdict === "empate" ? "🤔" : "🧊"} {j.text} <span className="text-[var(--fg-2)]">({j.pct}% achou que sim)</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        <h2 className="mt-2 text-center">Quem tem mais sintonia com a turma</h2>
        <Podium entries={entries} />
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

export function ExtraRoom({ view, room }: Common) {
  const g = view.match!.game as ExtraGame;
  if (g === "respostas") return <RespostasRoom view={view} room={room} />;
  if (g === "sexo") return <SexoRoom view={view} room={room} />;
  if (g === "timinho") return <TiminhoRoom view={view} room={room} />;
  if (g === "stop") {
    // Letra nova (ou trocada) começa com os campos vazios.
    const { round, letter } = view.match!.state as { round: number; letter: string };
    return <StopRoom key={`${round}${letter}`} view={view} room={room} />;
  }
  if (g === "quem-disse") return <QuemDisseRoom key={(view.match!.state as { round: number }).round} view={view} room={room} />;
  if (g === "dicionario") return <DicionarioRoom key={(view.match!.state as { round: number }).round} view={view} room={room} />;
  if (g === "termometro") return <TermometroRoom view={view} room={room} />;
  if (g === "emoji") return <EmojiRoom key={(view.match!.state as { round: number }).round} view={view} room={room} />;
  if (g === "bomba") return <BombaRoom view={view} room={room} />;
  if (g === "fakefato") return <FakeFatoRoom view={view} room={room} />;
  if (g === "pensa") return <PensaRoom key={(view.match!.state as { round: number }).round} view={view} room={room} />;
  if (g === "tabu") return <TabuRoom view={view} room={room} />;
  if (g === "verdade") return <VerdadeRoom view={view} room={room} />;
  if (g === "truco") return <TrucoRoom view={view} room={room} />;
  if (g === "guitarra") return <GuitarraRoom view={view} room={room} />;
  if (g === "digita") return <DigitaRoom view={view} room={room} />;
  if (g === "dj") return <DjBattleRoom view={view} room={room} />;
  if (g === "bingo-bola") return <BingoRoom view={view} room={room} />;
  if (g === "grade-bola") return <GradeRoom view={view} room={room} />;
  if (g === "concordo") return <ConcordoRoom key={(view.match!.state as { round: number }).round} view={view} room={room} />;
  if (g === "desenha") return <DesenhaRoom view={view} room={room} />;
  if (g === "telefone") return <TelefoneRoom view={view} room={room} />;
  if (g === "provavel") return <ProvavelRoom view={view} room={room} />;
  if (g === "eu-nunca") return <EuNuncaRoom view={view} room={room} />;
  return <CompleteRoom key={(view.match!.state as CompleteView).round} view={view} room={room} />;
}
