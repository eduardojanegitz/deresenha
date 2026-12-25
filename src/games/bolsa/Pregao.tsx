"use client";

import { useCallback, useEffect, useState } from "react";
import { Piece } from "@/brand/Piece";
import type { PalpiteView } from "@/engine/bolsa";
import { IconX } from "@/ui/Icons";
import { CreateSheet } from "./Create";
import { FullScreen } from "./FullScreen";
import { Gangorra } from "./Gangorra";
import { markOf, netOf, ridersOf, useNow, type BolsaMesa, type Novidades, type Quem } from "./mesa";
import { Coin } from "./Moedas";
import { Resolucao } from "./Resolucao";
import { Trade } from "./Trade";
import { countLive, featured, hottest, mostMoved, onAir, plain, resenhas, SIDE_UI } from "./util";
import { ValeBar } from "./Vale";

/** Qual palpite mostrar ao abrir: um deles, o grupo da próxima partida ou o mais quente. */
export type BolsaPick = number | "next" | null;

export function Wallet({ value }: { value: number }) {
  return (
    <span className="num flex shrink-0 items-center gap-1.5 text-[21px]" aria-label={`Você tem ${resenhas(value)}`}>
      <Coin className="size-6" />
      {plain(value)}
    </span>
  );
}

/* ---------- o pregão, em tela cheia ---------- */

/**
 * `top`: aviso no alto (na sala, "O jogo andou"). `playing`: aberto no meio de uma partida; quem
 * conta o vencedor é o jogo, e a gangorra dela espera a próxima visita.
 */
export function Pregao({ mesa, news, first, onClose, top, playing = false }: { mesa: BolsaMesa; news: Novidades; first: BolsaPick; onClose: () => void; top?: React.ReactNode; playing?: boolean }) {
  const { b, who, novo } = mesa;
  const now = useNow(mesa.serverNow);
  const live = b.palpites.filter(onAir);
  const [picked, setPicked] = useState<BolsaPick>(first);
  const [creating, setCreating] = useState(!novo.blocked && first === null && live.length === 0 && news.unseen.length === 0);
  const closeCreate = useCallback(() => setCreating(false), []);
  const group = live.filter((p) => p.auto !== null);
  const papers = live.filter((p) => p.auto === null);
  const inNext = hottest(group) ?? group[0];
  const current = (picked === "next" ? inNext : live.find((p) => p.id === picked)) ?? hottest(live) ?? live[0] ?? null;
  // Um resultado por vez. O que está na tela continua nela mesmo depois de contar como visto.
  const [shown, setShown] = useState<{ p: PalpiteView; group: PalpiteView[] } | null>(null);
  const [openedPlaying] = useState(playing);
  const spoiler = (p: PalpiteView) => p.auto !== null && openedPlaying;
  const nextResult = news.unseen.find((p) => p.phase === "resolvido" && !spoiler(p)) ?? null;
  const waitingGame = news.unseen.some((p) => p.phase === "resolvido" && spoiler(p));
  const settled = b.palpites;
  const gone = news.unseen.find((p) => p.phase === "anulado") ?? null;
  const [revealed, setRevealed] = useState(false);
  const holding = waitingGame || ((shown || nextResult) && !revealed);
  const [notice, setNotice] = useState(false);
  const { markSeen, unseen } = news;
  const away = mesa.slow;
  const { me } = b;
  useEffect(() => {
    if (shown || !nextResult) return;
    setRevealed(false);
    // Da partida, uma gangorra só: a de quem ganhou. O resto vira uma lista embaixo.
    // Na turma, o mesmo com tudo que saiu desde a última visita.
    const same = away ? unseen.filter((p) => p.phase === "resolvido") : nextResult.auto === null ? [nextResult] : settled.filter((p) => p.auto === nextResult.auto && p.phase === "resolvido");
    setShown({ p: (away ? mostMoved(same, me) : featured(same)) ?? nextResult, group: same });
    markSeen(same.map(markOf));
  }, [shown, nextResult, settled, markSeen, away, unseen, me]);
  useEffect(() => {
    if (!gone) return;
    markSeen([markOf(gone)]);
    setNotice(true);
  }, [gone, markSeen]);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(false), 5000);
    return () => window.clearTimeout(id);
  }, [notice]);

  const [sheet, setSheet] = useState(false);
  const [valeOpen, setValeOpen] = useState(false);
  const busy = creating || sheet || valeOpen;

  return (
    <>
      <FullScreen label="Bolsa da Resenha" busy={busy} onClose={onClose}>
          <header className="flex h-12 items-center gap-2">
            <button className="-ml-2 grid size-11 place-items-center rounded-2xl" aria-label="Sair do pregão" onClick={onClose}>
              <IconX />
            </button>
            <b className="font-display flex-1 text-[19px] font-extrabold">Bolsa da Resenha</b>
            {/* O saldo novo contaria o resultado antes da gangorra cair. */}
            {!holding && <Wallet value={b.balance} />}
          </header>
          {top}
          <p role="status" className={notice ? "mt-2 rounded-2xl bg-[var(--card)] px-4 py-3 font-semibold" : "sr-only"}>
            {notice ? "Saiu do ar. Todo mundo recebeu de volta." : ""}
          </p>
          {!holding && <ValeBar mesa={mesa} now={now} onSheet={setValeOpen} />}
          {shown ? (
            <div className="my-auto">
              <Resolucao
                onReveal={() => setRevealed(true)}
                key={markOf(shown.p)}
                text={shown.p.text}
                result={shown.p.result!}
                chance={shown.p.chance ?? 50}
                riders={ridersOf(shown.p, b, who)}
                net={netOf(away ? [shown.p] : shown.group, b.me)}
                actions={
                  <>
                    {away ? <Others group={shown.group} main={shown.p} me={b.me} /> : <GroupNets group={shown.group} me={b.me} />}
                    <button
                      className="btn btn-gema"
                      onClick={() => {
                        setRevealed(false);
                        setShown(null);
                      }}
                    >
                      {nextResult ? "Próximo resultado" : "Voltar ao pregão"}
                    </button>
                  </>
                }
              />
            </div>
          ) : current ? (
            <>
              {countLive(live) > 1 && <Papers list={papers} next={inNext ?? null} current={current} onPick={setPicked} />}
              {current.auto !== null && <Contenders group={group} current={current.id} who={who} onPick={setPicked} />}
              <Trade key={current.id} p={current} mesa={mesa} now={now} onSheet={setSheet} onCreate={() => setCreating(true)} />
            </>
          ) : (
            <div className="grid flex-1 content-center gap-6 pb-10">
              <Gangorra chance={50} riders={[]} label={false} still />
              <p className="prompt-text text-center">{mesa.slow ? "O que será que vai acontecer esta semana?" : "O que será que vai acontecer hoje?"}</p>
              {novo.blocked ? (
                <p className="text-center">{novo.blocked}</p>
              ) : (
                <button className="btn btn-gema" onClick={() => setCreating(true)}>
                  Criar um palpite
                </button>
              )}
            </div>
          )}
      </FullScreen>
      <CreateSheet
        mesa={mesa}
        open={creating}
        onClose={closeCreate}
        onDone={() => {
          setPicked(null);
          setCreating(false);
        }}
      />
    </>
  );
}

/** Os outros palpites da noite, como papéis na bancada. */
function Papers({ list, next, current, onPick }: { list: PalpiteView[]; next: PalpiteView | null; current: PalpiteView; onPick: (id: number) => void }) {
  return (
    <div className="-mx-4 mt-1 flex shrink-0 gap-2 overflow-x-auto px-4 pt-1 pb-2 [scrollbar-width:none]" role="group" aria-label="Palpites abertos">
      {next && (
        <button aria-pressed={current.auto !== null} onClick={() => onPick(next.id)} className={`flex h-[58px] shrink-0 items-center gap-2.5 rounded-2xl px-3 text-left ${current.auto !== null ? "bg-white text-[var(--color-tinta)]" : "bg-[var(--card)]"}`}>
          <Piece kind="estrela" mood="happy" accessory="coroa" size={28} />
          <span className="text-[14px] leading-tight font-semibold">{next.phase === "aberto" ? "Quem ganha a próxima?" : "Quem ganha esta?"}</span>
        </button>
      )}
      {list.map((p) => (
        <button
          key={p.id}
          aria-pressed={p.id === current.id}
          onClick={() => onPick(p.id)}
          className={`flex h-[58px] w-[214px] shrink-0 items-center gap-2.5 rounded-2xl px-3 text-left ${p.id === current.id ? "bg-white text-[var(--color-tinta)]" : "bg-[var(--card)]"}`}
        >
          <span className="num text-[18px]">{p.chance === null ? "?" : `${Math.round(p.chance)}%`}</span>
          <span className="line-clamp-2 min-w-0 text-[14px] leading-tight font-semibold [overflow-wrap:anywhere]">{p.text}</span>
        </button>
      ))}
    </div>
  );
}

/* ---------- quem ganha a próxima ---------- */

/** Um palpite por pessoa: em vez de um papel para cada, uma fileira com as peças da turma. */
function Contenders({ group, current, who: faceOf, onPick }: { group: PalpiteView[]; current: number; who: Quem; onPick: (id: number) => void }) {
  return (
    <div className="-mx-4 flex shrink-0 overflow-x-auto px-4 py-1 [scrollbar-width:none]" role="group" aria-label="Quem ganha?">
      <div className="mx-auto flex gap-1.5">
        {group.map((p) => {
          const who = faceOf(p.target?.conta);
          const name = p.aboutMe ? "Você" : (p.target?.name ?? "?");
          const on = p.id === current;
          return (
            <button key={p.id} aria-pressed={on} aria-label={`${name}${p.chance === null ? "" : `, ${Math.round(p.chance)}%`}${p.mine ? `, você apostou no ${SIDE_UI[p.mine.side].label}` : ""}`} onClick={() => onPick(p.id)} className={`relative grid w-[66px] shrink-0 justify-items-center gap-0.5 rounded-2xl px-1 pt-2.5 pb-1.5 ${on ? "bg-white text-[var(--color-tinta)]" : "bg-[var(--card)]"}`}>
              <Piece kind={who?.piece ?? "bolota"} size={30} mood={on ? "happy" : "neutral"} />
              <span className="w-full truncate text-center text-[13px] leading-tight font-semibold">{name}</span>
              <span className="num text-[15px] leading-none">{p.chance === null ? "?" : `${Math.round(p.chance)}%`}</span>
              {p.mine && <Coin className="absolute top-1 right-1 size-4" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Depois da gangorra: o que esta pessoa ganhou ou perdeu em cada um. */
function GroupNets({ group, me }: { group: PalpiteView[]; me: string | null }) {
  const mine = group.filter((p) => me !== null && me in p.nets);
  if (mine.length < 2) return null;
  return (
    <ul className="flex flex-wrap justify-center gap-1.5" aria-label="Suas apostas nesta partida">
      {mine.map((p) => {
        const v = p.nets[me!]!;
        return (
          <li key={p.id} className="rounded-full bg-[var(--card)] px-3 py-1.5 text-[15px]">
            {p.target?.name} <b className="num">{v > 0 ? `+${plain(v)}` : v < 0 ? `−${plain(-v)}` : "0"}</b>
          </li>
        );
      })}
    </ul>
  );
}

const OTHERS_MAX = 5;
const signed = (v: number) => (v > 0 ? `+${plain(v)}` : v < 0 ? `−${plain(-v)}` : "0");
/** Os outros resultados que saíram enquanto a pessoa esteve fora: uma linha cada, sem gangorra. */
function Others({ group, main, me }: { group: PalpiteView[]; main: PalpiteView; me: string | null }) {
  const list = group.filter((p) => p !== main).sort((a, b) => Number(netOf([b], me) !== null) - Number(netOf([a], me) !== null) || (b.closedAt ?? 0) - (a.closedAt ?? 0));
  if (list.length === 0) return null;
  const total = netOf(group, me);
  const played = group.filter((p) => netOf([p], me) !== null).length;
  const more = list.length - OTHERS_MAX;
  return (
    <section className="mb-2 grid gap-1 text-left" aria-label="Outros resultados">
      <h2 className="text-[19px]">Também saiu</h2>
      <ul>
        {list.slice(0, OTHERS_MAX).map((p) => {
          const net = netOf([p], me);
          return (
            <li key={p.id} className="flex items-center gap-3 border-b-2 border-[var(--line)] py-2.5">
              <span className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
                {p.text} <b>{p.result === "vai" ? "Foi!" : "Não foi!"}</b>
              </span>
              {net !== null && <b className="num shrink-0 text-[18px]">{signed(net)}</b>}
            </li>
          );
        })}
      </ul>
      {more > 0 && <p className="pt-1 text-[15px] text-[var(--fg-2)]">{more === 1 ? "E mais 1 resultado." : `E mais ${more} resultados.`}</p>}
      {total !== null && played > 1 && (
        <p className="flex justify-between gap-3 py-2 font-semibold">
          Somando tudo <b className="num text-[18px]">{signed(total)}</b>
        </p>
      )}
    </section>
  );
}
