"use client";

import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BOLSA_ABOUT, BOLSA_GENERAL, type BolsaTemplate } from "@/content/bolsa";
import { BOLSA_MIN, BOLSA_START, DEADLINE_MAX_MS, DEADLINE_MIN_MS } from "@/engine/bolsa";
import { Gangorra } from "@/games/bolsa/Gangorra";
import { ridersOf, useUnseen, waitsForMe, type BolsaMesa, type Modelo, type Quem } from "@/games/bolsa/mesa";
import { Pregao, Wallet, type BolsaPick } from "@/games/bolsa/Pregao";
import { countLive, hottest, plain } from "@/games/bolsa/util";
import { valeFor } from "@/games/bolsa/Vale";
import { autoRunning, type RoomView } from "@/rooms/room";
import { ErrorNote } from "@/ui/play";
import { BolsaResultCard, CloseBolsa } from "./BolsaExtras";
import { BolsaButton, BolsaDoorContext, GameMoved, NextBet, useBolsaDoor } from "./BolsaNoJogo";
import type { Room } from "./RoomScreen";

/* ---------- a mesa do pregão, montada com a sala ---------- */

type Bolsa = NonNullable<RoomView["bolsa"]>;
/** Conta da Bolsa para a pessoa da sala. */
export const whoInRoom = (view: RoomView): Quem => (conta) => {
  const p = conta ? view.players.find((x) => x.id === view.bolsa?.people[conta]) : undefined;
  return p && { name: p.nickname, piece: p.piece, accessory: p.accessory ?? null };
};

const minutes = (m: number, label: string) => ({ id: String(m), label, at: (now: number) => now + m * 60_000 });
const PRAZOS = [minutes(15, "15 min"), minutes(30, "30 min"), minutes(60, "1 hora"), minutes(120, "2 horas"), minutes(180, "3 horas")];
const models = (list: readonly BolsaTemplate[]): Modelo[] => list.map((m) => ({ id: m.id, text: m.text, prazo: String(m.minutes) }));
const [ABOUT, GENERAL] = [models(BOLSA_ABOUT), models(BOLSA_GENERAL)];

function mesaDaSala(view: RoomView, b: Bolsa, room: Room, who: Quem): BolsaMesa {
  return {
    b,
    who,
    serverNow: room.serverNow,
    pending: room.pending,
    error: room.actionError,
    act: (action, opts) => room.act({ type: "bolsa", action }, opts),
    slow: false,
    novo: {
      blocked: null,
      alvos: view.players.filter((p) => !p.left && p.id !== view.me).map((p) => ({ id: p.id, name: p.nickname, piece: p.piece })),
      absent: true,
      about: ABOUT,
      general: GENERAL,
      prazos: PRAZOS,
      prazo: "60",
      custom: {
        label: "Escolher a hora",
        aria: "Hora em que as apostas fecham",
        type: "time",
        missing: "Escolha a hora em que as apostas fecham.",
        at: (value, now) => {
          const [h, m] = value.split(":").map(Number);
          if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return null;
          const at = new Date(now);
          at.setHours(h, m, 0, 0);
          // Meia-noite e meia, escolhida às onze da noite, é amanhã.
          if (at.getTime() <= now) at.setDate(at.getDate() + 1);
          return at.getTime();
        },
      },
      check: (at, now) =>
        at - now < DEADLINE_MIN_MS ? "Está muito em cima. Escolha uma hora mais para a frente." : at - now > DEADLINE_MAX_MS ? "O prazo vai até 6 horas. Escolha uma hora mais perto." : null,
      send: ({ text, closesAt, alvo }, opts) => room.act({ type: "bolsa", action: { type: "create", text, closesAt, target: alvo && ("id" in alvo ? { playerId: alvo.id } : alvo) } }, opts),
    },
  };
}

/**
 * Avisa o servidor quando um prazo da Bolsa passa. Fica ligado a noite toda, também durante os
 * jogos. Quem comanda avisa na hora; os outros, depois, caso quem comanda esteja sem sinal.
 */
export function BolsaClock({ view, room }: { view: RoomView; room: Room }) {
  const at = view.bolsa?.nextTick ?? null;
  const amHost = view.me === view.hostId;
  const live = useRef(room);
  live.current = room;
  useEffect(() => {
    if (at === null) return;
    const grace = amHost ? 250 : 2200 + Math.random() * 1800;
    let sent = 0;
    const id = window.setInterval(() => {
      if (live.current.serverNow() < at + grace || Date.now() - sent < 5000) return;
      sent = Date.now();
      live.current.act({ type: "bolsa", action: { type: "tick" } }, { quiet: true });
    }, 400);
    return () => window.clearInterval(id);
  }, [at, amHost]);
  return null;
}

/* ---------- lobby ---------- */

/** O convite para abrir a Bolsa, dentro da folha dos extras. */
export function BolsaInvite({ view, room, onDone }: { view: RoomView; room: Room; onDone: () => void }) {
  const people = view.players.filter((p) => !p.left).length;
  return (
    <div className="grid gap-4">
      <p>Cada um ganha {plain(BOLSA_START)} resenhas, um dinheiro de mentira. Alguém pergunta “Léo vai chegar atrasado?” e a turma aposta no Vai ou no Não vai.</p>
      <p className="text-[var(--color-tinta-2)]">Fica aberta a noite toda, no meio dos outros jogos. Resenha não se compra nem se troca por nada.</p>
      <ErrorNote message={room.actionError} />
      <button className="btn btn-gema" disabled={people < BOLSA_MIN || room.pending} onClick={async () => (await room.act({ type: "bolsa", action: { type: "start" } })) && onDone()}>
        {people < BOLSA_MIN ? `Precisa de ${BOLSA_MIN} pessoas na sala` : "Abrir a Bolsa"}
      </button>
    </div>
  );
}

/**
 * O pregão mora na sala, por cima de qualquer tela: abre pelo cartão do lobby, pelo convite da
 * próxima partida ou pelo botão do topo, e não some quando a tela de baixo troca.
 */
export function BolsaHost({ view, room, embed, children }: { view: RoomView; room: Room; embed: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState<{ pick: BolsaPick } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const b = view.bolsa;
  const news = useUnseen(view.code, b?.palpites ?? []);
  const who = useMemo(() => whoInRoom(view), [view]);
  const playing = view.status === "playing";
  // Começou a partida: todo mundo volta para o jogo. Reabrir é com cada um.
  useEffect(() => {
    if (playing) setOpen(null);
  }, [playing]);
  const door = {
    open: (pick: BolsaPick = null) => setOpen({ pick }),
    results: news.unseen.filter((p) => p.phase === "resolvido").length,
    // Palpite parado esperando a turma dizer o que aconteceu.
    waiting: !!b?.palpites.some(waitsForMe),
  };
  const inLobby = view.status === "lobby" && !autoRunning(view.auto);
  return (
    <BolsaDoorContext.Provider value={door}>
      {b?.me && !inLobby && <BolsaButton b={b} embed={embed} />}
      {children}
      <AnimatePresence>{open && b && <Pregao key="pregao" mesa={mesaDaSala(view, b, room, who)} news={news} first={open.pick} onClose={close} playing={playing} top={<GameMoved view={view} onBack={close} />} />}</AnimatePresence>
    </BolsaDoorContext.Provider>
  );
}

export function BolsaCard({ view, room }: { view: RoomView; room: Room }) {
  const { open, results, waiting } = useBolsaDoor();
  const b = view.bolsa;
  if (!b) return view.bolsaResult ? <BolsaResultCard view={view} room={room} /> : null;
  const hot = hottest(b.palpites);
  const running = countLive(b.palpites);
  const vale = valeFor(b);
  return (
      <section data-tone="noite" className="grid gap-3 overflow-hidden rounded-[28px] bg-[var(--bg)] px-5 pt-5 pb-5 text-[var(--fg)]" aria-label="Bolsa da Resenha">
        <div className="flex items-start justify-between gap-3">
          <h2>Bolsa da Resenha</h2>
          {results === 0 && <Wallet value={b.balance} />}
        </div>
        <Gangorra chance={hot?.chance ?? 50} riders={hot ? ridersOf(hot, b, whoInRoom(view)) : []} still label={!!hot} />
        <p className="text-center leading-snug font-semibold text-balance [overflow-wrap:anywhere]">{hot ? hot.text : running ? "Tem palpite rolando sobre você." : "Pregão aberto. Falta o primeiro palpite."}</p>
        <button className="btn btn-gema" onClick={() => open()}>
          {results > 0 ? "Ver o resultado" : waiting ? "Contar o que aconteceu" : vale && vale.conta !== b.me ? vale.label : running ? "Entrar no pregão" : "Criar um palpite"}
        </button>
        {results === 0 && <NextBet view={view} room={room} />}
        {view.me === view.hostId && <CloseBolsa b={b} room={room} />}
      </section>
  );
}
