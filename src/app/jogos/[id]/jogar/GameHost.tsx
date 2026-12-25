"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import type { GameId } from "@/content/types";
import { BingoGame, GradeGame } from "@/games/bola/BolaGames";
import { GuitarraGame } from "@/games/guitarra/GuitarraGame";
import { InfiltradoGame } from "@/games/infiltrado/InfiltradoGame";
import { LimiteGame } from "@/games/limite/LimiteGame";
import { MentiraGame } from "@/games/mentira/MentiraGame";
import { MimicaGame } from "@/games/mimica/MimicaGame";
import { NotaGame } from "@/games/nota/NotaGame";
import { PrefereGame } from "@/games/prefere/PrefereGame";
import { QuemGame } from "@/games/quem/QuemGame";
import { RankingGame } from "@/games/ranking/RankingGame";
import { countUse } from "@/usage/client";

// O maior dos jogos: só baixa quem abre.
const Timinho = dynamic(() => import("@/games/timinho/Mesa").then((m) => m.Mesa));

/** Mapa de jogos jogáveis. Um jogo novo entra aqui e no registro. */
const SCREENS: Partial<Record<GameId, React.ComponentType>> = {
  nota: NotaGame,
  mimica: MimicaGame,
  infiltrado: InfiltradoGame,
  ranking: RankingGame,
  "voce-prefere": PrefereGame,
  "quem-sou-eu": QuemGame,
  limite: LimiteGame,
  mentira: MentiraGame,
  "bingo-bola": BingoGame,
  "grade-bola": GradeGame,
  guitarra: GuitarraGame,
  timinho: Timinho,
};

export function GameHost({ id }: { id: GameId }) {
  useEffect(() => countUse({ event: "abriu-solo", detail: id }), [id]);
  const Screen = SCREENS[id];
  if (!Screen) return <p className="p-6">Esse jogo ainda não está disponível.</p>;
  return <Screen />;
}
