"use client";

import { useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { standings } from "@/engine/core";
import { getGame } from "@/games/registry";
import { AUTO_MINUTES, type AutoAction, type AutoMood } from "@/rooms/auto";
import type { RoomView } from "@/rooms/room";
import { ChipGroup, ErrorNote } from "@/ui/play";
import type { Room } from "./RoomScreen";

/** Noite no automático nos celulares: montar, conferir, ver o que vem a seguir e o campeão. */

export const MOOD_NAME: Record<AutoMood, string> = { familia: "Família", amigos: "Amigos", casal: "Casal", ousado: "Ousado (+18)" };
const MOOD_HINT: Record<AutoMood, string> = {
  familia: "Serve da criança à avó: sem temas de romance, balada ou confissão.",
  amigos: "De tudo um pouco: opinião, desenho, blefe e correria.",
  casal: "Jogos que funcionam a dois, puxando para romance e histórias de vocês.",
  ousado: "Só para adultos: romance, confissões, micos e as cartas ousadas do Verdade ou desafio.",
};
const hours = (m: number) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60}` : `${m / 60} h`);
/** Regras sem a parte de criar a sala e entrar pelo código: aqui todo mundo já entrou. */
export const rulesFor = (g: { rules: string[] }) => g.rules.filter((r) => !/cria (uma|a) sala|entra(m)? pelo código/i.test(r)).slice(0, 5);
const send = (room: Room, action: AutoAction) => room.act({ type: "auto", action });

/**
 * Segundos até a sala seguir sozinha. Quando o prazo passa, avisa o servidor: quem comanda na
 * hora, os outros um pouco depois (caso quem comanda esteja sem sinal).
 */
export function useAutoCountdown(view: RoomView, serverNow: () => number, onDue?: () => void) {
  const at = view.auto?.nextAt ?? null;
  const [left, setLeft] = useState<number | null>(null);
  const due = useRef(onDue);
  due.current = onDue;
  const now = useRef(serverNow);
  now.current = serverNow;
  const grace = view.me === view.hostId ? 300 : 2500;
  useEffect(() => {
    if (at === null) {
      setLeft(null);
      return;
    }
    let tries = 0;
    let lastTry = 0;
    const tick = () => {
      const ms = at - now.current();
      setLeft(Math.max(0, Math.ceil(ms / 1000)));
      // Se o aviso se perder (sem internet), tenta de novo com calma.
      if (ms < -grace - tries * 4000 && Date.now() - lastTry > 3000) {
        tries++;
        lastTry = Date.now();
        due.current?.();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [at, grace]);
  return left;
}

/* ---------- montar ---------- */

export function AutoCard({ view, room }: { view: RoomView; room: Room }) {
  const [open, setOpen] = useState(false);
  const [mood, setMood] = useState<AutoMood>("amigos");
  const [minutes, setMinutes] = useState(90);
  const people = view.players.filter((p) => !p.left).length;
  return (
    <section className="card grid gap-4 rounded-[24px] p-4" aria-label="Noite no automático">
      <div className="flex items-center gap-3">
        <Piece kind="capsula" mood="happy" size={44} />
        <div>
          <h2 className="text-xl">Noite no automático</h2>
          <p className="muted text-[15px]">Diga o clima e o tempo. A sala escolhe os jogos, emenda um no outro e fecha com uma grande final.</p>
        </div>
      </div>
      {open ? (
        <>
          <ChipGroup label="Clima" options={(Object.keys(MOOD_NAME) as AutoMood[]).map((m) => ({ value: m, label: MOOD_NAME[m] }))} value={[mood]} onToggle={setMood} />
          <p className="muted -mt-1 text-[15px]">{MOOD_HINT[mood]}</p>
          <ChipGroup label="Quanto tempo vocês têm" options={AUTO_MINUTES.map((m) => ({ value: m, label: hours(m) }))} value={[minutes]} onToggle={setMinutes} />
          <button className="btn btn-gema" disabled={people < 2 || room.pending} onClick={() => send(room, { type: "plan", mood, minutes })}>
            Montar a noite
          </button>
          {people < 2 && <p className="muted text-center text-[14px]">Precisa de pelo menos 2 pessoas na sala.</p>}
        </>
      ) : (
        <button className="btn btn-gema" onClick={() => setOpen(true)}>
          Escolher clima e tempo
        </button>
      )}
    </section>
  );
}

/* ---------- a sequência ---------- */

function Steps({ view, room, from }: { view: RoomView; room: Room; from: number }) {
  const a = view.auto!;
  const amHost = view.me === view.hostId;
  return (
    <ol className="grid gap-2">
      {a.steps.map((x, i) => {
        const g = getGame(x.game);
        if (i < from || !g) return null;
        return (
          <li key={`${i}-${x.game}`} className={`flex items-center gap-3 rounded-[18px] px-3 py-2 ${x.final ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "card"}`}>
            <Piece kind={g.piece} mood={x.final ? "happy" : "neutral"} size={38} accessory={x.final ? "coroa" : null} />
            <span className="min-w-0 flex-1">
              <b className="block leading-tight">{g.name}</b>
              <span className={`text-[14px] ${x.final ? "" : "text-[var(--fg-2)]"}`}>
                {x.final ? "Grande final, medalhas em dobro" : `Uns ${x.minutes} min`}
              </span>
            </span>
            {amHost && (
              <button className="min-h-11 shrink-0 px-2 text-[15px] font-semibold underline underline-offset-4" disabled={room.pending} aria-label={`Trocar ${g.name} por outro jogo`} onClick={() => send(room, { type: "swap", index: i })}>
                Trocar
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** Tela que troca o lobby enquanto a noite está ligada: conferir a sequência ou o próximo jogo. */
export function AutoLobby({ view, room, onLeave }: { view: RoomView; room: Room; onLeave: () => void }) {
  const a = view.auto!;
  const amHost = view.me === view.hostId;
  const host = view.players.find((p) => p.id === view.hostId);
  const left = useAutoCountdown(view, room.serverNow, () => void room.act({ type: "auto", action: { type: "tick" } }, { quiet: true }));
  const [list, setList] = useState(false);
  const people = view.players.filter((p) => !p.left);
  const x = a.steps[a.i]!;
  const g = getGame(x.game)!;
  const review = a.stage === "review";
  return (
    <div className="grid gap-5">
      {review ? (
        <>
          <div>
            <h1>A noite de vocês</h1>
            <p className="muted mt-1">
              {MOOD_NAME[a.mood]}, {hours(a.minutes)}. {amHost ? "Troque o que não combinar com a turma e comece." : `${host?.nickname ?? "Quem comanda"} está conferindo os jogos.`}
            </p>
          </div>
          <Steps view={view} room={room} from={0} />
        </>
      ) : (
        <section className={`grid justify-items-center gap-3 rounded-[28px] p-5 text-center ${x.final ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "card"}`} aria-label="Próximo jogo">
          <span className="font-bold">{x.final ? "Grande final: medalhas em dobro" : `Jogo ${a.i + 1} de ${a.steps.length}`}</span>
          <Piece key={x.game} kind={g.piece} mood="happy" size={104} alive className="mt-5" accessory={x.final ? "coroa" : null} />
          <h1>{g.name}</h1>
          <p className="max-w-[34ch]">{g.tagline}</p>
          <p className="font-display text-xl font-extrabold" role="timer">
            {left === null ? "Em espera" : left > 0 ? `Começa em ${left} s` : "Começando…"}
          </p>
        </section>
      )}

      {amHost && (
        <div className={review ? "sticky-cta" : "grid gap-2.5"}>
          <button className="btn btn-gema" disabled={room.pending} onClick={() => send(room, { type: "go" })}>
            {review ? "Começar a noite" : "Começar agora"}
          </button>
          {!review && (
            <div className="grid grid-cols-2 gap-2">
              <button className="btn btn-ghost !px-2" disabled={room.pending} onClick={() => send(room, { type: "hold", on: a.nextAt !== null })}>
                {a.nextAt !== null ? "Esperar" : "Continuar"}
              </button>
              <button className="btn btn-ghost !px-2" disabled={room.pending} onClick={() => send(room, { type: "swap", index: a.i })}>
                Trocar o jogo
              </button>
            </div>
          )}
        </div>
      )}
      <ErrorNote message={room.actionError} />

      {!review && (
        <section className="card grid gap-2 rounded-[24px] p-4" aria-label="Como joga">
          <h2 className="text-xl">Como joga</h2>
          <ol className="grid list-decimal gap-1.5 pl-5 text-[15px]">
            {rulesFor(g).map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ol>
        </section>
      )}

      <section className="grid gap-2.5" aria-label="Quem está na sala">
        <h2 className="text-xl">Na sala ({people.length})</h2>
        <ul className="flex flex-wrap gap-x-4 gap-y-3">
          {people.map((p) => (
            <li key={p.id} className="grid max-w-[84px] justify-items-center gap-1 text-center">
              <Piece kind={p.piece} accessory={p.accessory} size={40} mood={p.online ? "happy" : "sleep"} />
              <b className="w-full truncate text-[14px]">{p.nickname}</b>
            </li>
          ))}
        </ul>
        <p className="muted text-[15px]">
          Chegou mais gente? Entra agora com o código <b className="text-[var(--fg)]">{view.code}</b>.
        </p>
      </section>

      {!review && a.i < a.steps.length - 1 && (
        <section className="grid gap-2.5">
          <button className="btn btn-ghost" aria-expanded={list} onClick={() => setList((v) => !v)}>
            {list ? "Esconder o resto da noite" : "Ver o resto da noite"}
          </button>
          {list && <Steps view={view} room={room} from={a.i + 1} />}
          {amHost && (
            <button className="btn btn-ghost" disabled={room.pending} onClick={() => send(room, { type: "finale" })}>
              Ir direto para a final
            </button>
          )}
        </section>
      )}
      <div className="grid justify-items-center gap-1 text-[15px] font-semibold text-[var(--fg-2)]">
        {amHost ? (
          <button className="min-h-11 underline underline-offset-4" onClick={() => send(room, { type: "stop" })}>
            {review ? "Desistir e escolher na mão" : "Encerrar o automático"}
          </button>
        ) : (
          host &&
          !host.online && (
            <button className="btn btn-ghost" onClick={() => room.act({ type: "claim-host" })}>
              {host.nickname} está sem sinal. Assumir o comando
            </button>
          )
        )}
        <button className="min-h-11 underline underline-offset-4" onClick={onLeave}>
          Sair da sala
        </button>
      </div>
    </div>
  );
}

/* ---------- durante e depois de cada jogo ---------- */

/** No resultado: o que vem a seguir e a contagem. Fica no topo, para ninguém perder. */
export function AutoNext({ view, room }: { view: RoomView; room: Room }) {
  const a = view.auto!;
  const amHost = view.me === view.hostId;
  const left = useAutoCountdown(view, room.serverNow, () => void room.act({ type: "auto", action: { type: "tick" } }, { quiet: true }));
  const x = a.steps[a.i + 1];
  const g = x && getGame(x.game);
  return (
    <section className="card mb-4 grid gap-3 rounded-[22px] p-3.5" aria-label="A seguir">
      <div className="flex items-center gap-3">
        <Piece kind={g ? g.piece : "estrela"} mood="happy" size={40} accessory={!x || x.final ? "coroa" : null} />
        <p className="min-w-0 flex-1 leading-tight">
          <span className="muted block text-[14px]">{!x ? "A noite acabou" : x.final ? "A seguir, a grande final" : "A seguir"}</span>
          <b>{g ? g.name : "Quem levou a coroa?"}</b>
        </p>
        <span className="num text-xl" role="timer">
          {left === null ? "Em espera" : `${left} s`}
        </span>
      </div>
      {amHost && (
        <div className="grid grid-cols-2 gap-2">
          <button className="btn btn-ghost !py-2.5" disabled={room.pending} onClick={() => send(room, { type: "hold", on: a.nextAt !== null })}>
            {a.nextAt !== null ? "Esperar" : "Continuar"}
          </button>
          <button className="btn btn-gema !py-2.5" disabled={room.pending} onClick={() => send(room, { type: "go" })}>
            Seguir
          </button>
        </div>
      )}
    </section>
  );
}

/** No meio do jogo: em que ponto da noite a turma está e a saída para quem comanda. */
export function AutoPlaying({ view, room }: { view: RoomView; room: Room }) {
  const a = view.auto!;
  const last = a.i === a.steps.length - 1;
  return (
    <div className="mt-8 grid justify-items-center gap-1 text-center text-[15px] text-[var(--fg-2)]">
      <span>{last ? "Grande final da noite: medalhas em dobro" : `Noite no automático: jogo ${a.i + 1} de ${a.steps.length}`}</span>
      {view.me === view.hostId && (
        <button
          className="min-h-11 font-semibold underline underline-offset-4"
          onClick={() => {
            if (window.confirm(last ? "Terminar a noite sem acabar esta partida? Ela não conta medalhas." : "Pular este jogo? A partida não conta medalhas.")) void send(room, { type: "skip" });
          }}
        >
          {last ? "Terminar a noite agora" : "Pular este jogo"}
        </button>
      )}
    </div>
  );
}

/** Quem lidera o placar da noite, com os empates. */
export const nightLeaders = (view: RoomView) =>
  standings(
    view.players.map((p) => ({ id: p.id, name: p.nickname, piece: p.piece })),
    view.night.scores,
  ).filter((r) => r.position === 1 && r.score > 0);

/** De volta ao lobby, depois da final. */
export function AutoOver({ view }: { view: RoomView }) {
  const top = nightLeaders(view);
  return (
    <section className="grid justify-items-center gap-3 rounded-[28px] bg-[var(--color-gema)] p-5 text-center text-[var(--color-tinta)]" aria-label="Fim da noite">
      <span className="font-bold">A noite acabou. A coroa vai para…</span>
      <div className="flex flex-wrap justify-center gap-2">
        {top.map((r) => (
          <Piece key={r.player.id} kind={r.player.piece} mood="happy" size={top.length > 2 ? 64 : 100} accessory="coroa" alive />
        ))}
      </div>
      <h2 className="text-3xl [overflow-wrap:anywhere]">{top.length > 0 ? top.map((r) => r.player.name).join(" e ") : "Ninguém, desta vez"}</h2>
      {top[0] && (
        <span>
          {top[0].score} {top[0].score === 1 ? "medalha" : "medalhas"}
        </span>
      )}
      {view.missions && <p className="text-[15px]">As missões secretas ainda valem. Encerrem para somar as medalhas delas.</p>}
      {view.night.matches.length > 0 && <p className="text-[15px]">Aproveite e faça o filme da noite, logo abaixo no placar.</p>}
    </section>
  );
}
