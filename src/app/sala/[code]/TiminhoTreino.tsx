"use client";

import dynamic from "next/dynamic";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { fotoDaSala } from "@/games/timinho/fotoDaSala";
import type { BaralhoVista, ConvView } from "@/engine/timinho-convocacao";
import type { CopaView } from "@/engine/timinho-copa";
import { autoRunning, type RoomView } from "@/rooms/room";

// Só baixa quando alguém abre: a sala não fica mais pesada para quem está em outro jogo.
const Campanha = dynamic(() => import("@/games/timinho/Campanha").then((m) => m.Campanha));

/**
 * Treino do Timinho dentro da sala: cada um monta o seu time com o baralho da turma, no próprio
 * celular, enquanto a sala está no lobby ou no fim da convocação. Começou um jogo, o treino sai da frente.
 */
const Abrir = createContext<(() => void) | null>(null);
/** Nulo quando ainda falta figurinha. */
export const useAbrirTreino = () => useContext(Abrir);

export function baralhoAberto(view: RoomView): BaralhoVista | null {
  if (view.status === "lobby") return view.baralho;
  if (view.status === "ended" && view.match?.game === "timinho") return (view.match.state as ConvView | CopaView).baralho;
  return null;
}

export function useTreino(view: RoomView | null) {
  const b = view ? baralhoAberto(view) : null;
  const [quer, setQuer] = useState(false);
  const ocupada = !view || view.status === "playing" || autoRunning(view.auto);
  useEffect(() => {
    if (ocupada) setQuer(false);
  }, [ocupada]);
  const aberto = quer && !ocupada;
  const abrir = useMemo(() => () => setQuer(true), []);
  return { aberto, baralho: b, abrir: b?.falta.pronto ? abrir : null, fechar: () => setQuer(false) };
}

export const TreinoProvider = Abrir.Provider;

const VAZIO: BaralhoVista = { cartas: [], minhas: [], donos: {}, falta: { figurinhas: 0, amigos: 0, paraIdeal: 0, pronto: false } };

export function Treino({ baralho, sair }: { baralho: BaralhoVista | null; sair: () => void }) {
  const [emCampo, setEmCampo] = useState(false);
  // Baralho zerado no meio: todas as figurinhas somem, e os textos também.
  const foto = useMemo(() => fotoDaSala(baralho ?? VAZIO), [baralho]);
  return (
    <div className="mx-auto max-w-[1240px]">
      {!emCampo && (
        <div className="flex items-center justify-between gap-3 pt-3 pb-1">
          <h1 className="!text-[24px]">Treino</h1>
          <button className="btn btn-ghost btn-small !w-auto" onClick={sair}>
            Voltar para a sala
          </button>
        </div>
      )}
      <Campanha foto={foto} onCampo={setEmCampo} sair={sair} />
    </div>
  );
}
