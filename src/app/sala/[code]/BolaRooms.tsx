"use client";

import type { BingoView } from "@/engine/bingo";
import type { GradeView } from "@/engine/grade";
import { BingoPlay, GradePlay } from "@/games/bola/Play";
import { Shell, type Common } from "./ExtraRooms";
import { EndScreen } from "./FestaRooms";
import { useGame, useRoomClock } from "./RitmoRooms";

/* Bingo da Bola e Grade da Bola no Modo Sala. Motores em src/engine/bingo.ts e src/engine/grade.ts;
   as telas de jogo (as mesmas do modo sozinho) ficam em src/games/bola/Play.tsx. */

export function BingoRoom({ view, room }: Common) {
  const s = view.match!.state as BingoView;
  const now = useRoomClock(view, room);
  const game = useGame({ view, room });
  const host = view.me === view.hostId;
  if (s.phase === "end") {
    return (
      <Shell view={view} room={room} phaseKey="end">
        <div className="mx-auto grid w-full max-w-[640px] gap-5">
          <EndScreen view={view} room={room} title="Cartelas da turma" players={s.players} scores={s.scores} unit="pts" />
        </div>
      </Shell>
    );
  }
  return (
    <Shell view={view} room={room} phaseKey={`bingo-${s.pos}-${s.phase}`}>
      <BingoPlay s={s} now={now} onPick={(cell) => game({ type: "pick", cell })} onNext={host ? () => game({ type: "next" }) : undefined} />
    </Shell>
  );
}

export function GradeRoom({ view, room }: Common) {
  const s = view.match!.state as GradeView;
  const now = useRoomClock(view, room);
  const game = useGame({ view, room });
  const host = view.me === view.hostId;
  if (s.phase === "end") {
    const [a, b] = s.wins;
    return (
      <Shell view={view} room={room} phaseKey="end">
        <div className="mx-auto grid w-full max-w-[640px] gap-5">
          <p className="text-center font-display text-[22px] font-black">{a === b ? `Empate: ${a} a ${b}` : `Time ${a > b ? "Amarelo" : "Azul"} venceu: ${Math.max(a, b)} a ${Math.min(a, b)}`}</p>
          <EndScreen view={view} room={room} title="Grade da Bola" players={s.players} scores={s.scores} unit="pts" />
        </div>
      </Shell>
    );
  }
  return (
    <Shell view={view} room={room} phaseKey={`grade-${s.round}-${s.phase}`}>
      <GradePlay
        s={s}
        now={now}
        onAnswer={(cell, fid) => game({ type: "answer", cell, fid })}
        onPass={() => game({ type: "pass" })}
        onNext={host ? () => game({ type: "next" }) : undefined}
        nextLabel={s.round >= s.config.rounds ? "Ver resultado" : "Próxima grade"}
      />
    </Shell>
  );
}
