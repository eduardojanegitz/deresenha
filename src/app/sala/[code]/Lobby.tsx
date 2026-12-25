"use client";

import { AnimatePresence, motion } from "motion/react";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { SeasonPicker } from "@/brand/SeasonPicker";
import { getGame } from "@/games/registry";
import type { AutoMood } from "@/rooms/auto";
import { minPlayersFor, type RoomView } from "@/rooms/room";
import { ErrorNote, Sheet } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { AutoOver, AutoSetup, rulesFor } from "./Automatico";
import { BolsaCard, BolsaInvite } from "./Bolsa";
import { GamePicker } from "./GamePicker";
import { GameSettings, rulesSummary, themesSummary, useGameSetup, type GameSetup } from "./GameSettings";
import { MissionsCard } from "./Missions";
import { PushRow } from "./RoomAlerts";
import { NightCard } from "./RoomExtras";
import type { Room } from "./RoomScreen";
import { CodeTiles, GAME_NAME, GAME_PIECE, LeaveSheet, SwitchRow } from "./roomParts";
import { FigurinhasSheet, resumoBaralho } from "./TiminhoRoom";
import { useAbrirTreino } from "./TiminhoTreino";
import { cabeTurma, resumoTurma, TurmaSheet } from "./TurmaDaSala";
import { TIMINHO } from "@/content/timinho";

/**
 * Lobby da sala. De cima para baixo, na ordem em que a turma precisa: a mesa (código e quem
 * chegou), o que vamos jogar e, por fim, os extras. O botão principal fica sempre à vista.
 * No computador, a mesa e os extras vão para a esquerda e o jogo para a direita.
 */
export function Lobby({ view, room }: { view: RoomView; room: Room }) {
  const me = view.players.find((p) => p.id === view.me)!;
  const host = view.players.find((p) => p.id === view.hostId);
  const amHost = view.me === view.hostId;
  const active = view.players.filter((p) => !p.left);
  const setup = useGameSetup(view);
  const [tab, setTab] = useState<"jogo" | "auto">("jogo");
  const [mood, setMood] = useState<AutoMood>("amigos");
  const [minutes, setMinutes] = useState(90);
  const [leaving, setLeaving] = useState(false);
  const { play } = useSound();
  const count = useRef(active.length);
  useEffect(() => {
    if (active.length > count.current) play("join");
    count.current = active.length;
  }, [active.length, play]);

  const missing = minPlayersFor(view) - active.length;
  const auto = amHost && tab === "auto";

  return (
    <div className="pt-4">
      <div className="grid items-start gap-6 lg:grid-cols-[420px_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-8">
        <div className="grid gap-4">
          {view.auto?.stage === "over" && <AutoOver view={view} />}
          <Table view={view} room={room} />
        </div>

        <div className="grid gap-4 lg:row-span-2">
          {amHost && (
            <div className="grid grid-cols-2 gap-1 rounded-[20px] bg-[var(--color-sup-2)] p-1" role="group" aria-label="Como vai ser a noite">
              {(
                [
                  ["jogo", "Escolher o jogo"],
                  ["auto", "Noite no automático"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                  className={`min-h-12 rounded-2xl px-2 font-display text-[15px] leading-tight font-extrabold ${tab === id ? "bg-white text-[var(--color-tinta)] shadow-[0_3px_0_var(--line)]" : "text-[var(--fg-2)]"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {auto ? <AutoSetup mood={mood} setMood={setMood} minutes={minutes} setMinutes={setMinutes} /> : <GameCard view={view} room={room} setup={setup} />}
        </div>

        <div className="grid gap-4">
          <BolsaCard view={view} room={room} />
          <NightCard view={view} room={room} gameName={GAME_NAME} />
          {view.missionsResult && <MissionsCard view={view} room={room} />}
          <Extras view={view} room={room} />
          <button className="min-h-11 justify-self-center text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => setLeaving(true)}>
            Sair da sala
          </button>
        </div>
      </div>

      <div className="sticky-cta z-30 grid gap-2 lg:ml-[452px]">
          <ErrorNote message={room.actionError} />
          {auto ? (
            <button className="btn btn-gema" disabled={active.length < 2 || room.pending} onClick={() => room.act({ type: "auto", action: { type: "plan", mood, minutes } })}>
              {active.length < 2 ? "Falta 1 pessoa para montar" : "Montar a noite"}
            </button>
          ) : amHost ? (
            <button className="btn btn-gema" disabled={missing > 0 || room.pending} onClick={() => room.act({ type: "start" })}>
              {missing > 0 ? (missing === 1 ? "Falta 1 pessoa para começar" : `Faltam ${missing} pessoas para começar`) : "Começar partida"}
            </button>
          ) : (
            <>
              {host && !host.online ? (
                <button className="btn btn-ghost" onClick={() => room.act({ type: "claim-host" })}>
                  {host.nickname} está sem sinal. Assumir o comando
                </button>
              ) : (
                me.ready && <p className="text-center text-[15px] font-semibold">Tudo certo. {host?.nickname ?? "Quem comanda"} começa a partida.</p>
              )}
              <button className={`btn ${me.ready ? "btn-ghost" : "btn-gema"}`} onClick={() => room.act({ type: "set-ready", ready: !me.ready })}>
                {me.ready ? "Não estou pronto" : "Estou pronto"}
              </button>
            </>
          )}
      </div>
      <LeaveSheet open={leaving} onClose={() => setLeaving(false)} room={room} amHost={amHost} />
    </div>
  );
}

/* ---------- a mesa: código, convite e quem chegou ---------- */

function Table({ view, room }: { view: RoomView; room: Room }) {
  const amHost = view.me === view.hostId;
  const active = view.players.filter((p) => !p.left);
  const nightTop = Math.max(0, ...Object.values(view.night.scores));
  const [target, setTarget] = useState<string | null>(null);
  const closeTarget = useCallback(() => setTarget(null), []);
  const t = target ? view.players.find((p) => p.id === target) : null;
  const { url, copied, share } = useInvite(view.code);
  const [svg, setSvg] = useState("");
  useEffect(() => {
    if (!url) return;
    QRCode.toString(url, { type: "svg", margin: 1, color: { dark: "#14241E", light: "#FFFFFF" } }).then(setSvg, () => setSvg(""));
  }, [url]);

  return (
    <section data-tone="noite" className="grid gap-5 rounded-[32px] bg-[var(--color-noite-2)] px-4 pt-5 pb-5 text-[var(--fg)] shadow-[0_7px_0_var(--color-noite-3)]" aria-label="Sala">
      <RoomTitle view={view} room={room} />
      <div className="flex items-center justify-between gap-2">
        <CodeTiles code={view.code} big />
        {svg && <div className="size-[clamp(64px,20vw,84px)] shrink-0 overflow-hidden rounded-2xl bg-white p-1  [&_svg]:size-full" role="img" aria-label="QR Code para entrar na sala" dangerouslySetInnerHTML={{ __html: svg }} />}
      </div>

      <ul className="grid grid-cols-4 gap-x-1 gap-y-4 sm:grid-cols-5 lg:grid-cols-4" aria-label={`Quem está na sala: ${active.length}`}>
        <AnimatePresence initial={false}>
          {active.map((p) => {
            const medals = view.night.scores[p.id] ?? 0;
            const isHost = p.id === view.hostId;
            const online = p.online || p.id === view.me;
            const status = !online ? "sem sinal" : isHost ? "comanda" : p.ready ? "pronto" : "chegou";
            return (
              <motion.li key={p.id} layout className="min-w-0" initial={{ opacity: 0, y: -18, scale: 0.8 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ type: "spring", stiffness: 420, damping: 26 }}>
                <button
                  className="grid w-full justify-items-center gap-0.5 rounded-2xl py-1 disabled:cursor-default"
                  disabled={!amHost || p.id === view.me}
                  onClick={() => setTarget(p.id)}
                  aria-label={`${p.nickname}, ${status}${medals ? `, ${medals} ${medals === 1 ? "medalha" : "medalhas"}` : ""}`}
                >
                  <span className="relative">
                    <Piece kind={p.piece} mood={!online ? "sleep" : p.ready || isHost ? "happy" : "neutral"} size={52} alive={online} accessory={medals > 0 && medals === nightTop ? "coroa" : p.accessory} />
                    {medals > 0 && <span className="num absolute -right-3 bottom-0 grid h-6 min-w-6 place-items-center rounded-full bg-[var(--color-gema)] px-1 text-[13px] text-[var(--color-tinta)]">{medals}</span>}
                  </span>
                  <b className="w-full truncate text-center text-[14px] leading-tight">{p.id === view.me ? "Você" : p.nickname}</b>
                  <span className={`text-[13px] leading-tight ${status === "pronto" ? "font-bold text-[var(--color-menta)]" : "text-[var(--fg-2)]"}`}>{status}</span>
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
        {active.length < view.cap && (
          <motion.li layout className="min-w-0">
            <button className="grid w-full justify-items-center gap-0.5 rounded-2xl py-1" onClick={share}>
              <span className="grid size-[52px] place-items-center rounded-full border-[2.5px] border-dashed border-[var(--fg-2)] text-[26px] leading-none font-bold" aria-hidden="true">
                +
              </span>
              <b className="text-[14px] leading-tight">Convidar</b>
              <span className="text-[13px] leading-tight text-[var(--fg-2)]" role="status">
                {copied ? "link copiado" : "mandar link"}
              </span>
            </button>
          </motion.li>
        )}
      </ul>

      <Sheet open={!!t} onClose={closeTarget} title={t?.nickname ?? ""} piece={t ? <Piece kind={t.piece} size={44} /> : null}>
        <div className="grid gap-2.5">
          <button className="btn" onClick={() => t && room.act({ type: "transfer-host", playerId: t.id }).then(closeTarget)}>
            Passar o comando da sala
          </button>
          <button className="btn btn-rosa" onClick={() => t && room.act({ type: "kick", playerId: t.id }).then(closeTarget)}>
            Remover da sala
          </button>
          <button className="btn border-2 border-[var(--color-linha)] !bg-white !text-[var(--color-tinta)] !shadow-none" onClick={closeTarget}>
            Cancelar
          </button>
        </div>
      </Sheet>
    </section>
  );
}

function useInvite(code: string) {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => setUrl(`${window.location.origin}/sala/${code}`), [code]);
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: "DeResenha", text: `Entra na minha sala do DeResenha: ${code}`, url });
        return;
      } catch (e) {
        // Fechou a janela de compartilhar de propósito: não mexe no que está copiado.
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {}
  };
  return { url, copied, share };
}

/** Nome da sala. Quem comanda toca em "Dar um nome" e escreve ali mesmo. */
function RoomTitle({ view, room }: { view: RoomView; room: Room }) {
  const amHost = view.me === view.hostId;
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(view.name ?? "");
  const cancelled = useRef(false);
  const save = () => {
    setEditing(false);
    if (!cancelled.current && text.trim() !== (view.name ?? "")) void room.act({ type: "rename", name: text.trim() }, { quiet: true });
  };
  if (editing)
    return (
      <input
        className="input"
        autoFocus
        value={text}
        maxLength={32}
        placeholder="Ex.: Resenha de sexta"
        aria-label="Nome da sala"
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === "Escape") cancelled.current = true;
          if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
        }}
      />
    );
  return (
    <div className="flex min-h-11 items-center justify-between gap-3">
      <h1 className="min-w-0 text-[22px] [overflow-wrap:anywhere]">{view.name ?? "Entre com o código"}</h1>
      {amHost && (
        <button
          className="min-h-11 shrink-0 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4"
          onClick={() => {
            cancelled.current = false;
            setText(view.name ?? "");
            setEditing(true);
          }}
        >
          {view.name ? "Mudar nome" : "Dar um nome"}
        </button>
      )}
    </div>
  );
}

/* ---------- o jogo escolhido ---------- */

function GameCard({ view, room, setup }: { view: RoomView; room: Room; setup: GameSetup }) {
  const amHost = view.me === view.hostId;
  const g = getGame(view.game)!;
  const [picking, setPicking] = useState(false);
  const [rules, setRules] = useState(false);
  const [open, setOpen] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);
  const closeRules = useCallback(() => setRules(false), []);
  // No computador sobra espaço: os ajustes já aparecem abertos.
  useEffect(() => setOpen(window.matchMedia("(min-width: 1024px)").matches), []);
  const themes = themesSummary(setup);
  const summary = rulesSummary(view);
  const link = "min-h-11 text-[15px] font-semibold underline underline-offset-4";

  return (
    <>
      <section className="card overflow-hidden rounded-[28px]" aria-label="Jogo escolhido">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 py-5 text-[var(--color-tinta)]" style={{ background: g.tint }} aria-live="polite">
          <div className="grid gap-1.5">
            <h2 className="text-[clamp(26px,7vw,34px)] font-black [overflow-wrap:anywhere]">{GAME_NAME[view.game]}</h2>
            <p className="leading-snug">{g.tagline}</p>
          </div>
          <Piece key={view.game} kind={GAME_PIECE[view.game]} mood="happy" size={92} alive className="hop" />
        </div>
        <div className="grid gap-3 px-5 pt-4 pb-4">
          <p className="text-[15px] leading-snug">
            <span className="block first-letter:uppercase">{summary}</span>
            {themes && <span className="muted block">{themes}</span>}
          </p>
          {amHost ? (
            <>
              <button className="btn btn-ceu" onClick={() => setPicking(true)}>
                Trocar de jogo
              </button>
              <div className="flex justify-between gap-3">
                <button className={link} onClick={() => setRules(true)}>
                  Como joga
                </button>
                <button className={link} aria-expanded={open} aria-controls="ajustes" onClick={() => setOpen((v) => !v)}>
                  {open ? "Fechar ajustes" : "Ajustar a partida"}
                </button>
              </div>
            </>
          ) : (
            <button className={`${link} justify-self-start`} onClick={() => setRules(true)}>
              Como joga
            </button>
          )}
        </div>
        {amHost && open && (
          <div id="ajustes" className="border-t-2 border-[var(--line)] px-5 pt-5 pb-6">
            <GameSettings view={view} room={room} setup={setup} />
          </div>
        )}
      </section>
      {amHost && <GamePicker open={picking} onClose={closePicker} view={view} room={room} />}
      <Sheet open={rules} onClose={closeRules} title={GAME_NAME[view.game]} piece={<Piece kind={GAME_PIECE[view.game]} mood="happy" size={44} />}>
        <ol className="grid list-decimal gap-2 pl-5">
          {rulesFor(g).map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ol>
        <button className="btn btn-gema" onClick={closeRules}>
          Entendi
        </button>
      </Sheet>
    </>
  );
}

/* ---------- extras: uma linha para cada ---------- */

function Extras({ view, room }: { view: RoomView; room: Room }) {
  const amHost = view.me === view.hostId;
  const [sheet, setSheet] = useState<"tv" | "missoes" | "bolsa" | "visual" | "figurinhas" | "turma" | null>(null);
  const close = useCallback(() => setSheet(null), []);
  const treinar = useAbrirTreino();
  const [host, setHost] = useState("");
  useEffect(() => setHost(window.location.host), []);
  const running = !!view.missions;
  // Missões distribuídas: a folha já cumpriu o papel dela.
  useEffect(() => {
    if (running) setSheet((s) => (s === "missoes" ? null : s));
  }, [running]);

  return (
    <section className="card rounded-[24px] px-4 py-1.5" aria-label="Mais para a noite">
      <ul className="divide-y-2 divide-[var(--line)]">
        {treinar && <Row piece="capsula" title={`Jogar o ${TIMINHO.name}`} hint="Monte um time com a turma e encare sete jogos" onClick={treinar} />}
        {view.baralho && <Row piece="bolota" title="Figurinhas da turma" hint={resumoBaralho(view.baralho)} onClick={() => setSheet("figurinhas")} />}
        {cabeTurma(view) && <Row piece="capsula" title={view.turma ? "Figurinhas guardadas" : "Guardar as figurinhas"} hint={resumoTurma(view)} onClick={() => setSheet("turma")} />}
        <Row piece="estrela" title="Telão na TV" hint="Código, placar e pódio em tela grande" onClick={() => setSheet("tv")} />
        {amHost && !running && !view.missionsResult && <Row piece="pino" mood="sus" title="Missões secretas" hint="Um jogo escondido, a noite toda" onClick={() => setSheet("missoes")} />}
        {amHost && !view.bolsa && <Row piece="bolota" mood="wow" title="Bolsa da Resenha" hint="Apostas de mentira sobre a turma" onClick={() => setSheet("bolsa")} />}
        {amHost && (
          <li className="py-3">
            <SwitchRow piece="meialua" mood="sad" title="Prenda para o último" hint="Um mico no fim de cada partida" checked={view.penaltiesOn} onChange={(on) => room.act({ type: "set-penalties", on }, { quiet: true })} />
          </li>
        )}
        <Row piece="capsula" title="Visual do site" hint="Carnaval, praia, neon... só no seu aparelho" onClick={() => setSheet("visual")} />
        <PushRow code={view.code} token={room.creds?.token ?? null} amHost={amHost} />
      </ul>

      <TurmaSheet open={sheet === "turma"} onClose={close} view={view} room={room} />
      <FigurinhasSheet open={sheet === "figurinhas"} onClose={close} view={view} room={room} />
      <Sheet open={sheet === "tv"} onClose={close} title="Telão na TV" piece={<Piece kind="estrela" mood="happy" size={44} />}>
        <p>
          No navegador da TV, abra <b className="[overflow-wrap:anywhere]">{host}/tv</b> e digite <b>{view.code}</b>.
        </p>
        <p className="text-[var(--color-tinta-2)]">Este aparelho está ligado na TV por cabo ou espelhamento? Abra o telão por aqui.</p>
        <a className="btn btn-gema" href={`/tv/${view.code}`} target="_blank" rel="noopener">
          Abrir o telão
        </a>
        <button className="btn btn-ghost" onClick={close}>
          Fechar
        </button>
      </Sheet>
      <Sheet open={sheet === "visual"} onClose={close} title="Visual do site" piece={<Piece kind="capsula" mood="happy" size={44} />}>
        <SeasonPicker narrow />
        <button className="btn btn-gema" onClick={close}>
          Pronto
        </button>
      </Sheet>
      <Sheet open={sheet === "bolsa"} onClose={close} title="Bolsa da Resenha" piece={<Piece kind="bolota" mood="wow" size={44} />}>
        <BolsaInvite view={view} room={room} onDone={close} />
        <button className="btn btn-ghost" onClick={close}>
          Agora não
        </button>
      </Sheet>
      <Sheet open={sheet === "missoes"} onClose={close} title="Missões secretas" piece={<Piece kind="pino" mood="sus" size={44} />}>
        <MissionsCard view={view} room={room} bare />
        <button className="btn btn-ghost" onClick={close}>
          Agora não
        </button>
      </Sheet>
    </section>
  );
}

function Row({ piece, mood = "happy", title, hint, onClick }: { piece: React.ComponentProps<typeof Piece>["kind"]; mood?: React.ComponentProps<typeof Piece>["mood"]; title: string; hint: string; onClick: () => void }) {
  return (
    <li>
      <button className="flex w-full items-center gap-3 py-3 text-left" aria-haspopup="dialog" onClick={onClick}>
        <Piece kind={piece} mood={mood} size={40} />
        <span className="min-w-0 flex-1">
          <b className="block leading-tight">{title}</b>
          <span className="muted block text-[14px] leading-snug">{hint}</span>
        </span>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[var(--fg-2)]" aria-hidden="true">
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
    </li>
  );
}
