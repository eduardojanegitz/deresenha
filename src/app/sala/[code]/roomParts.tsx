"use client";

import { Piece } from "@/brand/Piece";
import type { PieceKind } from "@/engine/core";
import { EXTRA_GAMES } from "@/rooms/extra";
import type { RoomGame } from "@/rooms/room";
import { Sheet, Toggle } from "@/ui/play";
import { EXTRA_UI } from "./ExtraRooms";
import type { Room } from "./RoomScreen";

export const GAME_NAME: Record<RoomGame, string> = { nota: "Jogo da Nota", infiltrado: "Infiltrado", quiz: "Quiz Relâmpago", "voce-prefere": "Você Prefere?", limite: "Jogo do Limite", mentira: "Mentira Sincera", "quem-sou-eu": "Quem Sou Eu?", ...Object.fromEntries(EXTRA_GAMES.map((g) => [g, EXTRA_UI[g].name])) } as Record<RoomGame, string>;
export const GAME_PIECE: Record<RoomGame, PieceKind> = { nota: "tijolo", infiltrado: "pino", quiz: "capsula", "voce-prefere": "bolota", limite: "meialua", mentira: "pino", "quem-sou-eu": "tijolo", ...Object.fromEntries(EXTRA_GAMES.map((g) => [g, EXTRA_UI[g].piece])) } as Record<RoomGame, PieceKind>;

export function CodeTiles({ code, big = false }: { code: string; big?: boolean }) {
  const colors = ["var(--color-gema)", "var(--color-chiclete)", "var(--color-ceu)", "var(--color-menta)"];
  const dark = ["var(--color-gema-d)", "var(--color-chiclete-d)", "var(--color-ceu-d)", "var(--color-menta-d)"];
  return (
    <div className="flex gap-1.5 sm:gap-2" aria-label={`Código ${code.split("").join(" ")}`}>
      {code.split("").map((ch, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`num grid place-items-center rounded-2xl text-[var(--color-tinta)] ${big ? "h-16 w-[clamp(41px,12vw,50px)] text-[clamp(30px,9vw,36px)] sm:h-[72px] sm:w-[60px] sm:text-[44px]" : "h-14 w-12 text-[32px]"}`}
          style={{ background: colors[i], boxShadow: `0 5px 0 ${dark[i]}`, rotate: `${[-4, 3, -2, 4][i]}deg` }}
        >
          {ch}
        </span>
      ))}
    </div>
  );
}

export function LeaveSheet({ open, onClose, room, amHost }: { open: boolean; onClose: () => void; room: Room; amHost: boolean }) {
  const leave = async () => {
    await room.act({ type: "leave" });
    room.forget();
    window.location.href = "/sala";
  };
  return (
    <Sheet open={open} onClose={onClose} title="Sair da sala?" piece={<Piece kind="meialua" mood="sad" size={44} />}>
      <p className="text-[var(--color-tinta-2)]">{amHost ? "O comando passa para outra pessoa da sala." : "Você pode voltar depois pelo mesmo código."}</p>
      <div className="grid gap-2.5">
        <button className="btn btn-rosa" onClick={leave}>
          Sair da sala
        </button>
        {amHost && (
          <button className="btn btn-ghost" onClick={() => room.act({ type: "close" }).then(onClose)}>
            Encerrar a sala para todos
          </button>
        )}
        <button className="btn btn-ghost" onClick={onClose}>
          Ficar
        </button>
      </div>
    </Sheet>
  );
}

/** Linha de liga e desliga com peça, título e explicação curta. */
export function SwitchRow({ piece, mood = "happy", title, hint, checked, onChange }: { piece: React.ComponentProps<typeof Piece>["kind"]; mood?: React.ComponentProps<typeof Piece>["mood"]; title: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="flex items-center gap-3 [&_label]:flex-1 [&_label]:flex-row-reverse [&_label]:justify-between">
      <Piece kind={piece} mood={mood} size={40} />
      <Toggle checked={checked} onChange={onChange}>
        <b className="block text-[17px] leading-tight">{title}</b>
        <span className="muted block text-[14px] leading-snug">{hint}</span>
      </Toggle>
    </div>
  );
}
