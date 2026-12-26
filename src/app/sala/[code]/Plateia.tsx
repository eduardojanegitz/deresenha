"use client";

import { Piece } from "@/brand/Piece";
import type { Player } from "@/engine/core";
import { isTvGame, type RoomView, type TvView } from "@/rooms/room";
import { TV_STAGE } from "@/app/tv/[code]/TvMore";
import { Scoreboard, useTone } from "@/ui/play";
import { GAME_NAME } from "./roomParts";
import type { Room } from "./RoomScreen";

/**
 * Quem chega no meio de uma partida: assiste a esta e joga a próxima. Vê as mesmas telas do
 * telão, que só mostram o que a turma toda pode ver. Nos jogos com segredo, o servidor nem
 * manda a partida, e a tela só conta que ela está rolando.
 */
export function Plateia({ view, room }: { view: RoomView; room: Room }) {
  const ended = view.status === "ended";
  useTone(ended ? null : "noite");
  const me = view.players.find((p) => p.id === view.me);
  const host = view.players.find((p) => p.id === view.hostId);
  const amHost = view.me === view.hostId;
  const auto = !!view.auto && view.auto.stage !== "over";
  const someonePlaying = view.players.some((p) => p.id !== view.hostId && !p.watching && !p.left && p.online);
  return (
    <div className="grid gap-6">
      <section className="flex items-center gap-3.5 rounded-[24px] bg-[var(--color-gema)] px-4 py-3 text-[var(--color-tinta)]" aria-label="Você está assistindo">
        {me && (
          <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white">
            <Piece kind={me.piece} accessory={me.accessory} mood="happy" size={46} alive />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-[21px] leading-tight">{ended ? "Sua vez chegou" : "Você joga a próxima"}</h2>
          <p className="text-[15px] leading-snug">{ended ? "Você já está na próxima partida." : "A turma já tinha começado. Assista a esta e mande reações."}</p>
        </div>
      </section>
      {ended ? <Result view={view} /> : view.match && isTvGame(view.match.game) ? <Stage view={view} room={room} /> : <Hidden view={view} />}
      {amHost && !auto ? (
        // Acontece quando todo mundo que jogava saiu: o comando fica com quem assiste.
        <button className="btn btn-gema" disabled={room.pending} onClick={() => room.act({ type: "back-to-lobby" })}>
          {ended ? "Ir para a próxima" : "Encerrar e voltar ao lobby"}
        </button>
      ) : !amHost && host && (host.left || !host.online) && (ended || !someonePlaying) ? (
        <button className="btn btn-ghost" onClick={() => room.act({ type: "claim-host" })}>
          {host.nickname} está sem sinal. Assumir o comando
        </button>
      ) : ended && !auto ? (
        <p className="muted text-center">Esperando {host?.nickname ?? "quem comanda"} abrir a próxima.</p>
      ) : null}
    </div>
  );
}

function Stage({ view, room }: { view: RoomView; room: Room }) {
  const match = view.match!;
  if (!isTvGame(match.game)) return null;
  const Game = TV_STAGE[match.game];
  const tv: TvView = { ...view, final: view.watch?.final ?? null };
  return (
    <div data-plateia className="min-w-0 overflow-x-clip text-[clamp(11px,3.2vw,15px)] leading-snug lg:text-[13.3px]">
      <Game s={match.state} view={tv} serverNow={room.serverNow} />
    </div>
  );
}

function Hidden({ view }: { view: RoomView }) {
  return (
    <section className="grid justify-items-center gap-4 py-6 text-center">
      <div className="flex flex-wrap justify-center gap-2">
        {view.players
          .filter((p) => !p.left && !p.watching)
          .map((p) => (
            <Piece key={p.id} kind={p.piece} accessory={p.accessory} mood="sus" size={52} alive />
          ))}
      </div>
      <h1>{GAME_NAME[view.game]}</h1>
      <p className="max-w-[32ch] text-[var(--fg-2)]">Este jogo acontece no celular de quem está jogando. O resultado aparece aqui assim que acabar.</p>
    </section>
  );
}

function Result({ view }: { view: RoomView }) {
  const final = view.watch?.final;
  const players: Player[] = view.players.filter((p) => final?.[p.id] !== undefined).map((p) => ({ id: p.id, name: p.nickname, piece: p.piece, accessory: p.accessory ?? undefined }));
  return (
    <section className="grid gap-4">
      <div>
        <h1>Fim de jogo</h1>
        <p className="muted">{GAME_NAME[view.game]}</p>
      </div>
      {final && players.length > 0 ? <Scoreboard players={players} scores={final} /> : <p>{view.night.matches.at(-1)?.line ?? "Esta partida acabou sem placar."}</p>}
    </section>
  );
}
