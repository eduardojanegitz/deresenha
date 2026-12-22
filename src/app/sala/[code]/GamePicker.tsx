"use client";

import { useState } from "react";
import { Piece } from "@/brand/Piece";
import { CATEGORIES, CATEGORY_OF, matchesSearch, type Category } from "@/games/categories";
import { getGame } from "@/games/registry";
import { minPlayersFor, ROOM_GAMES, type RoomGame, type RoomView } from "@/rooms/room";
import { Sheet } from "@/ui/play";
import type { Room } from "./RoomScreen";
import { GAME_NAME, GAME_PIECE } from "./roomParts";

/** Lista de jogos numa folha: busca, assuntos e sorteio. Tocar num jogo já escolhe e fecha. */
export function GamePicker({ open, onClose, view, room }: { open: boolean; onClose: () => void; view: RoomView; room: Room }) {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<Category | null>(null);
  const people = view.players.filter((p) => !p.left).length;
  const needs = (g: RoomGame) => minPlayersFor({ game: g, config: view.config });
  const found = ROOM_GAMES.filter((g) => matchesSearch(query, GAME_NAME[g], getGame(g)?.tagline ?? "") && (query.trim() !== "" || !cat || CATEGORY_OF[g] === cat));
  const groups = CATEGORIES.map((c) => ({ ...c, games: found.filter((g) => CATEGORY_OF[g] === c.id) })).filter((c) => c.games.length > 0);

  const pick = async (game: RoomGame) => {
    if (game !== view.game && !(await room.act({ type: "set-game", game }))) return;
    setQuery("");
    onClose();
  };
  const lucky = () => {
    const fit = ROOM_GAMES.filter((g) => g !== view.game && needs(g) <= people);
    const g = fit[Math.floor(Math.random() * fit.length)];
    if (g) void pick(g);
  };

  return (
    <Sheet open={open} onClose={onClose} title="O que vamos jogar?" tall>
      <div className="sticky top-0 z-10 -mx-5 grid gap-3 bg-white px-5 pt-1 pb-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <input className="input" type="search" value={query} placeholder="Buscar jogo" aria-label="Buscar jogo" onChange={(e) => setQuery(e.target.value)} />
          <button className="btn btn-gema btn-small !min-h-[48px]" onClick={lucky} disabled={room.pending}>
            Sortear
          </button>
        </div>
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 [scrollbar-width:none]" role="group" aria-label="Assunto">
          <button className="chip shrink-0" aria-pressed={cat === null} onClick={() => setCat(null)}>
            Todos
          </button>
          {CATEGORIES.map((c) => (
            <button key={c.id} className="chip shrink-0" aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      </div>
      {groups.map((c) => (
        <section key={c.id} className="grid gap-1.5" aria-label={c.label}>
          <h3 className="text-[19px] font-extrabold">{c.label}</h3>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {c.games.map((g) => {
              const info = getGame(g)!;
              const on = view.game === g;
              const short = needs(g) > people;
              return (
                <li key={g}>
                  <button
                    aria-pressed={on}
                    disabled={room.pending}
                    onClick={() => void pick(g)}
                    className={`flex h-full w-full items-center gap-3 rounded-[20px] p-2 text-left transition-transform active:scale-[.98] ${on ? "bg-[var(--color-gema-t)] shadow-[inset_0_0_0_2.5px_var(--color-gema)]" : "hover:bg-[var(--color-giz)]"}`}
                  >
                    <span className="grid size-16 shrink-0 place-items-center rounded-2xl" style={{ background: info.tint }}>
                      <Piece kind={GAME_PIECE[g]} mood={on ? "happy" : "neutral"} size={44} />
                    </span>
                    <span className="min-w-0">
                      <b className="block font-display text-[17px] leading-tight font-extrabold">{GAME_NAME[g]}</b>
                      <span className="block text-[14px] leading-snug text-[var(--color-tinta-2)]">{info.tagline}</span>
                      {short && <span className="block text-[13px] font-bold text-[var(--color-chiclete-d)]">Precisa de {needs(g)} pessoas</span>}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {groups.length === 0 && <p className="py-8 text-center text-[var(--color-tinta-2)]">Nenhum jogo com esse nome. Tente outra palavra ou toque em Sortear.</p>}
    </Sheet>
  );
}
