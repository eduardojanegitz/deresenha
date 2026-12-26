"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { COPA_FOLGA_MS, MONTAR_MS, type CopaView } from "@/engine/timinho-copa";
import { narrarConfronto } from "@/engine/timinho-narracao";
import { ChaveInteira, Escudo, PalcoCampeao, proximoJogo, ultimoResultado } from "@/games/timinho/Copa";
import { Confronto } from "@/games/timinho/Partida";
import { useIgual } from "@/games/timinho/useIgual";
import type { TvView } from "@/rooms/room";
import { useSound } from "@/ui/sound";
import { TvPiece } from "./tvUi";

type Tela = { s: CopaView; view: TvView; serverNow: () => number };

/** O mata-mata no telão: quem falta montar, a chave inteira, o jogo grande e o campeão. */
export function CopaTv({ s, view, serverNow }: Tela) {
  if (s.phase === "jogo") return <JogoTv key={s.atual!.chave} s={s} view={view} serverNow={serverNow} />;
  if (s.phase === "chave") return <ChaveTv s={s} />;
  if (s.phase === "end") return <CampeaoTv s={s} />;
  return (
    <div className="grid h-full content-center justify-items-center gap-[1.6em] text-center">
      <h1 className="!text-[5.6em] leading-none">Montem seus times</h1>
      {view.deadline && <Relogio fim={view.deadline - COPA_FOLGA_MS} serverNow={serverNow} />}
      <p className="text-[1.7em]">Cinco amigos em cada time. Depois, um enfrenta o outro aqui.</p>
      <ul className="flex flex-wrap justify-center gap-x-[1.6em] gap-y-[.8em]">
        {s.players.map((p) => {
          const ok = s.prontos.includes(p.id);
          return (
            <li key={p.id} className="grid w-[6.8em] content-start justify-items-center gap-[.2em]">
              <TvPiece kind={p.piece} accessory={p.accessory} size={4.6} mood={ok ? "happy" : "neutral"} dim={!ok} />
              <b className="max-w-full text-[1.25em] leading-tight [overflow-wrap:anywhere]">{p.name}</b>
              <span className={`text-[1.05em] font-bold ${ok ? "text-[var(--color-menta)]" : "text-[var(--fg-2)]"}`}>{ok ? "pronto" : "montando"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Dois minutos não cabem na bolinha do relógio comum. */
function Relogio({ fim, serverNow }: { fim: number; serverNow: () => number }) {
  const [l, setL] = useState(MONTAR_MS / 1000);
  useEffect(() => {
    const mede = () => setL(Math.min(MONTAR_MS / 1000, Math.max(0, Math.ceil((fim - serverNow()) / 1000))));
    mede();
    const id = window.setInterval(mede, 250);
    return () => window.clearInterval(id);
  }, [fim, serverNow]);
  return (
    <b role="timer" className={`num rounded-full px-[.5em] py-[.12em] text-[4.6em] leading-none ${l <= 10 ? "bg-[var(--color-erro)] text-white" : "bg-[var(--card)]"}`}>
      {Math.floor(l / 60)}:{String(l % 60).padStart(2, "0")}
    </b>
  );
}

function ChaveTv({ s }: { s: CopaView }) {
  const { play } = useSound();
  const antes = ultimoResultado(s);
  const agora = proximoJogo(s);
  useEffect(() => play(antes ? "reveal" : "start"), [antes, play]);
  return (
    <div className="grid h-full content-center gap-[1.2em]">
      <div className="grid gap-[.3em] text-center">
        <h1 className="!text-[3.2em] leading-none text-balance">{antes ? `${antes.quem.nome} passou` : "A chave está pronta"}</h1>
        {agora && (
          <p className="text-[1.7em] text-[var(--fg-2)]">
            Agora: {agora.a.nome} contra {agora.b.nome}
          </p>
        )}
      </div>
      <ChaveInteira s={s} />
    </div>
  );
}

function JogoTv({ s, view, serverNow }: Tela) {
  const a = useIgual(s.atual!);
  const roteiro = useMemo(() => narrarConfronto(a.semente, a.jogo, a.casa, a.fora), [a.semente, a.jogo, a.casa, a.fora]);
  return (
    <div className="grid h-full place-items-center">
      <Confronto jogo={a.jogo} roteiro={roteiro} casa={a.casa} fora={a.fora} semente={a.semente} veloz={a.veloz} resta={view.deadline ? view.deadline - serverNow() : 60_000} />
    </div>
  );
}

function CampeaoTv({ s }: { s: CopaView }) {
  const reduce = !!useReducedMotion();
  const { play } = useSound();
  useEffect(() => play("win"), [play]);
  const { lado } = s.campeao!;
  const final = s.rodadas.at(-1)![0]!;
  return (
    <div className="tv-cols grid h-full grid-cols-[auto_minmax(0,34em)] items-center justify-center gap-[5em]">
      <div className="w-[calc((100dvh-10em)*.8)] max-w-full">
        <PalcoCampeao s={s} />
      </div>
      <motion.div className="grid justify-items-start gap-[1.2em]" initial={reduce ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 14, delay: 0.3 }}>
        <Escudo lado={lado} players={s.players} tam={9} mood="happy" />
        <h1 className="!text-[4.6em] leading-[1.02] text-balance [overflow-wrap:anywhere]">{lado.nome} é campeão</h1>
        <p className="text-[1.8em]">
          Final: {final.a.nome} {final.placar!.nos} a {final.placar!.eles} {final.b.nome}
          {final.placar!.penaltis && ` (${final.placar!.penaltis[0]} a ${final.placar!.penaltis[1]} nos pênaltis)`}
        </p>
      </motion.div>
    </div>
  );
}
