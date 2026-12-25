"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { flat, podiumRows } from "@/app/sala/[code]/BolsaExtras";
import { whoInRoom } from "@/app/sala/[code]/Bolsa";
import { useMissionNews } from "@/app/sala/[code]/Missions";
import { filler, liveHeadline } from "@/content/bolsa";
import { BOLSA_START, type BolsaEvent, type PalpiteView } from "@/engine/bolsa";
import { Gangorra } from "@/games/bolsa/Gangorra";
import { mentions } from "@/games/bolsa/Podio";
import { Resolucao } from "@/games/bolsa/Resolucao";
import { ridersOf } from "@/games/bolsa/mesa";
import { closesText, featured, hottest, onAir, plain, resenhas } from "@/games/bolsa/util";
import { getGame } from "@/games/registry";
import { isTvGame, type RoomBolsaResult, type TvView } from "@/rooms/room";
import { useSound } from "@/ui/sound";
import { JoinBox, TvPiece } from "./tvUi";

/** Quanto tempo a resolução e o pódio ficam no telão. */
const REVEAL_MS = 11_000;
const PODIUM_MS = 60_000;

export type BolsaScene = { kind: "reveal"; p: PalpiteView } | { kind: "podium"; r: RoomBolsaResult } | { kind: "pregao"; p: PalpiteView } | null;

/**
 * O que a Bolsa mostra em tela cheia. Só toma o telão quando ninguém está usando: no lobby e nos
 * jogos que acontecem nos celulares. Resultado que sai no meio de um jogo espera a vez.
 */
export function useBolsaScene(view: TvView | null, serverNow: () => number): BolsaScene {
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<PalpiteView[]>([]);
  const list = view?.bolsa?.palpites;
  useEffect(() => {
    if (!view) return;
    const done = (list ?? []).filter((p) => p.phase === "resolvido");
    const main = (p: PalpiteView) => p.auto === null || featured(done.filter((x) => x.auto === p.auto))?.id === p.id;
    const mark = (p: PalpiteView) => `${p.id}:${p.closedAt}`;
    // O que já tinha acabado quando a TV abriu não é novidade.
    const fresh = seen.current ? done.filter((p) => !seen.current!.has(mark(p)) && main(p)) : [];
    seen.current = new Set([...(seen.current ?? []), ...done.map(mark)]);
    if (fresh.length) setQueue((q) => [...q, ...fresh].slice(-3));
  }, [view, list]);

  // Resultado da partida anterior fica velho quando outra começa.
  const playing = view?.status === "playing";
  useEffect(() => {
    if (playing) setQueue((q) => q.filter((p) => p.auto === null));
  }, [playing]);

  const free = !!view && ((view.status === "lobby" && !view.auto) || (view.status === "playing" && !(view.match && isTvGame(view.match.game))));
  const now = free ? (queue[0] ?? null) : null;
  const showing = now ? `${now.id}:${now.closedAt}` : null;
  useEffect(() => {
    if (!showing) return;
    const id = window.setTimeout(() => setQueue((q) => q.slice(1)), REVEAL_MS);
    return () => window.clearTimeout(id);
  }, [showing]);

  // O pódio também aparece depois da grande final do automático.
  const r = view?.bolsaResult ?? null;
  const [, redraw] = useState(0);
  const at = r?.at ?? null;
  const clock = useRef(serverNow);
  clock.current = serverNow;
  useEffect(() => {
    if (at === null) return;
    const left = at + PODIUM_MS - clock.current();
    if (left <= 0) return;
    const id = window.setTimeout(() => redraw((n) => n + 1), left + 50);
    return () => window.clearTimeout(id);
  }, [at]);

  // Fechou a Bolsa: resolução atrasada não passa por cima do pódio.
  if (r && view!.status === "lobby" && (!view!.auto || view!.auto.stage === "over") && serverNow() - r.at < PODIUM_MS) return { kind: "podium", r };
  if (!free || !view?.bolsa) return null;
  if (now) return { kind: "reveal", p: now };
  const hot = hottest(view.bolsa.palpites);
  return hot ? { kind: "pregao", p: hot } : null;
}

export function BolsaStage({ scene, view, serverNow }: { scene: NonNullable<BolsaScene>; view: TvView; serverNow: () => number }) {
  if (scene.kind === "podium") return <PodiumTv r={scene.r} view={view} />;
  if (scene.kind === "reveal")
    return (
      <div className="mx-auto w-[54em]">
        <Resolucao key={`${scene.p.id}:${scene.p.closedAt}`} tv text={scene.p.text} result={scene.p.result!} chance={scene.p.chance ?? 50} riders={view.bolsa ? ridersOf(scene.p, view.bolsa, whoInRoom(view)) : []} net={null} />
      </div>
    );
  return <PregaoTv p={scene.p} view={view} serverNow={serverNow} />;
}

function PregaoTv({ p, view, serverNow }: { p: PalpiteView; view: TvView; serverNow: () => number }) {
  const b = view.bolsa!;
  const [now, setNow] = useState(serverNow);
  const clock = useRef(serverNow);
  clock.current = serverNow;
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock.current()), 500);
    return () => window.clearInterval(id);
  }, []);
  const others = b.palpites.filter((x) => onAir(x) && x.id !== p.id).sort((x, y) => Number(x.auto !== null) - Number(y.auto !== null)).slice(0, 3);
  const people = view.players.filter((x) => !x.left);
  const left = p.until ? Math.max(0, Math.ceil((p.until - now) / 1000)) : 0;
  const long = p.text.length > 58;
  const status =
    p.auto !== null
      ? `${p.phase === "aberto" ? "Apostas até o jogo começar" : "Apostas fechadas: agora é com o placar"}. ${p.total > 0 ? `${resenhas(p.total)} em jogo.` : "Ninguém apostou ainda."}`
      : p.phase === "aberto"
      ? `${closesText(p.closesAt, now).replace("fecha ", "Apostas fecham ")}. ${p.total > 0 ? `${resenhas(p.total)} em jogo.` : "Ninguém apostou ainda."}`
      : p.phase === "aviso"
        ? "Dizem que já aconteceu. Alguém confere no celular?"
        : p.phase === "votacao"
          ? `A turma discorda. Votem no celular: ${left} s`
          : "Acabou o prazo. E aí, turma? Respondam no celular.";
  return (
    <div className="grid grid-cols-[1fr_17em] items-center gap-[2.5em]">
      <section className="grid min-w-0 justify-items-center gap-[.7em] text-center" aria-label="Bolsa da Resenha">
        <h1 className="max-w-[16.5em] text-balance [overflow-wrap:anywhere]" style={{ fontSize: long ? "2.7em" : "3.5em" }}>
          {p.text}
        </h1>
        <p className="text-[1.5em] font-semibold text-[var(--fg-2)]">{status}</p>
        <div className="mt-[1.4em]" style={{ width: long ? "26em" : "28em" }}>
          <Gangorra key={p.id} chance={p.chance ?? 50} riders={ridersOf(p, b, whoInRoom(view))} />
        </div>
      </section>
      <aside className="grid gap-[1.8em]">
        {view.status === "lobby" ? (
          <>
            <div className="text-[.56em]">
              <JoinBox code={view.code} small />
            </div>
            <p className="text-center text-[1.15em] leading-snug">
              {people.length} na sala. Próximo jogo: <b>{getGame(view.game)?.name}</b>
            </p>
          </>
        ) : (
          <div className="grid justify-items-center gap-[1em] text-center">
            <TvPiece kind={getGame(view.game)?.piece ?? "bolota"} size={7} mood="happy" />
            <p className="text-[1.35em] leading-snug">
              <b>{getGame(view.game)?.name}</b> está rolando nos celulares.
            </p>
          </div>
        )}
        {others.length > 0 && (
          <ul className="grid gap-[.6em]" aria-label="Outros palpites">
            {others.map((x) => (
              <li key={x.id} className="flex items-center gap-[.8em] rounded-[1em] bg-[var(--card)] px-[1em] py-[.7em]">
                <span className="num text-[1.6em]">{Math.round(x.chance ?? 50)}%</span>
                <span className="line-clamp-2 min-w-0 text-[1.05em] leading-tight font-semibold [overflow-wrap:anywhere]">{x.text}</span>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

const STEP = [
  { h: 11, c: "var(--color-gema)", delay: 1.7 },
  { h: 8, c: "var(--color-ceu)", delay: 0.95 },
  { h: 5.5, c: "var(--color-chiclete)", delay: 0.25 },
];

function PodiumTv({ r, view }: { r: RoomBolsaResult; view: TvView }) {
  const reduce = useReducedMotion();
  const rows = podiumRows(r, view);
  const pos = (score: number) => rows.filter((x) => x.score > score).length + 1;
  const rest = rows.filter((x) => pos(x.score) > 3);
  const said = mentions(r);
  if (flat(r))
    return (
      <div className="grid justify-items-center gap-[1.4em] text-center">
        <TvPiece kind="pino" size={9} mood="sus" />
        <h1 className="!text-[4em]">Fim do pregão</h1>
        <p className="text-[1.8em] text-[var(--fg-2)]">Todo mundo saiu com o que entrou.</p>
      </div>
    );
  return (
    <div className={`grid items-center gap-[4em] ${said.length ? "grid-cols-[1.6fr_1fr]" : "mx-auto w-[48em]"}`}>
      <section aria-label="Pódio da Bolsa">
        <h1 className="mb-[.7em] text-center !text-[3.2em]">Fim do pregão</h1>
        <div className="grid grid-cols-3 items-end gap-[1.2em]">
          {[2, 1, 3].map((n) => {
            const people = rows.filter((x) => pos(x.score) === n);
            const st = STEP[n - 1]!;
            if (!people.length) return <div key={n} />;
            return (
              <motion.div key={n} className="grid min-w-0 justify-items-center gap-[.4em] text-center" initial={reduce ? false : { opacity: 0, y: "6em" }} animate={{ opacity: 1, y: "0em" }} transition={{ type: "spring", stiffness: 220, damping: 16, delay: st.delay }}>
                <span className="flex flex-wrap justify-center gap-[.4em]">
                  {people.map((x) => (
                    <TvPiece key={x.id} kind={x.piece} accessory={n === 1 ? "coroa" : x.accessory} size={people.length > 2 ? 3.4 : n === 1 ? 6.5 : 5} mood={n === 1 ? "happy" : x.score < BOLSA_START ? "broke" : "neutral"} />
                  ))}
                </span>
                <b className="font-display max-w-full text-[1.7em] leading-tight font-extrabold [overflow-wrap:anywhere]">{people.map((x) => x.name).join(", ")}</b>
                <span className="text-[1.25em] text-[var(--fg-2)]">{resenhas(people[0]!.score)}</span>
                <span className="num grid w-full place-items-center rounded-t-[1em] text-[var(--color-tinta)]" style={{ height: `${st.h}em`, background: st.c }}>
                  <span className="text-[3.6em]">{n}</span>
                </span>
              </motion.div>
            );
          })}
        </div>
        {rest.length > 0 && (
          <ul className="mt-[1em] flex flex-wrap justify-center gap-x-[1.6em] gap-y-[.3em] text-[1.25em] text-[var(--fg-2)]">
            {rest.map((x) => (
              <li key={x.id}>
                {x.name} com {plain(x.score)}
              </li>
            ))}
          </ul>
        )}
      </section>
      {said.length > 0 && (
        <motion.ul className="grid gap-[2.4em]" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.8 }}>
          {said.map((m) => {
            const who = view.players.find((p) => p.id === r.people[m.conta]);
            return (
              <li key={m.id} className="flex items-center gap-[1.4em]">
                <TvPiece kind={who?.piece ?? m.piece} accessory={who?.accessory} mood={m.mood} size={6} />
                <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                  <b className="font-display block text-[1.7em] leading-tight font-extrabold">{m.title}</b>
                  <span className="mt-[.3em] block text-[1.3em] text-[var(--fg-2)]">{m.text}</span>
                </span>
              </li>
            );
          })}
        </motion.ul>
      )}
    </div>
  );
}

/* ---------- letreiro ---------- */

const NEWS_MS = 6500;
const QUIET_MS = 9000;

/**
 * O telejornal da Bolsa, numa linha só dele no pé do telão: nunca fica por cima do jogo.
 * Notícia nova passa na frente; sem novidade, entra uma frase de encher linguiça.
 */
export function Letreiro({ view, paused }: { view: TvView; paused: boolean }) {
  const b = view.bolsa!;
  const reduce = useReducedMotion();
  const { play } = useSound();
  // O plantão das missões ocupa o mesmo canto e tem preferência.
  const mission = useMissionNews(view.missions?.feed, 9000);
  const hidden = paused || !!mission;
  const seen = useRef<number | null>(null);
  const [queue, setQueue] = useState<BolsaEvent[]>([]);
  const [quiet, setQuiet] = useState(0);
  useEffect(() => {
    const max = Math.max(0, ...b.feed.map((e) => e.n));
    const fresh = seen.current === null ? [] : b.feed.filter((e) => e.n > seen.current!);
    seen.current = Math.max(seen.current ?? 0, max);
    if (fresh.length) setQueue((q) => [...q, ...fresh].slice(-4));
  }, [b.feed]);
  const e = queue[0] ?? null;
  const n = e?.n ?? null;
  useEffect(() => {
    if (hidden) return;
    const id = window.setTimeout(() => (n === null ? setQuiet((q) => q + 1) : setQueue((q) => q.slice(1))), n === null ? QUIET_MS : NEWS_MS);
    return () => window.clearTimeout(id);
  }, [n, quiet, hidden]);
  const kind = e?.kind;
  useEffect(() => {
    if (!hidden && (kind === "novo" || kind === "proxima" || kind === "vale-pedido")) play("reveal");
  }, [n, kind, hidden, play]);

  const info = (p: PalpiteView | null | undefined) => (p ? { text: p.text, who: p.target?.name ?? null, d: p.d ?? 0 } : null);
  const hot = hottest(b.palpites);
  const playing = view.status !== "lobby";
  const about = b.palpites.find((p) => p.id === e?.p);
  // São vários palpites parecidos ao mesmo tempo: a notícia precisa dizer de quem é.
  const lead = about && about.auto !== null && e?.kind !== "proxima" ? `“${about.text}” ` : "";
  const text = e ? lead + liveHeadline(e, info(about), b.ranking.find((r) => r.conta === e.conta)?.name ?? null, playing) : filler(info(hot), quiet);
  return (
    <div className={`flex h-[3.6em] items-stretch overflow-hidden rounded-[1.1em] bg-[var(--color-noite-3)] ${hidden ? "invisible" : ""}`} role="status">
      <b className="font-display grid shrink-0 place-items-center bg-[var(--color-gema)] px-[1.1em] text-[1.25em] font-black text-[var(--color-tinta)]">Plantão da Bolsa</b>
      <span className="relative min-w-0 flex-1">
        <AnimatePresence initial={false}>
          <motion.span key={n === null ? `q${quiet}` : `n${n}`} className="absolute inset-0 flex items-center px-[1.1em] leading-tight font-bold" style={{ fontSize: text.length > 95 ? "1.15em" : text.length > 66 ? "1.35em" : "1.6em" }} initial={reduce ? { opacity: 0 } : { y: "110%" }} animate={reduce ? { opacity: 1 } : { y: "0%" }} exit={reduce ? { opacity: 0 } : { y: "-110%" }} transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
            {text}
          </motion.span>
        </AnimatePresence>
      </span>
      {/* A cotação só acompanha notícia do mesmo palpite, para não parecer de outro. */}
      {hot && playing && e?.p === hot.id && (
        <span className="flex shrink-0 items-center gap-[.5em] px-[1.2em] text-[1.3em] font-bold">
          <span className="num text-[1.35em]">{Math.round(hot.chance ?? 50)}%</span> acham que vai
        </span>
      )}
    </div>
  );
}
