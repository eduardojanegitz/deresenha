"use client";

import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { isClosed, type PalpiteView } from "@/engine/bolsa";
import type { TurmaEvent } from "@/engine/turma";
import { CreateSheet } from "@/games/bolsa/Create";
import { Gangorra } from "@/games/bolsa/Gangorra";
import { ridersOf, useNow, useUnseen, waitsForMe, type BolsaMesa } from "@/games/bolsa/mesa";
import { Coin } from "@/games/bolsa/Moedas";
import { Pregao, Wallet, type BolsaPick } from "@/games/bolsa/Pregao";
import { closesText, hottest, leftText, onAir, plain, SIDE_UI } from "@/games/bolsa/util";
import { ValeBar } from "@/games/bolsa/Vale";
import { inviteText, inviteUrl, useShare, useTurma, type TurmaScreenView } from "@/turma/client";
import { mesaDaTurma, missingPeople, whoInTurma } from "@/turma/mesa";
import { monthName, nextMonthName, seasonText } from "@/turma/prazos";
import { newMesadas, useMark } from "@/turma/visita";
import { useTone } from "@/ui/play";
import { Barrado, Loading } from "../parts";
import { AvisoDiario, useAvisoDaTurma } from "./Aviso";
import { Resumo } from "./Resumo";
import { Gallery, Mesada, SeasonPodium } from "./Temporada";
import { TiminhoCard } from "./TiminhoCard";

/** A página da turma: o que espera você, o palpite mais quente, os outros e o placar da temporada. */
export function TurmaScreen({ id }: { id: string }) {
  const turma = useTurma(id);
  const { view } = turma;
  useTone(view && !turma.fatal ? "noite" : null);
  if (turma.fatal) return <Barrado error={turma.fatal} />;
  if (!view) return <Loading label="Abrindo o pregão…" />;
  return <Aberta id={id} view={view} turma={turma} />;
}

function Aberta({ id, view, turma }: { id: string; view: TurmaScreenView; turma: ReturnType<typeof useTurma> }) {
  const now = useNow(turma.serverNow);
  const me = view.people.find((p) => p.id === view.me)!;
  const podium = useMark(`deresenha:turma-podio:${id}`);
  const { last } = view;
  // O pódio espera cada um voltar. Quem entrou depois da virada não estava nele.
  const newPodium = last !== null && podium.ready && podium.mark !== last.key && last.at > me.joinedAt;
  const crown = podium.ready && !newPodium;
  const who = useMemo(() => whoInTurma(view, crown), [view, crown]);
  const mesa = mesaDaTurma(view, turma, who);
  const { b } = mesa;
  const news = useUnseen(`turma:${id}`, b.palpites, me.joinedAt);
  const [open, setOpen] = useState<{ pick: BolsaPick } | null>(null);
  const [creating, setCreating] = useState(false);
  const [, setVale] = useState(false);
  const close = useCallback(() => setOpen(null), []);
  const closeCreate = useCallback(() => setCreating(false), []);
  const [showPodium, setShowPodium] = useState(false);
  const { save: savePodium } = podium;
  const lastKey = last?.key;
  const closePodium = useCallback(() => {
    if (lastKey) savePodium(lastKey);
    setShowPodium(false);
  }, [lastKey, savePodium]);

  const live = b.palpites.filter(onAir);
  const results = news.unseen.filter((p) => p.phase === "resolvido").length;
  // Saldo novo e placar contariam o resultado antes de a gangorra cair.
  const holding = !news.ready || results > 0;
  const waiting = live.filter(waitsForMe);
  const mesada = useMesada(id, view, me.joinedAt, now, news.ready && podium.ready ? newPodium || results > 0 : null);
  // O que já está na chamada de cima não se repete embaixo.
  const called = results === 0 && waiting.length === 1 ? waiting[0] : null;
  const hot = hottest(live.filter((p) => !waiting.includes(p)));
  const rest = live.filter((p) => p !== hot && p !== called).sort((x, y) => Number(waitsForMe(y)) - Number(waitsForMe(x)) || x.closesAt - y.closesAt);
  const missing = missingPeople(view);

  return (
    <div className="mx-auto max-w-[1040px] overflow-x-clip px-4 pt-2 pb-16">
      <header className="phase-stage grid gap-1">
        <div className="flex items-start justify-between gap-4">
          <h1 className="min-w-0 [overflow-wrap:anywhere]">{view.name}</h1>
          {!holding && <Wallet value={b.balance} />}
        </div>
        <div className="flex items-center justify-between gap-4 text-[15px]">
          <p className="text-[var(--fg-2)]">{seasonText(view.season, now)}</p>
          <Link href={`/turma/${id}/conta`} className="min-h-11 shrink-0 content-center font-semibold underline underline-offset-4">
            Ajustes
          </Link>
        </div>
      </header>
      {turma.offline && (
        <p role="status" className="mb-2 rounded-2xl bg-[var(--card)] px-4 py-3 font-semibold">
          Não deu para falar com o DeResenha. Tentando de novo…
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-9 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-4">
          {/* Um momento por vez: primeiro o pódio, depois os resultados, e só então a mesada. */}
          {newPodium ? (
            <Call tone="gema" piece="estrela" mood="happy" title={`Acabou ${monthName(last.key)}!`} hint="Toque para ver quem levou a coroa" onClick={() => setShowPodium(true)} />
          ) : results > 0 ? (
            <Call tone="gema" piece="estrela" mood="wow" title={results === 1 ? "Saiu um resultado!" : "Enquanto você esteve fora"} hint={results === 1 ? "Toque para ver a gangorra cair" : `Saíram ${results} resultados. Toque para ver`} onClick={() => setOpen({ pick: null })} />
          ) : waiting.length > 0 ? (
            <Call tone="ceu" piece="pino" mood="sus" title="Aconteceu ou não?" hint={waiting.length === 1 ? waiting[0]!.text : `${waiting.length} palpites esperam a sua resposta`} onClick={() => setOpen({ pick: waiting[0]!.id })} />
          ) : null}
          {mesada && !holding && !newPodium && <Mesada {...mesada} />}
          {!holding && <ValeBar mesa={mesa} now={now} onSheet={setVale} />}

          {hot ? (
            <Hot p={hot} mesa={mesa} now={now} quiet={newPodium || results > 0 || waiting.length > 0} still={open !== null} onOpen={() => setOpen({ pick: hot.id })} />
          ) : (
            <Empty view={view} now={now} quiet={newPodium || results > 0 || waiting.length > 0} waiting={live.filter((p) => p.phase !== "aberto").length} missing={missing} blocked={mesa.novo.blocked} about={live.some((p) => p.aboutMe)} onCreate={() => setCreating(true)} />
          )}

          {rest.length > 0 && (
            <ul aria-label="Outros palpites" className="border-t-2 border-[var(--line)]">
              {rest.map((p) => (
                <PalpiteRow key={p.id} p={p} now={now} onOpen={() => setOpen({ pick: p.id })} />
              ))}
            </ul>
          )}
          {hot && !mesa.novo.blocked && (
            <button className="btn btn-ghost" onClick={() => setCreating(true)}>
              Criar um palpite
            </button>
          )}
          {hot && mesa.novo.blocked && (
            <p className="text-center text-[15px] text-balance text-[var(--fg-2)]">
              {missing > 0 ? `${missing === 1 ? "Falta 1 pessoa" : `Faltam ${missing} pessoas`} para criar palpite novo. O que já está no ar continua valendo.` : mesa.novo.blocked}
            </p>
          )}
          {hot && missing > 0 && <Chamar view={view} className="btn btn-ghost" />}
        </div>

        <div className="grid min-w-0 content-start gap-7">
          <TiminhoCard id={id} />
          <Placar view={view} holding={holding} crown={crown} />
          {!holding && crown && missing === 0 && <Resumo view={view} now={now} />}
          {crown && <Gallery list={view.gallery} podiumKey={last?.key ?? null} onPodium={() => setShowPodium(true)} />}
          <Lembrete id={id} />
          <Log view={view} />
        </div>
      </div>

      <AnimatePresence>{open && <Pregao key="pregao" mesa={mesa} news={news} first={open.pick} onClose={close} />}</AnimatePresence>
      <AnimatePresence>{showPodium && last && <SeasonPodium key="podio" r={last} view={view} onClose={closePodium} />}</AnimatePresence>
      <CreateSheet mesa={mesa} open={creating} onClose={closeCreate} onDone={closeCreate} />
    </div>
  );
}

/**
 * A mesada que chegou desde a última visita. Fica na tela até a pessoa sair, e as moedas só caem se
 * não houver nada maior para ver. `bigger` nulo: ainda não dá para saber.
 */
function useMesada(id: string, view: TurmaScreenView, joinedAt: number, now: number, bigger: boolean | null) {
  const { mark, ready, save } = useMark(`deresenha:turma-mesada:${id}`);
  const [shown, setShown] = useState<{ count: number; total: number; rain: boolean } | null>(null);
  // O que era maior no começo da visita continua valendo depois de visto.
  const had = useRef(false);
  if (bigger) had.current = true;
  const fresh = ready && bigger === false ? newMesadas(view.bolsa.extrato, joinedAt, mark === null ? null : Number(mark), now) : null;
  const at = fresh?.last;
  useEffect(() => {
    if (!fresh) return;
    setShown({ count: fresh.count, total: fresh.total, rain: !had.current });
    save(String(fresh.last));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, save]);
  return shown;
}

/** O que espera esta pessoa. Só um por vez, o mais importante. */
function Call({ tone, piece, mood, title, hint, onClick }: { tone: "gema" | "ceu"; piece: React.ComponentProps<typeof Piece>["kind"]; mood: React.ComponentProps<typeof Piece>["mood"]; title: string; hint: string; onClick: () => void }) {
  return (
    <button className="flex min-h-[76px] w-full items-center gap-3 rounded-[22px] px-4 py-3 text-left text-[var(--color-tinta)] active:translate-y-[3px]" style={{ background: `var(--color-${tone})`, boxShadow: `0 5px 0 var(--color-${tone}-d)` }} aria-haspopup="dialog" onClick={onClick}>
      <Piece kind={piece} mood={mood} size={52} alive />
      <span className="min-w-0 flex-1 leading-tight">
        <b className="font-display block text-[21px] leading-tight font-black">{title}</b>
        <span className="text-[15px] font-semibold [overflow-wrap:anywhere]">{hint}</span>
      </span>
    </button>
  );
}

const stateText = (p: PalpiteView, now: number) =>
  p.phase === "aberto" ? closesText(p.closesAt, now) : p.phase === "votacao" ? "a turma está votando" : p.phase === "aviso" ? "dizem que já aconteceu" : "esperando a turma dizer o que houve";

/** `quiet`: tem algo mais importante em cima, então o botão não disputa. `still`: o pregão está aberto por cima, e só ele grita. */
function Hot({ p, mesa, now, quiet, still, onOpen }: { p: PalpiteView; mesa: BolsaMesa; now: number; quiet: boolean; still: boolean; onOpen: () => void }) {
  return (
    <section className="grid gap-2 pt-2" aria-label="Palpite mais quente">
      <h2 className="font-display text-center text-[clamp(24px,6.6vw,32px)] leading-[1.12] font-black text-balance [overflow-wrap:anywhere]">{p.text}</h2>
      <p className="text-center text-[15px] text-[var(--fg-2)]">{stateText(p, now).replace(/^./, (c) => c.toUpperCase())}</p>
      <div className="mx-auto w-full max-w-[400px] pt-4">
        <Gangorra key={p.id} chance={p.chance ?? 50} riders={ridersOf(p, mesa.b, mesa.who)} still={still} />
      </div>
      <button className={`btn mt-2 ${quiet ? "btn-ghost" : "btn-gema"}`} onClick={onOpen}>
        {p.phase !== "aberto" ? "Ver o palpite" : p.mine ? "Apostar mais ou pular fora" : "Apostar"}
      </button>
    </section>
  );
}

function PalpiteRow({ p, now, onOpen }: { p: PalpiteView; now: number; onOpen: () => void }) {
  return (
    <li className="border-b-2 border-[var(--line)]">
      <button className="flex min-h-[68px] w-full items-center gap-3.5 py-3 text-left" aria-haspopup="dialog" onClick={onOpen}>
        <span className="num w-[58px] shrink-0 text-center text-[23px]" style={{ color: p.chance === null ? undefined : p.chance >= 50 ? "var(--color-gema)" : "var(--color-ceu)" }}>
          {p.chance === null ? "?" : `${Math.round(p.chance)}%`}
        </span>
        <span className="min-w-0 flex-1">
          <b className="block leading-snug [overflow-wrap:anywhere]">{p.text}</b>
          <span className="block text-[14px] text-[var(--fg-2)]">{p.aboutMe ? "É sobre você" : p.mine ? `Você pôs ${plain(p.mine.paid)} no ${SIDE_UI[p.mine.side].label}, ${stateText(p, now)}` : stateText(p, now).replace(/^./, (c) => c.toUpperCase())}</span>
        </span>
        {p.mine && <Coin className="size-6 shrink-0" />}
      </button>
    </li>
  );
}

function Empty({ view, now, quiet, waiting, missing, blocked, about, onCreate }: { view: TurmaScreenView; now: number; quiet: boolean; /** Palpites sem resposta. */ waiting: number; missing: number; blocked: string | null; /** Só tem palpite sobre esta pessoa. */ about: boolean; onCreate: () => void }) {
  const ghost = quiet ? "btn btn-ghost" : "btn btn-gema";
  // Primeiros palpites depois de uma virada.
  const fresh = !view.first && view.bolsa.palpites.length === 0 && !view.closing;
  return (
    <section className="grid gap-4 pt-3 text-center">
      <div className="mx-auto w-full max-w-[380px]">
        <Gangorra chance={50} riders={[]} label={false} still />
      </div>
      <h2 className="font-display text-[clamp(24px,6.6vw,32px)] leading-[1.12] font-black text-balance">
        {missing > 0 ? blocked : blocked ? "A temporada está fechando" : about ? "A turma só fala de você" : fresh ? `Começou ${monthName(view.season.key)}!` : "O que será que vai acontecer esta semana?"}
      </h2>
      {missing > 0 ? (
        <>
          <p className="text-balance">Mande o convite no grupo. Quem tocar no link escolhe um boneco e já entra.</p>
          <Chamar view={view} className={ghost} />
        </>
      ) : blocked ? (
        <p className="text-balance">
          {waiting > 0 ? "O que ficar sem resposta volta para quem apostou. " : ""}
          {now < view.season.end ? `O campeão sai em ${leftText(view.season.end - now)}. ` : ""}
          Palpite novo, só em {nextMonthName(view.season.key)}.
        </p>
      ) : (
        <>
          {fresh && <p className="text-balance">Todo mundo recomeçou igual, com {plain(view.start)} resenhas. Quem abre o primeiro palpite?</p>}
          <button className={ghost} onClick={onCreate}>
            Criar um palpite
          </button>
        </>
      )}
    </section>
  );
}

/** Botão do convite. Sem compartilhar nem copiar (sem https), mostra o link para copiar na mão. */
export function Chamar({ view, className }: { view: TurmaScreenView; className: string }) {
  const { copied, share } = useShare();
  const [shown, setShown] = useState(false);
  return (
    <>
      <button className={className} onClick={async () => setShown(!(await share(inviteText(view.name), inviteUrl(view.invite))))}>
        {copied ? "Link copiado" : "Chamar a turma"}
      </button>
      {shown && <LinkBox url={inviteUrl(view.invite)} />}
    </>
  );
}
export const LinkBox = ({ url }: { url: string }) => <input className="input" readOnly value={url} aria-label="Link" onFocus={(e) => e.currentTarget.select()} />;

function Placar({ view, holding, crown }: { view: TurmaScreenView; holding: boolean; crown: boolean }) {
  const rows = view.bolsa.ranking.filter((r) => view.people.some((p) => p.id === r.conta));
  const pos = (v: number) => rows.filter((r) => r.balance > v).length + 1;
  // Com todo mundo igual não há primeiro lugar.
  const flat = rows.every((r) => r.balance === rows[0]?.balance);
  const betting = view.bolsa.palpites.some((p) => !isClosed(p) && p.total > 0);
  return (
    <section className="grid gap-3" aria-labelledby="placar">
      <h2 id="placar">Placar da temporada</h2>
      {holding ? (
        <p className="text-[var(--fg-2)]">Aparece depois que você vir o resultado.</p>
      ) : (
        <>
          <ol className="grid gap-1">
            {rows.map((r) => {
              const p = view.people.find((x) => x.id === r.conta)!;
              const mine = r.conta === view.me;
              return (
                <li key={r.conta} className={`flex min-h-[52px] items-center gap-3 rounded-2xl px-3 ${mine ? "bg-[var(--card)]" : ""}`}>
                  {!flat && <span className="num w-5 text-center text-[var(--fg-2)]">{pos(r.balance)}</span>}
                  <Piece kind={p.piece} accessory={crown && view.crowned.includes(p.id) ? "coroa" : p.accessory} mood={!flat && pos(r.balance) === 1 ? "happy" : "neutral"} size={36} />
                  <b className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">{mine ? `${p.nickname} (você)` : p.nickname}</b>
                  <span className="num text-[19px]">{plain(r.balance)}</span>
                </li>
              );
            })}
          </ol>
          {betting && <p className="text-[14px] text-[var(--fg-2)]">O que está apostado agora só muda o placar no resultado.</p>}
        </>
      )}
      {missingPeople(view) === 0 && <Chamar view={view} className="min-h-11 justify-self-start font-semibold underline underline-offset-4" />}
    </section>
  );
}

const savedKey = (id: string) => `deresenha:turma-link:${id}`;
export const markSaved = (id: string) => {
  try {
    localStorage.setItem(savedKey(id), "1");
  } catch {}
};
const avisoKey = (id: string) => `deresenha:turma-aviso:${id}`;
/** Um pedido por vez: primeiro guardar o acesso, depois ligar o aviso. Os dois moram em Ajustes. */
function Lembrete({ id }: { id: string }) {
  const [saved, setSaved] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      setSaved(localStorage.getItem(savedKey(id)) !== null);
    } catch {}
  }, [id]);
  if (saved === null) return null;
  return saved ? <PedirAviso id={id} /> : <SaveAccess id={id} onDone={() => setSaved(true)} />;
}

function PedirAviso({ id }: { id: string }) {
  const push = useAvisoDaTurma(id);
  const { mark, ready, save } = useMark(avisoKey(id));
  // Quem acabou de ligar vê que ligou; na próxima visita, some.
  const [asked, setAsked] = useState(false);
  const can = push.state === "off" || push.state === "ios-install";
  useEffect(() => {
    if (can) setAsked(true);
  }, [can]);
  if (!ready || mark !== null || !asked) return null;
  return (
    <section className="grid gap-3 border-t-2 border-[var(--line)] pt-5" aria-label="Aviso no celular">
      <AvisoDiario id={id} push={push} />
      {can && (
        <button className="min-h-11 justify-self-start font-semibold underline underline-offset-4" onClick={() => save("1")}>
          Agora não
        </button>
      )}
    </section>
  );
}

/** Sem senha, o link pessoal é o único jeito de voltar: lembra até a pessoa guardar ou dispensar. */
function SaveAccess({ id, onDone }: { id: string; onDone: () => void }) {
  return (
    <section className="grid gap-2 border-t-2 border-[var(--line)] pt-5">
      <h2 className="text-[20px]">Guarde o seu acesso</h2>
      <p>Aqui não tem senha. Se você trocar de celular ou limpar o navegador, só volta com o seu link pessoal.</p>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <Link href={`/turma/${id}/conta#link`} className="btn btn-ghost btn-small">
          Guardar meu link
        </Link>
        <button
          className="min-h-11 font-semibold underline underline-offset-4"
          onClick={() => {
            markSaved(id);
            onDone();
          }}
        >
          Agora não
        </button>
      </div>
    </section>
  );
}

function logText(e: TurmaEvent, view: TurmaScreenView): string | null {
  const name = e.person === view.me ? "Você" : (view.people.find((p) => p.id === e.person)?.nickname ?? "Alguém");
  switch (e.kind) {
    case "entrou":
      return `${name} entrou na turma.`;
    case "saiu":
      return "Alguém saiu da turma.";
    case "dono":
      return `${name} agora cuida da turma.`;
    case "nome":
      return "A turma mudou de nome.";
    case "link":
      return `${name} recebeu um link novo para entrar na conta.`;
    case "convite":
      return "O convite mudou. O link antigo não vale mais.";
    case "temporada":
      return "Começou uma temporada nova.";
  }
}
function Log({ view }: { view: TurmaScreenView }) {
  const last = view.log.slice(-3).reverse();
  if (last.length === 0) return null;
  return (
    <section className="grid gap-2 border-t-2 border-[var(--line)] pt-5" aria-labelledby="log">
      <h2 id="log" className="text-[20px]">
        Na turma
      </h2>
      <ul className="grid gap-1.5 text-[15px] text-[var(--fg-2)]">
        {last.map((e) => (
          <li key={e.n} className="[overflow-wrap:anywhere]">{logText(e, view)}</li>
        ))}
      </ul>
    </section>
  );
}
