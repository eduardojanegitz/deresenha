"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { AVISO_VETO, type CartaVista } from "@/engine/timinho";
import { AVALIAR_MS, CRIAR_MS, FOLGA_MS, type ConvView } from "@/engine/timinho-convocacao";
import type { CopaView } from "@/engine/timinho-copa";
import { Figurinha, RARIDADE_NOME } from "@/games/timinho/Figurinha";
import { SOM_RARIDADE, SONS } from "@/games/timinho/sons";
import "@/games/timinho/convocacao.css";
import type { TvView } from "@/rooms/room";
import { useSound } from "@/ui/sound";
import { CopaTv } from "./CopaTv";
import { TvClock, TvPiece } from "./tvUi";

export function TiminhoTv({ s, view, serverNow }: { s: ConvView | CopaView; view: TvView; serverNow: () => number }) {
  return "modo" in s ? <CopaTv s={s} view={view} serverNow={serverNow} /> : <ConvocacaoTv s={s} view={view} serverNow={serverNow} />;
}

/** Hora da Convocação no telão: quem falta criar, a figurinha da vez em tamanho de cartaz e a nota da turma. */
function ConvocacaoTv({ s, view, serverNow }: { s: ConvView; view: TvView; serverNow: () => number }) {
  const relogio = (total: number) => view.deadline && <TvClock end={view.deadline - FOLGA_MS} total={total / 1000} serverNow={serverNow} />;
  if (s.phase === "mostrar" || s.phase === "nota") return <Cartaz key={`${s.round}-${s.vez}`} s={s} relogio={s.phase === "mostrar" ? relogio(AVALIAR_MS) : null} />;
  if (s.phase === "end") return <Vitrine s={s} />;
  const criando = s.phase === "criar";
  return (
    <div className="grid h-full content-center justify-items-center gap-[1.6em] text-center">
      <p className="text-[1.5em] font-bold text-[var(--fg-2)]">
        Rodada {s.round} de {s.config.rounds}
      </p>
      <h1 className="!text-[5.6em] leading-none">Hora da Convocação</h1>
      {criando ? relogio(CRIAR_MS) : <p className="-rotate-1 rounded-[.8em] bg-[var(--color-gema)] px-[1em] py-[.5em] font-display text-[2.6em] leading-none font-black text-[var(--color-tinta)] shadow-[0_.18em_0_var(--color-gema-d)]">Só vale se a pessoa também for rir.</p>}
      <p className="text-[1.7em]">{criando ? "Cada celular tem alguém da turma para convocar." : "Você recebe alguém da turma e uma época. São 60 segundos para criar a figurinha."}</p>
      <Turma s={s} />
    </div>
  );
}

/** Quem já terminou pula de alegria; quem falta fica pensando. */
function Turma({ s }: { s: ConvView }) {
  const lista = s.esperados.length ? s.players.filter((p) => s.esperados.includes(p.id)) : s.players;
  return (
    <ul className="flex flex-wrap justify-center gap-x-[1.6em] gap-y-[.8em]">
      {lista.map((p) => {
        const ok = s.prontos.includes(p.id);
        return (
          <li key={p.id} className="grid w-[6.4em] justify-items-center gap-[.2em]">
            <TvPiece kind={p.piece} accessory={p.accessory} size={4.4} mood={ok ? "happy" : "neutral"} dim={s.esperados.length > 0 && !ok} />
            <b className="max-w-full truncate text-[1.25em]">{p.name}</b>
            {s.esperados.length > 0 && <span className={`text-[1.05em] font-bold ${ok ? "text-[var(--color-menta)]" : "text-[var(--fg-2)]"}`}>{ok ? "pronto" : "pensando"}</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** As cinco melhores lado a lado, a mais bem avaliada no meio. */
function Vitrine({ s }: { s: ConvView }) {
  const reduce = !!useReducedMotion();
  const top = s.baralho?.cartas.slice(0, 5) ?? [];
  const ordem = [3, 1, 0, 2, 4].flatMap((i) => (top[i] ? [{ c: top[i], i }] : []));
  return (
    <div className="grid h-full content-center justify-items-center gap-[1.8em] text-center">
      <div className="grid gap-[.5em]">
        <h1 className="!text-[4.2em] leading-none">{s.falta.pronto ? "O baralho está pronto" : "Baralho a caminho"}</h1>
        <p className="text-[1.7em] text-[var(--fg-2)]">
          {s.quantas} {s.quantas === 1 ? "figurinha convocada" : "figurinhas convocadas"}. {s.quantas > 5 ? "Estas são as cinco melhores." : ""}
        </p>
      </div>
      <ul className="tv-fan flex items-center justify-center">
        {ordem.map(({ c, i }, k) => (
          <motion.li key={c.id} layout={!reduce} style={{ width: `${i === 0 ? 17.5 : i < 3 ? 14.5 : 12.5}em`, marginLeft: k ? "-.6em" : 0, zIndex: 5 - i }} initial={reduce ? false : { y: 160, opacity: 0, rotate: 0 }} animate={{ y: 0, opacity: 1, rotate: (k - (ordem.length - 1) / 2) * 3 }} transition={{ type: "spring", stiffness: 240, damping: 17, delay: 0.2 + (5 - i) * 0.22 }}>
            <Figurinha carta={c} />
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

const VETADA: CartaVista = { id: "veto", vetada: true, nome: "", piece: "tijolo", cor: null, apelido: "", frase: "", epoca: "", acessorios: [], raridade: null, atributos: null, poder: null };

function Cartaz({ s, relogio }: { s: ConvView; relogio: React.ReactNode }) {
  const reduce = !!useReducedMotion();
  const { play } = useSound();
  const [virada, setVirada] = useState(reduce);
  const carta = s.carta ?? VETADA;
  const nota = s.phase === "nota";
  useEffect(() => {
    const id = window.setTimeout(() => {
      setVirada(true);
      play(SONS.pula);
    }, 500);
    return () => window.clearTimeout(id);
  }, [play]);
  const som = s.vetada ? "poxa" : carta.raridade;
  useEffect(() => {
    if (nota) play(som === "poxa" ? SONS.poxa : som ? SOM_RARIDADE[som] : SONS.cai);
  }, [nota, som, play]);
  return (
    <div className="tv-cols grid h-full grid-cols-[auto_minmax(0,1fr)] items-center justify-center gap-[4.5em]">
      <div className="relative">
        {carta.raridade === "lenda" && <div className="lenda-luz pointer-events-none absolute -inset-[30%]" />}
        <motion.div key={s.phase} className="conv-carta relative mx-auto w-[27em] max-w-full" initial={reduce ? false : nota ? { scale: 0.85, rotate: 4 } : { y: -200, rotate: -9, opacity: 0 }} animate={{ y: 0, scale: 1, rotate: -1.5, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: nota ? 11 : 18 }}>
          <Figurinha carta={carta} virada={virada} />
        </motion.div>
      </div>
      <div className="grid justify-items-start gap-[1.3em]">
        <p className="text-[1.5em] font-bold text-[var(--fg-2)]">
          Figurinha {s.vez} de {s.de}
        </p>
        {nota ? (
          s.vetada ? (
            <h1 className="!text-[4em] text-balance">{AVISO_VETO}</h1>
          ) : (
            <>
              <h1 className="!text-[3.4em]">{carta.raridade ? RARIDADE_NOME[carta.raridade] : "Convocação feita"}</h1>
              <motion.b className="num block rounded-[.22em] bg-[var(--color-gema)] px-[.3em] py-[.1em] text-[10em] leading-none text-[var(--color-tinta)] shadow-[0_.07em_0_var(--color-gema-d)]" initial={reduce ? false : { scale: 2, rotate: 14, opacity: 0 }} animate={{ scale: 1, rotate: -3, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 15, delay: 0.2 }}>
                {s.nota?.toLocaleString("pt-BR")}
              </motion.b>
              <p className="text-[1.6em]">Nota da turma</p>
            </>
          )
        ) : (
          <>
            <div className="flex items-center gap-[1.2em]">
              <h1 className="!text-[3.4em] text-balance">Que nota a turma dá?</h1>
              {relogio}
            </div>
            <div className="[&_ul]:justify-start">
              <Turma s={s} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
