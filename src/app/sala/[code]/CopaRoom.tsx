"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef } from "react";
import { VAGAS } from "@/engine/timinho";
import { COPA_FOLGA_MS, type CopaView } from "@/engine/timinho-copa";
import { narrarConfronto } from "@/engine/timinho-narracao";
import { Campinho } from "@/games/timinho/Campinho";
import { ChaveLista, PalcoCampeao, proximoJogo, ultimoResultado } from "@/games/timinho/Copa";
import { Montagem } from "@/games/timinho/Montagem";
import { Confronto } from "@/games/timinho/Partida";
import { useIgual } from "@/games/timinho/useIgual";
import { useMontagem } from "@/games/timinho/useMontagem";
import { ErrorNote, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { Shell, Status, useCommon, type Common } from "./ExtraRooms";
import { useDeadline } from "./RoomScreen";
import { useBaralho } from "./TiminhoRoom";

/* Mata-mata do Timinho no celular (motor em src/engine/timinho-copa.ts). O telão mostra o mesmo jogo. */

type Tela = Common & { s: CopaView };

export function CopaRoom({ view, room }: Common) {
  const s = view.match!.state as CopaView;
  useTone(s.phase === "montar" ? null : "noite");
  // Só a montagem tem tique-taque: nos jogos quem marca o tempo é o juiz.
  const left = useDeadline(view, room, s.phase === "montar" ? COPA_FOLGA_MS : 0, s.phase !== "montar");
  const chave = s.phase === "jogo" ? s.atual!.chave : s.phase === "chave" ? `chave-${s.rodadas.flat().filter((c) => c.placar).length}` : s.phase;
  if (s.phase === "montar") return s.sorteio ? <Montar view={view} room={room} s={s} left={left} /> : <Espera view={view} room={room} s={s} left={left} />;
  if (s.phase === "end") return <Fim view={view} room={room} s={s} />;
  return (
    <Shell view={view} room={room} phaseKey={chave}>
      {s.phase === "chave" ? <Chave view={view} room={room} s={s} left={left} /> : <Jogo view={view} room={room} s={s} />}
    </Shell>
  );
}

const Segue = ({ view, room, children }: Common & { children: React.ReactNode }) => {
  const { amHost, game } = useCommon({ view, room });
  return !amHost ? null : (
    <button className="min-h-11 justify-self-center px-3 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" disabled={room.pending} onClick={() => game({ type: "seguir" })}>
      {children}
    </button>
  );
};

const tempo = (l: number) => `${Math.floor(l / 60)}:${String(l % 60).padStart(2, "0")}`;
function Relogio({ left, titulo }: { left: number | null; titulo: string }) {
  const l = Math.min(120, left ?? 120);
  return (
    <div className="flex items-center justify-between gap-3 pt-3 pb-1">
      <h1 className="!text-[22px]">{titulo}</h1>
      <span role="timer" aria-label={`${l} segundos`} className={`num rounded-full bg-[var(--card)] px-4 py-1.5 text-[26px] leading-none shadow-[0_3px_0_var(--line)] ${l <= 10 ? "text-[var(--color-erro)]" : ""}`}>
        {tempo(l)}
      </span>
    </div>
  );
}

/* ---------- montar ---------- */

function Montar({ view, room, s, left }: Tela & { left: number | null }) {
  const { game } = useCommon({ view, room });
  const { v, agir, jogadas } = useMontagem(s.sorteio!.foto, s.sorteio!.semente);
  const enviar = useRef((_: boolean) => Promise.resolve(false));
  enviar.current = (parcial) => game({ type: "time", jogadas: jogadas.current, ...(parcial && { parcial }) }, true);
  const pronto = !!v?.completo;
  const acabou = left === 0;
  useEffect(() => {
    if (!pronto && !acabou) return;
    let vivo = true;
    let id = 0;
    const tenta = async () => {
      const ok = await enviar.current(!pronto);
      if (!ok && vivo) id = window.setTimeout(tenta, 600);
    };
    // Time fechado: um instante para a festa. Tempo esgotado: cada um num momento, para não chegar tudo junto.
    id = window.setTimeout(tenta, pronto ? 1500 : Math.random() * 900);
    return () => {
      vivo = false;
      window.clearTimeout(id);
    };
  }, [pronto, acabou]);
  return (
    <>
      <Relogio left={left} titulo="Monte seu time" />
      <Montagem v={v} agir={agir} modoFixo>
        {() => <p className="text-center font-semibold">Mandando para a chave…</p>}
      </Montagem>
      <ErrorNote message={room.actionError} />
    </>
  );
}

function Espera({ view, room, s, left }: Tela & { left: number | null }) {
  const { offline } = useCommon({ view, room });
  const time = VAGAS.map((vaga, i) => ({ vaga, carta: s.meuTime?.[i] ?? null }));
  return (
    <Shell view={view} room={room} phaseKey="espera">
      <Relogio left={left} titulo={s.meuTime ? "Time na chave" : "A turma está montando"} />
      {s.meuTime ? (
        <div className="mx-auto w-full max-w-[min(100%,54dvh)]">
          <Campinho time={time} alvo={false} reacao={null} onVaga={nada} refVaga={nada} />
        </div>
      ) : (
        <p className="py-6 text-center text-[17px]">Você assiste a este mata-mata e entra no próximo.</p>
      )}
      <Status players={s.players.filter((p) => s.esperados.includes(p.id))} done={s.prontos} offline={offline} label="Quem já fechou o time" me={view.me} />
      <Segue view={view} room={room}>
        Fechar com quem já montou
      </Segue>
    </Shell>
  );
}
const nada = () => {};

/* ---------- a chave e os jogos ---------- */

function Chave({ view, room, s, left }: Tela & { left: number | null }) {
  const { play } = useSound();
  const antes = ultimoResultado(s);
  const agora = proximoJogo(s);
  const meu = agora && (agora.a.dono === view.me || agora.b.dono === view.me);
  useEffect(() => play(antes ? "reveal" : "start"), [antes, play]);
  return (
    <>
      <div className="grid gap-1.5 pt-2 text-center">
        <h1 className="text-[clamp(28px,8vw,42px)] leading-[1.05] text-balance [overflow-wrap:anywhere]">{antes ? `${antes.quem.dono === view.me ? "Seu time" : antes.quem.nome} passou` : "A chave está pronta"}</h1>
        <p className="text-[17px]">{meu ? <b>Agora é o seu time. Capricha na torcida.</b> : `Próximo jogo em ${Math.max(1, left ?? 5)}…`}</p>
      </div>
      <ChaveLista s={s} me={view.me} />
      <Segue view={view} room={room}>
        Começar o jogo já
      </Segue>
    </>
  );
}

function Jogo({ view, room, s }: Tela) {
  const a = useIgual(s.atual!);
  const roteiro = useMemo(() => narrarConfronto(a.semente, a.jogo, a.casa, a.fora), [a.semente, a.jogo, a.casa, a.fora]);
  // O roteiro não recomeça quando a sala manda novidade: só a chave do jogo troca a partida.
  const resta = view.deadline ? view.deadline - room.serverNow() : 60_000;
  return (
    <div className="grid gap-3">
      <Confronto key={a.chave} jogo={a.jogo} roteiro={roteiro} casa={a.casa} fora={a.fora} semente={a.semente} veloz={a.veloz} resta={resta} />
      <Segue view={view} room={room}>
        Pular este jogo
      </Segue>
    </div>
  );
}

/* ---------- campeão ---------- */

function Fim({ view, room, s }: Tela) {
  const { amHost, hostName } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = !!useReducedMotion();
  const { album, ampliada } = useBaralho({ b: s.baralho ?? VAZIO, view, room });
  useEffect(() => play("win"), [play]);
  const { lado } = s.campeao!;
  const sou = lado.dono === view.me;
  return (
    <>
      <Shell view={view} room={room} phaseKey="end">
        <motion.div className="grid gap-1 pt-2 text-center" initial={reduce ? false : { scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 320, damping: 15 }}>
          <h1 className="text-[clamp(32px,9vw,52px)] leading-[1.02] text-balance [overflow-wrap:anywhere]">{sou ? "Você é campeão" : `${lado.nome} é campeão`}</h1>
          <p className="text-[17px]">{lado.dono ? "A caneca muda de casa." : "Um time inventado levou a caneca. Isso não pode ficar assim."}</p>
        </motion.div>
        <div className="mx-auto w-[min(100%,calc(46dvh*.8))]">
          <PalcoCampeao s={s} />
        </div>
        {amHost ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button className="btn btn-gema" disabled={room.pending} onClick={() => room.act({ type: "rematch" })}>
              Outro mata-mata
            </button>
            <button className="btn btn-ghost" disabled={room.pending} onClick={() => room.act({ type: "back-to-lobby" })}>
              Voltar ao lobby
            </button>
          </div>
        ) : (
          <p className="muted text-center">Esperando {hostName} decidir a revanche.</p>
        )}
        <ChaveLista s={s} me={view.me} />
        <p className="text-center text-[15px] text-[var(--fg-2)]">Cada fase vencida vale um ponto no placar da noite.</p>
        {s.baralho && (
          <section className="grid gap-3">
            <h2>Figurinhas da turma</h2>
            {s.baralho.minhas.length > 0 && <p className="text-[15px] text-[var(--fg-2)]">As marcadas com “Você” são suas. Abra e toque em Apagar se não gostou.</p>}
            {album}
          </section>
        )}
      </Shell>
      {s.baralho && ampliada}
    </>
  );
}
const VAZIO = { cartas: [], minhas: [], donos: {}, falta: { figurinhas: 0, amigos: 0, paraIdeal: 0, pronto: false } };
