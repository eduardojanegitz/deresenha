"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import QRCode from "qrcode";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Monogram } from "@/brand/Monogram";
import { Piece } from "@/brand/Piece";
import { standings, type Player } from "@/engine/core";
import { getGame } from "@/games/registry";
import { isTvGame, type TvView } from "@/rooms/room";
import { useTv, useWakeLock } from "@/rooms/tvClient";
import { useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { AutoIntroTv, AutoNextTv, AutoOverTv } from "./AutoTv";
import { MissionTv } from "./MissionTv";
import { TV_STAGE } from "./TvMore";
import { TvPiece } from "./tvUi";
import { useVirada, ViradaPill, ViradaTakeover } from "./ViradaTv";

/**
 * Modo TV: o telão da sala. Não é jogador e não tem botões de jogo: quem comanda continua
 * comandando pelo celular. Cobre a barra do topo do site e mede tudo em `em` (ver tvUi).
 */
export function TvScreen({ code, rehearse }: { code: string; rehearse: number | null }) {
  const { view, offline, fatal, serverNow } = useTv(code);
  const virada = useVirada(rehearse);
  useTone("noite");
  useWakeLock();
  useTvSounds(view);

  return (
    <div data-telao className="fixed inset-0 z-30 overflow-x-hidden overflow-y-auto bg-[var(--bg)] leading-snug text-[var(--fg)]" style={{ fontSize: "clamp(11px, min(1.25vw, 2.2vh), 48px)" }}>
      {fatal || view?.status === "closed" ? (
        <Over message={fatal ?? "Quem comandava encerrou esta sala."} />
      ) : !view ? (
        <div className="grid h-full place-items-center text-[2em]" role="status">
          {offline ? "Sem conexão. Tentando de novo…" : "Abrindo o telão…"}
        </div>
      ) : (
        <>
          <div className="grid min-h-full grid-rows-[auto_1fr] overflow-hidden gap-[1.5em] px-[3em] pt-[1.6em] pb-[2.4em]">
            <header className="flex items-center gap-[1em]">
              <Monogram className="h-[2.8em] w-auto" />
              <b className="font-display min-w-0 truncate text-[1.5em] font-extrabold">{view.name ?? (view.auto?.stage === "review" || view.auto?.stage === "over" ? "Noite no automático" : getGame(view.game)?.name)}</b>
              <span className="ml-auto flex shrink-0 items-center gap-[1em]">
                {offline && (
                  <span className="rounded-full bg-[var(--color-aviso)] px-[1em] py-[.35em] font-bold text-[var(--color-tinta)]" role="status">
                    Reconectando…
                  </span>
                )}
                <ViradaPill v={virada} />
                {(view.status !== "lobby" || view.auto) && (
                  <span className="text-[1.2em] font-bold">
                    Sala <span className="num">{view.code}</span>
                  </span>
                )}
                <StageButton />
              </span>
            </header>
            <Stage view={view} serverNow={serverNow} />
          </div>
          <Floating view={view} />
          <MissionTv view={view} />
        </>
      )}
      {/* A contagem aparece mesmo com a sala encerrada ou a internet fora: ela só depende do relógio. */}
      <ViradaTakeover v={virada} view={view} />
    </div>
  );
}

function Stage({ view, serverNow }: { view: TvView; serverNow: () => number }) {
  if (view.status === "lobby") return view.auto?.stage === "over" ? <AutoOverTv view={view} /> : view.auto ? <AutoIntroTv view={view} serverNow={serverNow} /> : <LobbyTv view={view} />;
  // A convocação do Timinho não tem pódio: no fim, o telão vira vitrine das figurinhas.
  if (view.status === "ended" && view.match?.game !== "timinho")
    return view.auto?.stage === "result" ? (
      <div className="grid grid-rows-[1fr_auto] gap-[.8em] text-[.84em]">
        <EndTv view={view} />
        <AutoNextTv view={view} serverNow={serverNow} />
      </div>
    ) : (
      <EndTv view={view} />
    );
  if (!view.match || !isTvGame(view.match.game)) return <PhonesTv view={view} />;
  const Game = TV_STAGE[view.match.game];
  return (
    <FitScreen>
      <Game s={view.match.state} view={view} serverNow={serverNow} />
    </FitScreen>
  );
}

/** Ninguém rola a tela de uma TV: com turma grande ou texto comprido, a letra diminui até tudo caber. */
function FitScreen({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const fit = useCallback(() => {
    const el = box.current;
    const screen = el?.closest<HTMLElement>("[data-telao]");
    if (!el || !screen) return;
    let size = 1;
    el.style.fontSize = "1em";
    while (size > 0.5 && screen.scrollHeight > screen.clientHeight + 1) {
      size -= 0.04;
      el.style.fontSize = `${size}em`;
    }
  }, []);
  // Sem lista de dependências de propósito: a cada novidade da sala o conteúdo muda de tamanho.
  useLayoutEffect(fit);
  useEffect(() => {
    window.addEventListener("resize", fit);
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      window.removeEventListener("resize", fit);
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, [fit]);
  return (
    <div ref={box} className="min-w-0">
      {children}
    </div>
  );
}

/** Sons das mudanças de cena. Só tocam depois do clique em "Tela cheia e som" (regra do navegador). */
function useTvSounds(view: TvView | null) {
  const { play } = useSound();
  const prev = useRef<{ people: number; scene: string } | null>(null);
  useEffect(() => {
    if (!view) return;
    const people = view.players.filter((p) => !p.left).length;
    const phase = (view.match?.state as { phase?: string } | undefined)?.phase ?? "";
    const scene = `${view.status}:${phase}`;
    const was = prev.current;
    prev.current = { people, scene };
    if (!was) return;
    if (was.scene !== scene) play(view.status === "ended" ? "win" : phase === "boom" ? "miss" : phase === "reveal" || phase === "result" ? "reveal" : "start");
    else if (view.status === "lobby" && people > was.people) play("join");
  }, [view, play]);
}

/** Um clique só resolve as duas coisas que o navegador exige pedir: tela cheia e som. */
function StageButton() {
  const { muted, toggle } = useSound();
  const [full, setFull] = useState(true);
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    sync();
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  if (full) return null;
  return (
    <button
      className="rounded-full bg-[var(--card)] px-[1em] py-[.4em] font-bold"
      onClick={() => {
        if (muted) toggle();
        document.documentElement.requestFullscreen?.().catch(() => {});
      }}
    >
      Tela cheia e som
    </button>
  );
}

function Over({ message }: { message: string }) {
  return (
    <div className="grid h-full place-content-center justify-items-center gap-[1.4em] p-[2em] text-center">
      <TvPiece kind="meialua" size={8} mood="sleep" />
      <p className="max-w-[24em] text-[2em] font-bold">{message}</p>
      <Link href="/tv" className="btn btn-gema !w-auto">
        Digitar outro código
      </Link>
    </div>
  );
}

/* ---------- lobby ---------- */

const TILE = [
  ["var(--color-gema)", "var(--color-gema-d)"],
  ["var(--color-chiclete)", "var(--color-chiclete-d)"],
  ["var(--color-ceu)", "var(--color-ceu-d)"],
  ["var(--color-menta)", "var(--color-menta-d)"],
] as const;

function LobbyTv({ view }: { view: TvView }) {
  const [svg, setSvg] = useState("");
  const [host, setHost] = useState("");
  useEffect(() => {
    setHost(window.location.host);
    QRCode.toString(`${window.location.origin}/sala/${view.code}`, { type: "svg", margin: 1, color: { dark: "#14241E", light: "#FFFFFF" } }).then(setSvg, () => setSvg(""));
  }, [view.code]);
  const people = view.players.filter((p) => !p.left);
  const top = Math.max(0, ...Object.values(view.night.scores));
  const hostName = view.players.find((p) => p.id === view.hostId)?.nickname;
  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-[4em]">
      <section className="grid justify-items-center gap-[1.3em]" aria-label="Como entrar">
        <h1 className="!text-[2.6em]">Aponte a câmera e entre</h1>
        <div className="size-[21em] overflow-hidden rounded-[1.6em] bg-white p-[.6em] [&_svg]:size-full" role="img" aria-label="QR Code para entrar na sala" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="text-[1.2em] text-[var(--fg-2)]">
          ou digite o código em <b className="text-[var(--fg)]">{host}/sala</b>
        </p>
        <div className="flex gap-[.7em]" aria-label={`Código ${view.code.split("").join(" ")}`}>
          {view.code.split("").map((ch, i) => (
            <span key={i} aria-hidden="true" className="num grid size-[1.5em] place-items-center rounded-[.35em] text-[3.6em] text-[var(--color-tinta)]" style={{ background: TILE[i]![0], boxShadow: `0 .1em 0 ${TILE[i]![1]}` }}>
              {ch}
            </span>
          ))}
        </div>
      </section>
      <section className="grid gap-[2em]" aria-label="Quem está na sala">
        <div>
          <h2 className="!text-[2.2em]">{people.length === 1 ? "1 pessoa na sala" : `${people.length} pessoas na sala`}</h2>
          <p className="mt-[.3em] text-[1.4em] text-[var(--fg-2)]">
            Próximo jogo: <b className="text-[var(--fg)]">{getGame(view.game)?.name}</b>. {hostName} começa pelo celular.
          </p>
        </div>
        <ul className="grid grid-cols-4 gap-x-[1.4em] gap-y-[2.8em]">
          <AnimatePresence>
            {people.map((p) => {
              const medals = view.night.scores[p.id] ?? 0;
              return (
                <motion.li key={p.id} layout initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.3 }} transition={{ type: "spring", stiffness: 380, damping: 18 }} className="grid min-w-0 justify-items-center gap-[.3em] text-center">
                  <TvPiece kind={p.piece} size={people.length > 8 ? 5 : 6.5} mood={p.ready ? "happy" : "neutral"} accessory={top > 0 && medals === top ? "coroa" : p.accessory} dim={!p.online} />
                  <b className="max-w-full truncate text-[1.4em]">{p.nickname}</b>
                  {medals > 0 && (
                    <span className="text-[var(--fg-2)]">
                      {medals} {medals === 1 ? "medalha" : "medalhas"}
                    </span>
                  )}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </section>
    </div>
  );
}

/* ---------- jogos que ficam só no celular ---------- */

function PhonesTv({ view }: { view: TvView }) {
  return (
    <div className="grid place-content-center justify-items-center gap-[2em] text-center">
      <div className="flex flex-wrap justify-center gap-[1.4em]">
        {view.players
          .filter((p) => !p.left)
          .map((p) => (
            <TvPiece key={p.id} kind={p.piece} accessory={p.accessory} size={6} mood="wow" />
          ))}
      </div>
      <h1 className="!text-[5em]">{getGame(view.game)?.name}</h1>
      <p className="text-[1.8em] text-[var(--fg-2)]">Este jogo acontece nos celulares. O resultado aparece aqui.</p>
    </div>
  );
}

/* ---------- fim de partida ---------- */

const STEP: Record<number, { h: number; c: string; delay: number }> = {
  1: { h: 13, c: "var(--color-gema)", delay: 1.6 },
  2: { h: 9, c: "var(--color-ceu)", delay: 0.9 },
  3: { h: 6, c: "var(--color-chiclete)", delay: 0.2 },
};

function EndTv({ view }: { view: TvView }) {
  const reduce = useReducedMotion();
  const played = view.night.matches.at(-1);
  // Só quem jogou: quem não está nos pontos ficou de fora ou na plateia.
  const players: Player[] = view.players.filter((p) => view.final?.[p.id] !== undefined).map((p) => ({ id: p.id, name: p.nickname, piece: p.piece, accessory: p.accessory ?? undefined }));
  const rows = standings(players, view.final ?? {});
  const rest = rows.filter((r) => r.position > 3);
  const night = standings(
    view.players.map((p) => ({ id: p.id, name: p.nickname, piece: p.piece })),
    view.night.scores,
  ).filter((r) => r.score > 0);
  const penalty = view.penalty;
  const punished = penalty && view.players.find((p) => p.id === penalty.playerId);
  return (
    <div className="grid grid-cols-[1.7fr_1fr] items-center gap-[4em]">
      <section aria-label="Resultado">
        <h1 className="mb-[.6em] text-center !text-[3em]">{getGame(view.game)?.name}: fim de jogo</h1>
        {rows.length > 0 ? (
          <>
            <div className="grid grid-cols-3 items-end gap-[1.2em]">
              {[2, 1, 3].map((pos) => {
                const people = rows.filter((r) => r.position === pos);
                const st = STEP[pos]!;
                if (people.length === 0) return <div key={pos} />;
                return (
                  <motion.div key={pos} className="grid min-w-0 justify-items-center gap-[.5em] text-center" initial={reduce ? false : { opacity: 0, y: "6em" }} animate={{ opacity: 1, y: "0em" }} transition={{ type: "spring", stiffness: 220, damping: 16, delay: st.delay }}>
                    <span className="flex flex-wrap justify-center gap-[.4em]">
                      {people.map((r) => (
                        <TvPiece key={r.player.id} kind={r.player.piece} accessory={r.player.accessory} size={people.length > 2 ? 3.4 : pos === 1 ? 7 : 5} mood={pos === 1 && r.score > 0 ? "happy" : "neutral"} />
                      ))}
                    </span>
                    <b className="font-display max-w-full text-[1.7em] leading-tight font-extrabold [overflow-wrap:anywhere]">{people.map((r) => r.player.name).join(", ")}</b>
                    <span className="text-[1.2em] text-[var(--fg-2)]">
                      {people[0]!.score} {people[0]!.score === 1 ? "ponto" : "pontos"}
                    </span>
                    <span className="num grid w-full place-items-center rounded-t-[1em] text-[var(--color-tinta)]" style={{ height: `${st.h}em`, background: st.c }}>
                      <span className="text-[4em]">{pos}</span>
                    </span>
                  </motion.div>
                );
              })}
            </div>
            {rest.length > 0 && (
              <p className="mt-[1em] text-center text-[1.2em] text-[var(--fg-2)]">{rest.map((r) => `${r.position}º ${r.player.name} (${r.score})`).join("  ·  ")}</p>
            )}
          </>
        ) : (
          <p className="text-center text-[1.8em] text-[var(--fg-2)]">{played?.line ?? "Sem placar desta vez: só risada."}</p>
        )}
      </section>
      <aside className="grid gap-[1.6em]">
        {penalty && punished && (
          <motion.section className="grid gap-[.5em] rounded-[1.6em] bg-[var(--color-chiclete)] p-[1.6em] text-[var(--color-tinta)]" initial={reduce ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 2.6 }}>
            <h2 className="flex items-center gap-[.5em] !text-[1.7em]">
              <Piece kind={punished.piece} mood="sad" size={48} />
              Prenda para {punished.nickname}
            </h2>
            <p className="text-[1.4em] font-bold">{penalty.text}</p>
          </motion.section>
        )}
        {night.length > 0 && (
          <section className="rounded-[1.6em] bg-[var(--card)] p-[1.6em]">
            <h2 className="mb-[.6em] !text-[1.7em]">Placar da noite</h2>
            <ol className="grid gap-[.5em]">
              {night.slice(0, 6).map((r) => (
                <li key={r.player.id} className="flex items-center gap-[.7em] text-[1.25em]">
                  <TvPiece kind={r.player.piece} size={2} accessory={r.position === 1 ? "coroa" : null} mood={r.position === 1 ? "happy" : "neutral"} />
                  <b className="min-w-0 flex-1 truncate">{r.player.name}</b>
                  <span className="num">{r.score}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </aside>
    </div>
  );
}

/* ---------- reações da turma ---------- */

/** Os emojis que a turma manda dos celulares sobem pela lateral do telão. */
function Floating({ view }: { view: TvView }) {
  const [list, setList] = useState<{ n: number; e: string; name: string }[]>([]);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const max = Math.max(seen.current ?? 0, ...view.reactions.map((r) => r.n));
    const fresh = seen.current === null ? [] : view.reactions.filter((r) => r.n > seen.current!);
    seen.current = max;
    if (fresh.length) setList((l) => [...l, ...fresh.map((r) => ({ n: r.n, e: r.e, name: view.players.find((p) => p.id === r.by)?.nickname ?? "" }))].slice(-20));
  }, [view]);
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      {list.map((r) => (
        <motion.span
          key={r.n}
          className="absolute bottom-0 grid justify-items-center"
          style={{ right: `${3 + ((r.n * 7) % 18)}%` }}
          initial={{ y: "4em", opacity: 1 }}
          animate={{ y: "-60vh", opacity: 0 }}
          transition={{ duration: 3.4, ease: "easeOut" }}
          onAnimationComplete={() => setList((l) => l.filter((x) => x.n !== r.n))}
        >
          <span className="text-[4.5em] leading-none">{r.e}</span>
          <b>{r.name}</b>
        </motion.span>
      ))}
    </div>
  );
}
