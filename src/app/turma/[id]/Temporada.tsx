"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { joinNames } from "@/engine/core";
import type { Champion, SeasonResult } from "@/engine/turma";
import { FullScreen } from "@/games/bolsa/FullScreen";
import { Coin } from "@/games/bolsa/Moedas";
import { mentions, Podio } from "@/games/bolsa/Podio";
import { plain } from "@/games/bolsa/util";
import type { TurmaScreenView } from "@/turma/client";
import { monthName } from "@/turma/prazos";
import { useSound } from "@/ui/sound";

/* ---------- mesada ---------- */

/** De onde cada moeda cai e quanto demora. Fixo, para a chuva ser sempre a mesma. */
const RAIN = [6, 19, 31, 44, 55, 67, 78, 90].map((left, i) => ({ left, delay: ((i * 5) % 8) * 0.09, turn: i % 2 ? 40 : -40 }));

/** As resenhas de toda segunda. `rain`: as moedas caem, só quando a mesada é o momento da visita. */
export function Mesada({ count, total, rain }: { count: number; total: number; rain: boolean }) {
  const reduce = useReducedMotion();
  const { play } = useSound();
  const sound = useRef(play);
  sound.current = play;
  const [falls] = useState(rain);
  useEffect(() => {
    if (!falls || reduce) return;
    const ids = [250, 480, 700].map((ms) => window.setTimeout(() => sound.current("coin"), ms));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [falls, reduce]);
  return (
    <section className="relative flex min-h-[76px] items-center gap-3.5 overflow-hidden rounded-[22px] bg-[var(--card)] px-4 py-3" aria-label="Mesada da semana">
      {falls && !reduce && (
        <span className="pointer-events-none absolute inset-0" aria-hidden="true">
          {RAIN.map((c) => (
            <motion.span key={c.left} className="absolute top-0 size-6" style={{ left: `${c.left}%` }} initial={{ y: -40, rotate: 0 }} animate={{ y: 150, rotate: c.turn }} transition={{ duration: 0.95, delay: 0.2 + c.delay, ease: [0.5, 0, 0.9, 0.6] }}>
              <Coin />
            </motion.span>
          ))}
        </span>
      )}
      <motion.span className="relative size-12 shrink-0" initial={falls && !reduce ? { scale: 0.6 } : false} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 12, delay: 0.75 }}>
        <Coin />
      </motion.span>
      <span className="relative min-w-0 flex-1 leading-tight">
        <b className="font-display block text-[21px] font-black">{count === 1 ? "Caiu a mesada!" : `Caíram ${count} mesadas!`}</b>
        <span className="text-[15px]">Toda segunda, igual para a turma toda.</span>
      </span>
      <b className="num relative shrink-0 text-[24px]">+{plain(total)}</b>
    </section>
  );
}

/* ---------- pódio ---------- */

export function SeasonPodium({ r, view, onClose }: { r: SeasonResult; view: TurmaScreenView; onClose: () => void }) {
  const { play } = useSound();
  const sound = useRef(play);
  sound.current = play;
  useEffect(() => sound.current("win"), []);
  // Quem saiu depois continua no pódio, sem nome: a conta vem vazia e pode se repetir.
  const rows = r.rows.map((x, i) => ({ id: x.conta || `saiu-${i}`, name: x.name, piece: r.people[x.conta]?.piece ?? ("bolota" as const), accessory: r.people[x.conta]?.accessory ?? null, score: x.balance }));
  const crowned = view.people.filter((p) => view.crowned.includes(p.id));
  const mine = crowned.some((p) => p.id === view.me);
  const now = monthName(view.season.key);
  const alone = crowned.length === 1;
  return (
    <FullScreen label={`Pódio de ${monthName(r.key)}`} onClose={onClose}>
      <div className="my-auto grid gap-6 py-6">
        <h1 className="text-center text-balance">Fim da temporada de {monthName(r.key)}</h1>
        <Podio rows={rows} said={mentions(r)} pieceOf={(conta) => r.people[conta]?.piece} me={view.me} />
        <p className="text-center text-balance text-[var(--fg-2)]">
          {crowned.length === 0 ? "" : mine && alone ? `A coroa é sua até o fim de ${now}. ` : `${joinNames(crowned.map((p) => p.nickname))} ${alone ? "usa" : "usam"} a coroa até o fim de ${now}. `}
          Agora todo mundo recomeça igual.
        </p>
        <button className="btn btn-gema" onClick={onClose}>
          Entrar em {now}
        </button>
      </div>
    </FullScreen>
  );
}

/* ---------- galeria ---------- */

const shortMonth = (key: string) => `${monthName(key).slice(0, 3)} ${key.slice(0, 4)}`;
const winnersText = (c: Champion) => (c.winners.length > 3 ? `${c.winners.slice(0, 2).map((w) => w.name).join(", ")} e mais ${c.winners.length - 2}` : joinNames(c.winners.map((w) => w.name)));

/** Uma prateleira com a peça de cada campeão. Tocar numa delas conta como foi aquele mês. */
export function Gallery({ list, podiumKey, onPodium }: { list: Champion[]; /** O mês cujo pódio ainda está guardado. */ podiumKey: string | null; onPodium: () => void }) {
  const newest = [...list].reverse();
  const [key, setKey] = useState<string | null>(null);
  const on = newest.find((c) => c.key === key) ?? newest[0];
  if (!on) return null;
  return (
    <section className="grid gap-3" aria-labelledby="galeria">
      <h2 id="galeria">Galeria de campeões</h2>
      <div className="-mx-4 overflow-x-auto px-4 pt-2 [scrollbar-width:none]">
        <div className="flex w-max min-w-full" role="group" aria-label="Campeões, do mais novo para o mais antigo">
          {newest.map((c) => (
            <button key={c.key} aria-pressed={c === on} aria-label={`${monthName(c.key)} de ${c.key.slice(0, 4)}: ${winnersText(c)}`} className="grid w-[92px] shrink-0 content-end justify-items-center" onClick={() => setKey(c.key)}>
              <span className="flex h-[68px] items-end justify-center">
                {c.winners.slice(0, 3).map((w, i) => (
                  <Piece key={i} kind={w.piece} accessory="coroa" mood={c === on ? "happy" : "neutral"} size={c.winners.length > 1 ? 34 : 54} />
                ))}
              </span>
              {/* A tábua. Encostadas, viram uma prateleira só. */}
              <span className="h-3 w-full bg-[var(--color-gema)]" style={{ boxShadow: "0 5px 0 var(--color-gema-d)" }} />
              <span className={`mt-3 rounded-full px-2.5 py-1 text-[14px] font-semibold ${c === on ? "bg-white text-[var(--color-tinta)]" : "text-[var(--fg-2)]"}`}>{shortMonth(c.key)}</span>
            </button>
          ))}
          <span className="mt-[68px] h-3 flex-1 bg-[var(--color-gema)]" style={{ boxShadow: "0 5px 0 var(--color-gema-d)" }} />
        </div>
      </div>
      <p className="leading-snug [overflow-wrap:anywhere]" role="status">
        <b>{winnersText(on)}</b> {on.winners.length > 1 ? "empataram" : "ganhou"} com {plain(on.balance)} resenhas.
        {on.zebra && ` A maior zebra foi de ${on.zebra.name}: “${on.zebra.text}”, quando só ${Math.max(1, Math.round(on.zebra.chance))}% acreditavam.`}
      </p>
      {on.key === podiumKey && (
        <button className="min-h-11 justify-self-start font-semibold underline underline-offset-4" onClick={onPodium}>
          Ver o pódio de {monthName(on.key)}
        </button>
      )}
    </section>
  );
}
