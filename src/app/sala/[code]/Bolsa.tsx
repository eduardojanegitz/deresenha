"use client";

import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Piece } from "@/brand/Piece";
import { BOLSA_ABOUT, BOLSA_GENERAL, fillTemplate, headline } from "@/content/bolsa";
import { BET_MIN, BOLSA_MIN, BOLSA_START, DEADLINE_MAX_MS, DEADLINE_MIN_MS, isClosed, TEXT_MAX, type PalpiteView } from "@/engine/bolsa";
import { chanceOf, other, quote, type Side } from "@/engine/bolsa-preco";
import { Gangorra, type Rider } from "@/games/bolsa/Gangorra";
import { Coin, Pilha } from "@/games/bolsa/Moedas";
import { Resolucao } from "@/games/bolsa/Resolucao";
import { closesText, countLive, featured, hottest, onAir, plain, resenhas, SIDE_UI } from "@/games/bolsa/util";
import { newId } from "@/rooms/id";
import { autoRunning, type BolsaRoomAction, type RoomView } from "@/rooms/room";
import { FitText } from "@/ui/FitText";
import { IconX } from "@/ui/Icons";
import { ErrorNote, Sheet } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { BolsaResultCard, CloseBolsa, FullScreen, ValeBar, valeFor } from "./BolsaExtras";
import { BolsaButton, BolsaDoorContext, Contenders, GameMoved, GroupNets, NextBet, useBolsaDoor, type BolsaPick } from "./BolsaNoJogo";
import type { Room } from "./RoomScreen";

type Bolsa = NonNullable<RoomView["bolsa"]>;
const SIDES = ["vai", "nao"] as const;
const AMOUNTS = [10, 50, 100, 200];

/** Relógio do servidor, que anda uma vez por segundo. */
function useNow(room: Room) {
  const clock = useRef(room.serverNow);
  clock.current = room.serverNow;
  const [now, setNow] = useState(() => room.serverNow());
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock.current()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** Quem é cada peça da gangorra: só a minha ou, depois do resultado, todas. */
export function ridersOf(p: PalpiteView, b: Bolsa, view: RoomView): Rider[] {
  return p.trades.map((t) => {
    if (!t.conta) return { ...t, real: null };
    const who = view.players.find((x) => x.id === b.people[t.conta!]);
    const name = who?.nickname ?? b.ranking.find((r) => r.conta === t.conta)?.name ?? "Quem saiu";
    return { n: t.n, side: t.side, piece: t.piece, amount: t.amount, real: { name, piece: who?.piece ?? t.piece, accessory: who?.accessory ?? null, me: t.conta === b.me } };
  });
}

/* ---------- resultados que esta pessoa ainda não viu ---------- */

const seenKey = (code: string) => `deresenha:bolsa:${code}`;
/** Ganho ou perda desta pessoa, somando os palpites da mesma partida. Nulo: não apostou. */
const netOf = (group: PalpiteView[], me: string | null) => {
  const mine = group.flatMap((p) => (me !== null && me in p.nets ? [p.nets[me]!] : []));
  return mine.length > 0 ? mine.reduce((t, v) => t + v, 0) : null;
};
const markOf = (p: PalpiteView) => `${p.id}:${p.closedAt}`;
function useUnseen(view: RoomView) {
  const [seen, setSeen] = useState<string[] | null>(null);
  useEffect(() => {
    try {
      setSeen(JSON.parse(localStorage.getItem(seenKey(view.code)) ?? "[]") as string[]);
    } catch {
      setSeen([]);
    }
  }, [view.code]);
  const markSeen = useCallback(
    (marks: string[]) =>
      setSeen((s) => {
        const next = [...(s ?? []), ...marks].slice(-60);
        try {
          localStorage.setItem(seenKey(view.code), JSON.stringify(next));
        } catch {}
        return next;
      }),
    [view.code],
  );
  const unseen = seen ? (view.bolsa?.palpites ?? []).filter((p) => isClosed(p) && !seen.includes(markOf(p))) : [];
  return { unseen, markSeen };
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
  const news = useUnseen(view);
  const b = view.bolsa;
  const playing = view.status === "playing";
  // Começou a partida: todo mundo volta para o jogo. Reabrir é com cada um.
  useEffect(() => {
    if (playing) setOpen(null);
  }, [playing]);
  const door = {
    open: (pick: BolsaPick = null) => setOpen({ pick }),
    results: news.unseen.filter((p) => p.phase === "resolvido").length,
    // Palpite parado esperando a turma dizer o que aconteceu.
    waiting: !!b?.palpites.some((p) => !p.aboutMe && (p.phase === "votacao" ? !p.myVote : (p.phase === "apuracao" || p.phase === "aviso") && !p.myConfirm)),
  };
  const inLobby = view.status === "lobby" && !autoRunning(view.auto);
  return (
    <BolsaDoorContext.Provider value={door}>
      {b?.me && !inLobby && <BolsaButton b={b} embed={embed} />}
      {children}
      <AnimatePresence>{open && b && <Pregao key="pregao" view={view} b={b} room={room} news={news} first={open.pick} onClose={close} />}</AnimatePresence>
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
        <Gangorra chance={hot?.chance ?? 50} riders={hot ? ridersOf(hot, b, view) : []} still label={!!hot} />
        <p className="text-center leading-snug font-semibold text-balance [overflow-wrap:anywhere]">{hot ? hot.text : running ? "Tem palpite rolando sobre você." : "Pregão aberto. Falta o primeiro palpite."}</p>
        <button className="btn btn-gema" onClick={() => open()}>
          {results > 0 ? "Ver o resultado" : waiting ? "Contar o que aconteceu" : vale && vale.conta !== b.me ? vale.label : running ? "Entrar no pregão" : "Criar um palpite"}
        </button>
        {results === 0 && <NextBet view={view} room={room} />}
        {view.me === view.hostId && <CloseBolsa b={b} room={room} />}
      </section>
  );
}

function Wallet({ value }: { value: number }) {
  return (
    <span className="num flex shrink-0 items-center gap-1.5 text-[21px]" aria-label={`Você tem ${resenhas(value)}`}>
      <Coin className="size-6" />
      {plain(value)}
    </span>
  );
}

/* ---------- o pregão, em tela cheia ---------- */

function Pregao({ view, b, room, news, first, onClose }: { view: RoomView; b: Bolsa; room: Room; news: ReturnType<typeof useUnseen>; first: BolsaPick; onClose: () => void }) {
  const now = useNow(room);
  const live = b.palpites.filter(onAir);
  const [picked, setPicked] = useState<BolsaPick>(first);
  const [creating, setCreating] = useState(first === null && live.length === 0 && news.unseen.length === 0);
  const closeCreate = useCallback(() => setCreating(false), []);
  const group = live.filter((p) => p.auto !== null);
  const papers = live.filter((p) => p.auto === null);
  const inNext = hottest(group) ?? group[0];
  const current = (picked === "next" ? inNext : live.find((p) => p.id === picked)) ?? hottest(live) ?? live[0] ?? null;
  // Um resultado por vez. O que está na tela continua nela mesmo depois de contar como visto.
  const [shown, setShown] = useState<{ p: PalpiteView; group: PalpiteView[] } | null>(null);
  // A partida acabou com o pregão aberto: quem conta o vencedor é o jogo. A gangorra espera a próxima visita.
  const [openedIn] = useState(view.status);
  const spoiler = (p: PalpiteView) => p.auto !== null && openedIn === "playing";
  const nextResult = news.unseen.find((p) => p.phase === "resolvido" && !spoiler(p)) ?? null;
  const waitingGame = news.unseen.some((p) => p.phase === "resolvido" && spoiler(p));
  const settled = b.palpites;
  const gone = news.unseen.find((p) => p.phase === "anulado") ?? null;
  const [revealed, setRevealed] = useState(false);
  const holding = waitingGame || ((shown || nextResult) && !revealed);
  const [notice, setNotice] = useState(false);
  const { markSeen } = news;
  useEffect(() => {
    if (shown || !nextResult) return;
    setRevealed(false);
    // Da partida, uma gangorra só: a de quem ganhou. O resto vira uma lista embaixo.
    const same = nextResult.auto === null ? [nextResult] : settled.filter((p) => p.auto === nextResult.auto && p.phase === "resolvido");
    setShown({ p: featured(same) ?? nextResult, group: same });
    markSeen(same.map(markOf));
  }, [shown, nextResult, settled, markSeen]);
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
          <GameMoved view={view} onBack={onClose} />
          <p role="status" className={notice ? "mt-2 rounded-2xl bg-[var(--card)] px-4 py-3 font-semibold" : "sr-only"}>
            {notice ? "Saiu do ar. Todo mundo recebeu de volta." : ""}
          </p>
          {!holding && <ValeBar view={view} b={b} room={room} now={now} onSheet={setValeOpen} />}
          {shown ? (
            <div className="my-auto">
              <Resolucao
                onReveal={() => setRevealed(true)}
                key={markOf(shown.p)}
                text={shown.p.text}
                result={shown.p.result!}
                chance={shown.p.chance ?? 50}
                riders={ridersOf(shown.p, b, view)}
                net={netOf(shown.group, b.me)}
                actions={
                  <>
                    <GroupNets group={shown.group} me={b.me} />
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
              {current.auto !== null && <Contenders group={group} current={current.id} b={b} view={view} onPick={setPicked} />}
              <Trade key={current.id} p={current} b={b} view={view} room={room} now={now} onSheet={setSheet} onCreate={() => setCreating(true)} />
            </>
          ) : (
            <div className="grid flex-1 content-center gap-6 pb-10">
              <Gangorra chance={50} riders={[]} label={false} still />
              <p className="prompt-text text-center">O que será que vai acontecer hoje?</p>
              <button className="btn btn-gema" onClick={() => setCreating(true)}>
                Criar um palpite
              </button>
            </div>
          )}
      </FullScreen>
      {createPortal(
        <Sheet open={creating} onClose={closeCreate} title="Novo palpite" tall piece={<Piece kind="pino" mood="wow" size={40} />}>
          <Create
            view={view}
            room={room}
            onDone={() => {
              setPicked(null);
              setCreating(false);
            }}
          />
        </Sheet>,
        document.body,
      )}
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

type Err = { code: string; message: string };

function Trade({ p, b, view, room, now, onSheet, onCreate }: { p: PalpiteView; b: Bolsa; view: RoomView; room: Room; now: number; onSheet: (open: boolean) => void; onCreate: () => void }) {
  const { play } = useSound();
  const [amount, setAmount] = useState(() => Math.max(BET_MIN, Math.min(50, p.max)));
  const [over, setOver] = useState<Side | null>(null);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<Err | null>(null);
  /** A cotação piorou com a aposta no caminho: precisa de um novo sim. */
  const [again, setAgain] = useState<{ side: Side; amount: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const closeAsk = useCallback(() => setAsking(false), []);
  useEffect(() => onSheet(asking), [asking, onSheet]);

  const lock = useRef(false);
  const send = async (action: BolsaRoomAction, id?: string) => {
    // Trava na hora do toque: esperar o próximo desenho da tela deixaria passar o segundo toque.
    if (lock.current) return false;
    lock.current = true;
    setSending(true);
    setErr(null);
    let failed: Err | null = null;
    const ok = await room.act({ type: "bolsa", action }, { quiet: true, id, onError: (e) => (failed = e) });
    lock.current = false;
    setSending(false);
    if (!ok) setErr(failed ?? { code: "http", message: "Não deu. Tente de novo." });
    return ok;
  };

  const value = Math.min(amount, p.max);
  const open = p.phase === "aberto" && p.closesAt > now;
  const canBet = open && !p.aboutMe && value >= BET_MIN;
  // Enquanto a mesma aposta não for aceita, o id é o mesmo: repetir nunca cobra duas vezes.
  const ticket = useRef<{ key: string; id: string } | null>(null);
  const bet = async (side: Side, v = value) => {
    if (p.d === null || lock.current) return;
    const key = `${side}:${v}`;
    if (ticket.current?.key !== key) ticket.current = { key, id: newId() };
    play("coin");
    const ok = await send({ type: "bet", p: p.id, side, amount: v, seen: chanceOf(p.d, side) }, ticket.current.id);
    if (ok) ticket.current = null;
    setAgain(ok ? null : { side, amount: v });
  };
  const moved = err?.code === "price-moved" && again;
  const lean = over && p.d !== null && canBet ? quote(p.d, over, value).chance : null;
  const riders = useMemo(() => ridersOf(p, b, view), [p, b, view]);
  // Outras faixas na tela (palpites, aposta feita, vale): a gangorra cede um pouco do lugar dela.
  const extra = (countLive(b.palpites) > 1 ? 40 : 0) + (p.auto !== null ? 60 : 0) + (p.mine ? 40 : 0) + (valeFor(b) ? 50 : 0);
  const last = [...b.feed].reverse().find((e) => e.p === p.id && e.kind !== "novo");
  const creator = p.by === b.me ? "seu" : `de ${b.ranking.find((r) => r.conta === p.by)?.name ?? "quem saiu"}`;

  if (p.aboutMe) return <AboutMe p={p} view={view} now={now} busy={sending} err={err} onWithdraw={() => send({ type: "withdraw", p: p.id })} onCreate={onCreate} />;

  return (
    <div className="flex flex-1 flex-col">
      <div className="pt-2 text-center">
        <h2 className="font-display font-black">
          {/* Na partida, a fileira de peças já diz de quem se fala: a frase cabe numa linha. */}
          <FitText text={p.text} min={20} max={p.auto !== null ? 25 : 32} minHeight={p.auto !== null ? "34px" : "70px"} />
        </h2>
        <p className="text-[15px] text-[var(--fg-2)]">
          {p.auto !== null ? (p.phase === "aberto" ? "As apostas fecham quando o jogo começar" : "Apostas fechadas") : `Palpite ${creator}, ${p.phase === "aberto" ? closesText(p.closesAt, now) : "apostas fechadas"}`}
        </p>
      </div>
      {/* Em celular baixo a gangorra encolhe, para os botões continuarem à vista. */}
      <div className="mx-auto my-auto w-full max-w-[max(240px,calc((100dvh-540px-var(--extra))*1.2))] pt-6 pb-2" style={{ "--extra": `${extra}px` } as React.CSSProperties}>
        <Gangorra chance={p.chance ?? 50} riders={riders} lean={lean === null ? null : over === "vai" ? lean : 100 - lean} />
        <p className="mt-2 min-h-[22px] text-center text-[15px] leading-snug font-semibold" role="status">
          {last ? headline(last, { text: p.text, who: null, d: p.d ?? 0 }, null) : "Ninguém apostou ainda."}
        </p>
      </div>

      <div className="grid gap-3">
        <ErrorNote message={moved ? null : (err?.message ?? null)} />
        {open ? (
          moved ? (
            <div className="grid gap-3 rounded-3xl bg-[var(--card)] p-4 text-center">
              <p className="font-display text-[21px] leading-tight font-black">A cotação mudou no caminho</p>
              <p>
                Agora {plain(again.amount)} no {SIDE_UI[again.side].label} recebe <b>{p.d === null ? "" : plain(quote(p.d, again.side, again.amount).prize)}</b> se acertar.
              </p>
              <button className="btn btn-gema" disabled={sending} onClick={() => bet(again.side, again.amount)}>
                Tô dentro mesmo assim
              </button>
              <button className="min-h-11 font-semibold underline underline-offset-4" onClick={() => setErr(null)}>
                Deixa pra lá
              </button>
            </div>
          ) : (
            <>
              {p.mine && (
                <div className="flex items-center gap-3 rounded-2xl bg-[var(--card)] py-2.5 pr-2.5 pl-4">
                  <p className="min-w-0 flex-1 text-[15px] leading-snug">
                    Você tem <b>{plain(p.mine.paid)}</b> no <b>{SIDE_UI[p.mine.side].label}</b>. Se acertar, recebe <b>{plain(p.mine.prize)}</b>.
                  </p>
                  <button className="btn btn-ghost btn-small mb-[5px] shrink-0 bg-[var(--color-noite-3)]" disabled={sending} onClick={() => p.d !== null && send({ type: "sell", p: p.id, seen: chanceOf(p.d, p.mine!.side) })}>
                    <span className="grid leading-tight">
                      Pular fora
                      <span className="text-[13px] font-semibold">e levar {plain(p.mine.sell)}</span>
                    </span>
                  </button>
                </div>
              )}
              {p.max < BET_MIN ? (
                <p className="py-3 text-center text-[var(--fg-2)]">{p.mine ? "Você já pôs aqui o máximo: metade do que tem." : "Você está sem resenhas para apostar aqui."}</p>
              ) : (
                <>
                  <div className="grid grid-cols-[1fr_76px_1fr] items-end gap-2">
                    {SIDES.map((side) => {
                      const q = p.d === null ? null : quote(p.d, side, value);
                      const blocked = !!p.mine && p.mine.side !== side;
                      return (
                        <button
                          key={side}
                          className={`btn row-start-1 min-h-[100px] px-2 ${side === "vai" ? "btn-gema col-start-1" : "btn-ceu col-start-3"} ${over === side ? "outline-3 outline-offset-3 outline-white" : ""}`}
                          disabled={!canBet || blocked || sending}
                          onClick={() => bet(side)}
                        >
                          <span className="grid gap-1">
                            <span className="text-[23px] leading-none font-black">{SIDE_UI[side].label}</span>
                            <span className="font-ui text-[14px] leading-tight font-semibold">
                              {blocked ? `Você está no ${SIDE_UI[other(side)].label}` : `Aposta ${plain(value)}, recebe ${plain(q?.prize ?? 0)} se acertar`}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                    <div className="col-start-2 row-start-1 grid h-[105px] content-end pb-[5px]">
                      <Pilha amount={value} disabled={!canBet || sending} allowed={(side) => !p.mine || p.mine.side === side} onOver={setOver} onDrop={(side) => bet(side)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Quanto apostar">
                    {[...AMOUNTS, p.max].map((v, i) => {
                      const top = i === AMOUNTS.length;
                      return (
                        <button
                          key={top ? "max" : v}
                          className="chip valor min-h-11 justify-center px-0"
                          aria-pressed={top ? value === p.max : value === v && v !== p.max}
                          aria-label={top ? `Metade do que você tem: ${plain(p.max)}` : resenhas(v)}
                          disabled={v > p.max}
                          style={v > p.max ? { opacity: 0.4 } : undefined}
                          onClick={() => {
                            play("tap");
                            setAmount(v);
                          }}
                        >
                          {top ? "Metade" : v}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              <div className="flex justify-between gap-3">
                {p.canNotice ? (
                  <button className="min-h-11 text-[15px] font-semibold underline underline-offset-4" onClick={() => setAsking(true)}>
                    Já aconteceu
                  </button>
                ) : (
                  <span />
                )}
                <button className="min-h-11 text-[15px] font-semibold underline underline-offset-4" onClick={onCreate}>
                  Criar outro palpite
                </button>
              </div>
            </>
          )
        ) : (
          <Judge p={p} now={now} busy={sending} send={send} />
        )}
      </div>

      {/* Fora do pregão, para a folha branca não herdar o tom escuro. */}
      {createPortal(
        <Sheet open={asking} onClose={closeAsk} title="O que aconteceu?" piece={<Piece kind="estrela" mood="wow" size={44} />}>
          <p>As apostas fecham e outra pessoa precisa confirmar.</p>
          <div className="grid grid-cols-2 gap-3">
            {SIDES.map((side) => (
              <button
                key={side}
                className={`btn ${side === "vai" ? "btn-gema" : "btn-ceu"}`}
                disabled={sending}
                onClick={async () => {
                  await send({ type: "confirm", p: p.id, result: side });
                  setAsking(false);
                }}
              >
                {side === "vai" ? "Foi!" : "Não foi!"}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost" onClick={closeAsk}>
            Deixa pra lá
          </button>
        </Sheet>,
        document.body,
      )}
    </div>
  );
}

/** Apostas fechadas: a turma diz o que aconteceu. */
function Judge({ p, now, busy, send }: { p: PalpiteView; now: number; busy: boolean; send: (a: BolsaRoomAction) => Promise<boolean> }) {
  const wait = (text: string) => <p className="py-6 text-center text-[17px] font-semibold">{text}</p>;
  const pair = (onPick: (side: Side) => void, yes: string, no: string, mine: Side | null) => (
    <div className="grid grid-cols-2 gap-3">
      {SIDES.map((side) => (
        <button key={side} className={`btn min-h-[72px] ${side === "vai" ? "btn-gema" : "btn-ceu"} ${mine && mine !== side ? "opacity-45" : ""}`} aria-pressed={mine === side} disabled={busy} onClick={() => onPick(side)}>
          {side === "vai" ? yes : no}
        </button>
      ))}
    </div>
  );
  const title = (text: string) => <p className="font-display text-center text-[24px] leading-tight font-black text-balance">{text}</p>;

  if (p.phase === "rolando") return wait("A partida está valendo. Quem decide é o placar.");
  if (p.phase === "aviso") {
    if (p.myConfirm) return wait("Falta outra pessoa confirmar.");
    return (
      <>
        {title(p.claim === "vai" ? "Estão dizendo que já foi. Confere?" : "Estão dizendo que não vai mais. Confere?")}
        <div className="grid grid-cols-2 gap-3">
          <button className="btn btn-gema min-h-[72px]" disabled={busy} onClick={() => send({ type: "confirm", p: p.id, result: p.claim! })}>
            Confere
          </button>
          <button className="btn btn-ghost min-h-[72px]" disabled={busy} onClick={() => send({ type: "deny", p: p.id })}>
            Ainda não
          </button>
        </div>
      </>
    );
  }
  if (p.phase === "votacao")
    return (
      <>
        {title("A turma discorda. Decide aí!")}
        {pair((side) => send({ type: "vote", p: p.id, side }), "Foi!", "Não foi!", p.myVote)}
        <p className="num text-center text-[21px]" role="timer">
          {Math.max(0, Math.ceil(((p.until ?? now) - now) / 1000))} s
        </p>
      </>
    );
  if (p.phase === "apuracao")
    return p.myConfirm ? (
      wait("Falta outra pessoa confirmar.")
    ) : (
      <>
        {title("Acabou o prazo. E aí?")}
        {pair((side) => send({ type: "confirm", p: p.id, result: side }), "Foi!", "Não foi!", null)}
      </>
    );
  return wait("Fechando as apostas…");
}

/** O alvo não aposta nem vê a cotação: só que existe, quanto tem em jogo e como tirar do ar. */
function AboutMe({ p, view, now, busy, err, onWithdraw, onCreate }: { p: PalpiteView; view: RoomView; now: number; busy: boolean; err: Err | null; onWithdraw: () => void; onCreate: () => void }) {
  const me = view.players.find((x) => x.id === view.me)!;
  return (
    <div className="grid flex-1 content-center gap-6 py-6 text-center">
      <div className="flex items-end justify-center" aria-hidden="true">
        <span className="-mr-5 -rotate-6">
          <Piece kind="tijolo" mood="sus" disguised size={84} />
        </span>
        <span className="z-10">
          <Piece kind={me.piece} accessory={me.accessory} mood="wow" alive size={148} />
        </span>
        <span className="-ml-5 rotate-6">
          <Piece kind="capsula" mood="sus" disguised size={84} />
        </span>
      </div>
      <div className="grid gap-2">
        <h2 className="font-display font-black">
          <FitText text={p.text} min={22} max={36} />
        </h2>
        <p className="text-[17px]">
          É sobre você, então você não aposta. {p.total > 0 ? `A turma já pôs ${resenhas(p.total)}.` : "Ninguém apostou ainda."}
        </p>
        <p className="text-[15px] text-[var(--fg-2)]">{p.auto !== null ? (p.phase === "aberto" ? "As apostas fecham quando o jogo começar. Escolha outra pessoa para apostar." : "As apostas fecharam. Agora é com você.") : p.phase === "aberto" ? closesText(p.closesAt, now).replace("fecha ", "As apostas fecham ") : "As apostas fecharam. A turma está decidindo."}</p>
      </div>
      <div className="grid gap-2">
        <ErrorNote message={err?.message ?? null} />
        <button className="btn btn-ghost" disabled={busy} onClick={onWithdraw}>
          Não curti, tirar do ar
        </button>
        <p className="text-[14px] text-[var(--fg-2)]">Todo mundo recebe de volta, e o jogo não conta quem tirou.</p>
        <button className="min-h-11 justify-self-center font-semibold underline underline-offset-4" onClick={onCreate}>
          Criar outro palpite
        </button>
      </div>
    </div>
  );
}

/* ---------- criar palpite ---------- */

const NOBODY = "ninguem";
const ABSENT = "ausente";
const TIMES: [number, string][] = [[15, "15 min"], [30, "30 min"], [60, "1 hora"], [120, "2 horas"], [180, "3 horas"]];

function Create({ view, room, onDone }: { view: RoomView; room: Room; onDone: () => void }) {
  const people = view.players.filter((p) => !p.left && p.id !== view.me);
  const [who, setWho] = useState<string>(people[0]?.id ?? NOBODY);
  const [absent, setAbsent] = useState("");
  const [text, setText] = useState("");
  const [minutes, setMinutes] = useState<number | null>(60);
  const [time, setTime] = useState("");
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ticket = useRef(newId());

  const name = who === ABSENT ? absent.trim() : (people.find((p) => p.id === who)?.nickname ?? "");
  // Os modelos começam em um ponto diferente a cada abertura, para a noite não repetir os mesmos.
  const [start] = useState(() => Math.floor(Math.random() * 30));
  const pool = who === NOBODY ? BOLSA_GENERAL : BOLSA_ABOUT;
  const models = Array.from({ length: 4 }, (_, i) => pool[(start + page * 4 + i) % pool.length]!);

  const deadline = (): number | null => {
    const now = room.serverNow();
    if (minutes !== null) return now + minutes * 60_000;
    const [h, m] = time.split(":").map(Number);
    if (h === undefined || m === undefined || Number.isNaN(h) || Number.isNaN(m)) return null;
    const at = new Date(now);
    at.setHours(h, m, 0, 0);
    // Meia-noite e meia, escolhida às onze da noite, é amanhã.
    if (at.getTime() <= now) at.setDate(at.getDate() + 1);
    return at.getTime();
  };
  const submit = async () => {
    const closesAt = deadline();
    if (!text.trim()) return setError("Escolha um palpite pronto ou escreva o seu.");
    if (who === ABSENT && !name) return setError("Escreva o nome de quem ainda não chegou.");
    if (!closesAt) return setError("Escolha a hora em que as apostas fecham.");
    const left = closesAt - room.serverNow();
    if (left < DEADLINE_MIN_MS) return setError("Está muito em cima. Escolha uma hora mais para a frente.");
    if (left > DEADLINE_MAX_MS) return setError("O prazo vai até 6 horas. Escolha uma hora mais perto.");
    setBusy(true);
    setError(null);
    const target = who === NOBODY ? null : who === ABSENT ? { name } : { playerId: who };
    const ok = await room.act({ type: "bolsa", action: { type: "create", text: text.trim(), closesAt, target } }, { quiet: true, id: ticket.current, onError: (e) => setError(e.message) });
    setBusy(false);
    if (ok) onDone();
  };
  const pickWho = (id: string) => {
    // A frase pronta acompanha a troca de pessoa; a escrita à mão fica como está.
    const next = id === ABSENT ? absent.trim() : (people.find((p) => p.id === id)?.nickname ?? "");
    const used = BOLSA_ABOUT.find((m) => name && fillTemplate(m.text, name) === text) ?? BOLSA_GENERAL.find((m) => m.text === text);
    if (used) setText(next && used.text.includes("[Nome]") ? fillTemplate(used.text, next) : "");
    setWho(id);
  };

  return (
    <div className="grid gap-5 pb-2">
      <div className="grid gap-2.5">
        <span className="label" id="bolsa-quem">
          Sobre quem?
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="bolsa-quem">
          {people.map((p) => (
            <button key={p.id} className="chip max-w-full min-h-11" aria-pressed={who === p.id} onClick={() => pickWho(p.id)}>
              <Piece kind={p.piece} size={24} />
              <span className="truncate">{p.nickname}</span>
            </button>
          ))}
          <button className="chip min-h-11" aria-pressed={who === ABSENT} onClick={() => pickWho(ABSENT)}>
            Quem ainda não chegou
          </button>
          <button className="chip min-h-11" aria-pressed={who === NOBODY} onClick={() => pickWho(NOBODY)}>
            Ninguém em especial
          </button>
        </div>
        {who === ABSENT && <input className="input" value={absent} maxLength={20} placeholder="Nome da pessoa" aria-label="Nome de quem ainda não chegou" onChange={(e) => setAbsent(e.target.value)} />}
      </div>

      <div className="grid gap-2.5">
        <label className="label" htmlFor="bolsa-texto">
          Qual é o palpite?
        </label>
        <textarea id="bolsa-texto" className="input h-auto resize-none py-3" rows={2} maxLength={TEXT_MAX} value={text} placeholder="Escreva algo que dê para responder com Vai ou Não vai" onChange={(e) => setText(e.target.value)} />
        <ul className="grid gap-1.5">
          {models.map((m) => {
            const full = fillTemplate(m.text, name || "Fulano");
            return (
              <li key={m.id}>
                <button
                  className={`w-full rounded-2xl px-4 py-2.5 text-left leading-snug font-semibold ${text === full ? "bg-[var(--color-tinta)] text-white" : "bg-[var(--color-sup-2)]"}`}
                  aria-pressed={text === full}
                  disabled={who === ABSENT && !name}
                  onClick={() => {
                    setText(full);
                    setMinutes(TIMES.some(([t]) => t === m.minutes) ? m.minutes : 60);
                  }}
                >
                  {full}
                </button>
              </li>
            );
          })}
        </ul>
        <button className="min-h-11 justify-self-start text-[15px] font-semibold underline underline-offset-4" onClick={() => setPage((n) => n + 1)}>
          Ver outros
        </button>
      </div>

      <div className="grid gap-2.5">
        <span className="label" id="bolsa-prazo">
          As apostas fecham em
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="bolsa-prazo">
          {TIMES.map(([m, label]) => (
            <button key={m} className="chip min-h-11" aria-pressed={minutes === m} onClick={() => setMinutes(m)}>
              {label}
            </button>
          ))}
          <button className="chip min-h-11" aria-pressed={minutes === null} onClick={() => setMinutes(null)}>
            Escolher a hora
          </button>
        </div>
        {minutes === null && <input className="input max-w-[180px]" type="time" value={time} aria-label="Hora em que as apostas fecham" onChange={(e) => setTime(e.target.value)} />}
      </div>

      <div className="sticky bottom-[-20px] grid gap-2 bg-white pt-2 pb-5">
        {who !== NOBODY && <p className="text-center text-[15px] font-semibold">Só vale se o alvo também for rir.</p>}
        <ErrorNote message={error} />
        <button className="btn btn-gema" disabled={busy} onClick={submit}>
          Abrir as apostas
        </button>
      </div>
    </div>
  );
}
