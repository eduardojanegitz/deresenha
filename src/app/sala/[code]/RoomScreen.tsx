"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { themeLabel } from "@/content/library";
import { joinNames, PIECE_KINDS, type Player } from "@/engine/core";
import { guessersOf } from "@/engine/nota";
import { EndPhase, RevealPhase } from "@/games/nota/NotaGame";
import { usePip, useStartAlert } from "@/rooms/alerts";
import { useRoom } from "@/rooms/client";
import { autoRunning, type RoomMatchView, type RoomView } from "@/rooms/room";
import { AutoLobby, AutoNext, AutoPlaying } from "./Automatico";
import { InfiltradoRoom } from "./InfiltradoRoom";
import { Lobby } from "./Lobby";
import { Treino, TreinoProvider, useTreino } from "./TiminhoTreino";
import { useLigarTurma } from "./TurmaDaSala";
import { CodeTiles, LeaveSheet } from "./roomParts";
import { LimiteRoom } from "./LimiteRoom";
import { MentiraRoom } from "./MentiraRoom";
import { BolsaClock, BolsaHost } from "./Bolsa";
import { Missions } from "./Missions";
import { QuemRoom } from "./QuemRoom";
import { PenaltyCard, Reactions } from "./RoomExtras";
import { ExtraRoom } from "./ExtraRooms";
import { isExtraGame } from "@/rooms/extra";
import { PipButton, PipPlaceholder, SoundTapBanner, useEmbedMode } from "./RoomAlerts";
import { PrefereRoom } from "./PrefereRoom";
import { QuizRoom } from "./QuizRoom";

import { ErrorNote, NumberPad, PhaseStage, Progress, PromptCard, Scoreboard, useTone, Who } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { PlayerCard } from "../PlayerCard";
import { setErrorGame } from "@/usage/client";
import { loadProfile, saveProfile, type Profile } from "@/rooms/profile";

/** As telas do telão só descem para quem chega no meio de uma partida. */
const Plateia = dynamic(() => import("./Plateia").then((m) => m.Plateia));

export type Room = ReturnType<typeof useRoom>;

/** `embed`: a sala aberta dentro da janelinha flutuante (sem barra do topo, sem novo botão de janelinha). */
/** Jogos que ganham mais largura no computador. */
const WIDE: Record<string, string> = { respostas: "lg:max-w-[1120px]", truco: "lg:max-w-[1180px]", guitarra: "lg:max-w-[1180px]", dj: "lg:max-w-[1240px]", digita: "lg:max-w-[960px]", stop: "lg:max-w-[860px]", "bingo-bola": "lg:max-w-[1080px]", "grade-bola": "lg:max-w-[1080px]", timinho: "lg:max-w-[960px]" };

export function RoomScreen({ code, embed = false }: { code: string; embed?: boolean }) {
  const pip = usePip(code);
  // Com a sala na janelinha, a aba principal sai da sala (para não ficarem dois celulares virtuais).
  if (pip.isOpen) return <PipPlaceholder code={code} onBack={pip.close} />;
  return <RoomInner code={code} embed={embed} pip={pip} />;
}

function RoomInner({ code, embed, pip }: { code: string; embed: boolean; pip: ReturnType<typeof usePip> }) {
  const room = useRoom(code);
  const { creds, view, fatal, conn } = room;
  const { play } = useSound();
  useStartAlert(view, play);
  const needsTap = useEmbedMode(embed);
  const playing = view?.match?.game;
  useEffect(() => {
    setErrorGame(playing);
    return () => setErrorGame(null);
  }, [playing]);
  const treino = useTreino(view);
  useLigarTurma(view, room);

  if (fatal) return <Gone code={code} message={fatal.message} />;
  if (creds === undefined) return <Loading />;
  if (creds === null) return <JoinForm code={code} room={room} />;
  if (!view && conn === "paused") return <Gone code={code} message="As salas estão fora do ar por enquanto. Esta página volta sozinha quando elas voltarem." />;
  if (!view) return <Loading text={conn === "reconnecting" ? "Reconectando à sala…" : "Entrando na sala…"} />;
  if (view.status === "closed") return <Gone code={code} message="Quem comandava encerrou esta sala." closed />;

  const inLobby = view.status === "lobby" || (!view.match && !view.watch);
  const running = view.status === "lobby" && autoRunning(view.auto);
  // Criando figurinha ou montando o time do Timinho, a tela é toda do jogo: as reações saem da frente.
  const timinho = view.status === "playing" && view.match?.game === "timinho" ? (view.match.state as { phase: string; modo?: string }) : null;
  const criando = !view.watch && (timinho?.phase === "criar" || timinho?.phase === "montar");
  const docked = criando || treino.aberto || (inLobby && (!running || (view.auto?.stage === "review" && view.me === view.hostId)));

  return (
    <BolsaHost view={view} room={room} embed={embed}>
    {/* Truco e Duelo de guitarra usam a tela toda no computador; a Corrida de digitação, quase. */}
    <div
      className={`mx-auto px-4 pt-1 max-w-[560px] ${docked ? "pb-2" : "pb-16"} ${treino.aberto || timinho?.modo === "copa" ? "lg:max-w-[1240px]" : inLobby && !running ? "lg:max-w-[1080px]" : view.watch ? "lg:max-w-[1100px]" : view.status === "playing" ? (WIDE[view.match?.game ?? ""] ?? "") : ""}`}
      // Com o botão principal preso embaixo, reações e missão sobem para não ficar em cima dele.
      style={docked ? ({ "--dock": "80px" } as React.CSSProperties) : undefined}
    >
      {needsTap && <SoundTapBanner />}
      <ConnectionBanner conn={conn} />
      <TreinoProvider value={treino.abrir}>
      {view.status === "ended" && view.auto?.stage === "result" && <AutoNext view={view} room={room} />}
      {treino.aberto ? (
        <Treino baralho={treino.baralho} sair={treino.fechar} />
      ) : view.status === "lobby" && autoRunning(view.auto) ? (
        <AutoRoom view={view} room={room} />
      ) : view.watch ? (
        <Plateia view={view} room={room} />
      ) : view.status === "lobby" || !view.match ? (
        <Lobby view={view} room={room} />
      ) : view.match.game === "nota" ? (
        <NotaRoom view={view} room={room} />
      ) : view.match.game === "quiz" ? (
        <QuizRoom view={view} room={room} />
      ) : view.match.game === "voce-prefere" ? (
        <PrefereRoom view={view} room={room} />
      ) : view.match.game === "limite" ? (
        <LimiteRoom view={view} room={room} />
      ) : view.match.game === "mentira" ? (
        <MentiraRoom view={view} room={room} />
      ) : isExtraGame(view.match.game) ? (
        <ExtraRoom view={view} room={room} />
      ) : view.match.game === "quem-sou-eu" ? (
        <QuemRoom view={view} room={room} />
      ) : (
        <InfiltradoRoom view={view} room={room} />
      )}
      </TreinoProvider>
      {view.status === "playing" && !view.watch && !criando && <Arrivals view={view} />}
      {view.status === "ended" && <PenaltyCard view={view} room={room} />}
      {view.status === "playing" && view.auto?.stage === "play" && <AutoPlaying view={view} room={room} />}
      {!embed && !treino.aberto && <PipButton supported={pip.supported} onOpen={pip.open} error={pip.error} />}
      <Missions view={view} room={room} />
      <BolsaClock view={view} room={room} />
      {!criando && !treino.aberto && <Reactions view={view} room={room} />}
    </div>
    </BolsaHost>
  );
}

/** Quem joga fica sabendo quem acabou de chegar. */
function Arrivals({ view }: { view: RoomView }) {
  const names = view.players.filter((p) => p.watching && !p.left).map((p) => p.nickname);
  if (names.length === 0) return null;
  return (
    <p className="mt-6 text-center text-[15px] text-[var(--fg-2)] [overflow-wrap:anywhere]" role="status">
      <b>{joinNames(names)}</b> {names.length === 1 ? "chegou agora, está assistindo e joga" : "chegaram agora, estão assistindo e jogam"} a próxima.
    </p>
  );
}

/** Lobby da noite no automático, com a mesma folha de saída do lobby comum. */
function AutoRoom({ view, room }: { view: RoomView; room: Room }) {
  const [leaving, setLeaving] = useState(false);
  return (
    <>
      <AutoLobby view={view} room={room} onLeave={() => setLeaving(true)} />
      <LeaveSheet open={leaving} onClose={() => setLeaving(false)} room={room} amHost={view.me === view.hostId} />
    </>
  );
}

/* ---------- estados de borda ---------- */

function Loading({ text = "Carregando…" }: { text?: string }) {
  return (
    <div className="grid min-h-[50vh] place-items-center" role="status">
      <div className="grid justify-items-center gap-3">
        <Piece kind="meialua" mood="neutral" size={64} alive className="animate-[hop_1.2s_ease-in-out_infinite]" />
        <p className="muted">{text}</p>
      </div>
    </div>
  );
}

function Gone({ code, message, closed = false }: { code: string; message: string; closed?: boolean }) {
  return (
    <div className="mx-auto grid max-w-[480px] justify-items-center gap-5 px-4 pt-10 pb-16 text-center">
      <Piece kind={closed ? "meialua" : "pino"} mood={closed ? "sad" : "sus"} size={100} />
      <h1>{closed ? "Sala encerrada" : `Sala ${code}`}</h1>
      <p className="muted max-w-[34ch]">{message}</p>
      <div className="grid w-full gap-2.5">
        <Link href="/sala" className="btn">
          Criar ou entrar em outra sala
        </Link>
        <Link href="/jogos" className="btn btn-ghost">
          Jogar num celular só
        </Link>
      </div>
    </div>
  );
}

function ConnectionBanner({ conn }: { conn: Room["conn"] }) {
  return (
    <AnimatePresence>
      {(conn === "reconnecting" || conn === "paused") && (
        <motion.div
          role="status"
          className="sticky top-[64px] z-10 mb-3 flex items-center gap-2.5 rounded-2xl bg-[var(--color-aviso)] px-4 py-2.5 text-[15px] font-semibold text-[var(--color-tinta)]"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
        >
          <span className="size-2.5 animate-pulse rounded-full bg-[var(--color-tinta)]" aria-hidden="true" />
          {conn === "paused" ? "As salas saíram do ar. A partida continua daqui quando voltarem." : "Sem conexão. Reconectando…"}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------- entrar ---------- */

function JoinForm({ code, room }: { code: string; room: Room }) {
  const [saved] = useState(loadProfile);
  const [me, setMe] = useState<Profile>(() => saved ?? { nickname: "", piece: PIECE_KINDS[Math.floor(Math.random() * PIECE_KINDS.length)]!, accessory: null });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me.nickname.trim()) return setErr("Escolha um apelido para os outros te reconhecerem.");
    setBusy(true);
    const problem = await room.enter(me.nickname, me.piece, me.accessory);
    if (!problem) saveProfile(me);
    setBusy(false);
    setErr(problem);
  };
  return (
    <form onSubmit={submit} className="mx-auto grid max-w-[480px] gap-5 px-4 pt-4 pb-16" noValidate>
      <div className="grid justify-items-center gap-2 text-center">
        <span className="muted">Entrando na sala</span>
        <CodeTiles code={code} />
      </div>
      {/* Quem já tem apelido guardado não precisa do teclado abrindo na cara. */}
      <PlayerCard value={me} onChange={(p) => (setMe(p), setErr(null))} error={err} autoFocus={!saved} />
      <button className="btn btn-gema" type="submit" disabled={busy}>
        {busy ? "Entrando…" : "Entrar na sala"}
      </button>
    </form>
  );
}

/* ---------- cronômetro controlado pelo servidor ---------- */

/** `folga`: a tela zera esse tanto antes do prazo, para o celular ainda mandar o que estava na mão. */
export function useDeadline(view: RoomView, room: Room, folga = 0, quieto = false) {
  const [left, setLeft] = useState<number | null>(null);
  const sent = useRef<number | null>(null);
  const { play } = useSound();
  useEffect(() => {
    if (!view.deadline) {
      setLeft(null);
      return;
    }
    const deadline = view.deadline;
    const amHost = view.me === view.hostId;
    let lastSec = -1;
    const id = window.setInterval(() => {
      const ms = deadline - room.serverNow();
      const sec = Math.max(0, Math.ceil((ms - folga) / 1000));
      setLeft(sec);
      if (!quieto && sec !== lastSec && sec <= 5 && sec > 0) play("tick");
      lastSec = sec;
      // Quando o prazo passa, avisa o servidor. Quem comanda avisa na hora; os outros, um pouco
      // depois, caso quem comanda esteja sem sinal. O servidor confere o horário de verdade.
      const grace = amHost ? 300 : 2500;
      if (ms < -grace && sent.current !== deadline) {
        sent.current = deadline;
        room.act({ type: "time-up" }, { quiet: true });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [view.deadline, view.me, view.hostId, room, play, folga, quieto]);
  return left;
}

export function DeadlineRing({ left, total }: { left: number; total: number }) {
  const C = 2 * Math.PI * 44;
  const low = left <= 5 && left > 0;
  return (
    <div className="relative mx-auto grid size-[110px] place-items-center" role="timer" aria-label={left ? `${left} segundos` : "Tempo esgotado"}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r="44" fill="none" strokeWidth="9" stroke="var(--line)" />
        <circle cx="50" cy="50" r="44" fill="none" strokeWidth="9" strokeLinecap="round" stroke={low ? "var(--color-erro)" : "var(--color-feltro)"} strokeDasharray={C} strokeDashoffset={C * (1 - left / total)} style={{ transition: "stroke-dashoffset .25s linear" }} />
      </svg>
      <span className={`num text-[34px] ${low ? "text-[var(--color-erro)]" : ""}`} aria-hidden="true">
        {left || "0"}
      </span>
    </div>
  );
}

/* ---------- partida: Jogo da Nota em salas ---------- */

function NotaRoom({ view, room }: { view: RoomView; room: Room }) {
  const mv = view.match as Extract<RoomMatchView, { game: "nota" }>;
  const s = mv.state;
  const amHost = view.me === view.hostId;
  const hostName = view.players.find((p) => p.id === view.hostId)?.nickname ?? "quem comanda";
  const P = (id: string) => s.players.find((p) => p.id === id) ?? ({ id, name: "?", piece: "bolota" } as Player);
  const teller = s.tellerId ? P(s.tellerId) : null;
  const iAmTeller = s.tellerId === view.me;
  const secreta = s.config.mode === "secreta";
  const left = useDeadline(view, room);
  const offline = view.players.filter((p) => p.left || !p.online).map((p) => p.id);
  const { play } = useSound();
  useTone(s.phase === "reveal" || (s.phase === "answer" && iAmTeller) ? "noite" : null);
  const prevPhase = useRef(s.phase);
  useEffect(() => {
    if (prevPhase.current !== s.phase && s.phase === "answer") play("start");
    prevPhase.current = s.phase;
  }, [s.phase, play]);
  const waitHost = <p className="muted py-2 text-center">Esperando {hostName}.</p>;
  const game = (a: Parameters<Room["act"]>[0] extends infer A ? (A extends { type: "game"; action: infer G } ? G : never) : never, quiet = false) => room.act({ type: "game", action: a }, { quiet });

  let body: React.ReactNode;
  switch (s.phase) {
    case "intro":
      body = (
        <>
          <Progress round={s.round} total={s.config.rounds} />
          <PromptCard tag={`${secreta ? "Tema" : "Situação"}: ${themeLabel(s.prompt.theme)}`} text={s.prompt.text} flip />
          {secreta && teller && <Who player={teller} mood="sus" caption={iAmTeller ? "Nesta rodada, quem pensa é você" : "Quem pensa nesta rodada"} />}
          {amHost ? (
            <div className="grid gap-1.5">
              <button className="btn" disabled={room.pending} onClick={() => game({ type: "begin-round" })}>
                Começar a rodada
              </button>
              <button className="py-2.5 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => game({ type: "swap-prompt" })}>
                Trocar o {secreta ? "tema" : "situação"}
              </button>
            </div>
          ) : (
            waitHost
          )}
        </>
      );
      break;

    case "answer":
      body = iAmTeller ? (
        <div className="grid justify-items-center gap-5 text-center">
          <h1 className="text-[clamp(26px,7vw,36px)]">Sua nota secreta</h1>
          <motion.div
            className="num grid aspect-[5/6] w-[min(60vw,220px)] place-items-center rounded-[28px] bg-[var(--color-gema)] text-[clamp(110px,32vw,150px)] text-[var(--color-tinta)] shadow-[0_6px_0_var(--color-gema-d)]"
            initial={{ rotateY: 180, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
          >
            {s.secret}
          </motion.div>
          <p className="max-w-[30ch]">
            Tema: <b>{s.prompt.text}</b>. Diga em voz alta algo que, pra você, vale exatamente essa nota. Só você vê este número.
          </p>
          {left !== null && <DeadlineRing left={left} total={s.config.timerSec} />}
          <div className="w-full">
            <button className="btn btn-gema" disabled={room.pending} onClick={() => game({ type: "answered" })}>
              Já falei
            </button>
          </div>
        </div>
      ) : (
        <>
          <Progress round={s.round} total={s.config.rounds} />
          <PromptCard tag={`Tema: ${themeLabel(s.prompt.theme)}`} text={s.prompt.text} />
          {teller && <Who player={teller} mood="sus" caption="Pensando numa resposta" />}
          <p className="muted">Escute com atenção. Quando {teller?.name} terminar, você chuta a nota no seu celular.</p>
          {left !== null && <DeadlineRing left={left} total={s.config.timerSec} />}
          {amHost && (
            <button className="btn btn-ghost" onClick={() => game({ type: "answered" })}>
              {teller?.name} já falou
            </button>
          )}
        </>
      );
      break;

    case "guess": {
      const ids = guessersOf(s);
      const mine = s.guesses[view.me];
      const iGuess = ids.includes(view.me);
      body = (
        <>
          <Progress round={s.round} total={s.config.rounds} />
          <div className="card grid gap-1.5 rounded-[28px] px-5 py-[18px]">
            <span className="text-sm font-bold text-[var(--fg-2)]">{secreta && teller ? `${teller.name} falou sobre` : "Situação"}</span>
            <p className="font-display text-[clamp(21px,5.4vw,26px)] leading-tight font-black">{s.prompt.text}</p>
          </div>
          {left !== null && <DeadlineRing left={left} total={s.config.timerSec} />}
          {iGuess ? (
            <>
              <h1 className="text-[clamp(24px,6.4vw,32px)]">{secreta ? "Qual era a nota?" : "Qual a sua nota?"}</h1>
              <NumberPad value={mine} onPick={(n) => game({ type: "guess", value: n }, true).then((ok) => ok && play("confirm"))} label={secreta ? "Seu palpite" : "Sua nota"} />
              <p className="muted text-[15px]" role="status">
                {mine === undefined ? "Ninguém vê sua resposta antes da revelação." : `Você escolheu ${mine}. Dá para mudar até todo mundo responder.`}
              </p>
            </>
          ) : (
            <div className="flex items-center gap-3.5">
              <Piece kind="meialua" mood="wow" size={56} alive />
              <h1 className="text-[clamp(22px,6vw,28px)]">A turma está chutando a sua nota</h1>
            </div>
          )}
          <ul className="flex flex-wrap gap-2" aria-label="Quem já respondeu">
            {ids.map((id) => {
              const done = mv.answered.includes(id);
              return (
                <motion.li key={id} layout animate={done ? { scale: [1, 1.1, 1] } : {}} className={`inline-flex items-center gap-1.5 rounded-full border-2 bg-[var(--card)] py-[3px] pr-3 pl-1 font-semibold ${done ? "border-[var(--color-ok)]" : "border-[var(--line)]"} ${offline.includes(id) ? "opacity-50" : ""}`}>
                  <Piece kind={P(id).piece} size={28} />
                  {P(id).name}
                  <span className={`font-display text-[13px] font-extrabold ${done ? "text-[var(--color-ok)]" : "text-[var(--fg-2)]"}`}>{done ? "pronto" : offline.includes(id) ? "sem sinal" : "…"}</span>
                </motion.li>
              );
            })}
          </ul>
          {amHost && (
            <button className="btn btn-ghost" disabled={mv.answered.length === 0} onClick={() => game({ type: "close-guesses" })}>
              Revelar com quem já respondeu
            </button>
          )}
        </>
      );
      break;
    }

    case "reveal":
      body = <RevealPhase s={s} P={P} canAdvance={amHost} onNext={() => game(secreta ? { type: "show-score" } : { type: "next" })} />;
      break;

    case "score":
      body = (
        <>
          <Progress round={s.round} total={s.config.rounds} />
          <h1>Placar</h1>
          <Scoreboard players={s.players} scores={s.scores} />
          {amHost ? (
            <button className={`btn ${s.round >= s.config.rounds ? "btn-gema" : ""}`} onClick={() => game({ type: "next" }).then((ok) => ok && s.round >= s.config.rounds && play("win"))}>
              {s.round >= s.config.rounds ? "Ver resultado" : "Próxima rodada"}
            </button>
          ) : (
            waitHost
          )}
        </>
      );
      break;

    case "end":
      body = (
        <EndPhase
          s={s}
          actions={
            amHost ? (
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
            )
          }
        />
      );
      break;
  }

  return (
    <>
      <PhaseStage phaseKey={`${s.round}-${s.phase}`}>
        {body}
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
