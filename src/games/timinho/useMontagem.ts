"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { comecarCampanha, completo, novaCampanha, reduceCampanha, timeDe, vetarNaCampanha, verCampanha, verCarta, type AcaoCampanha, type Campanha, type Modo } from "@/engine/timinho";

/**
 * Montagem guardada no aparelho (Treino e mata-mata da sala). Se uma figurinha sumir do baralho no
 * meio (alguém apagou a sua), o texto dela some daqui na hora, e o time continua com os mesmos números.
 */
export function useMontagem(foto: Pick<Campanha, "amigos" | "epocas" | "cartas">, semente?: number) {
  const [guardada, setCampanha] = useState<Campanha | null>(null);
  /** O que já foi feito, para o servidor refazer no mata-mata. */
  const jogadas = useRef<AcaoCampanha[]>([]);

  const campanha = useMemo(() => {
    if (!guardada) return null;
    const vivas = new Set(foto.cartas.filter((c) => !c.vetada).map((c) => c.id));
    return guardada.cartas.filter((c) => !c.vetada && !vivas.has(c.id)).reduce((c, x) => vetarNaCampanha(c, x.id), guardada);
  }, [guardada, foto]);
  // Tira o texto também do que ficou guardado: não pode sobrar cópia.
  useEffect(() => {
    if (campanha && campanha !== guardada) setCampanha(campanha);
  }, [campanha, guardada]);

  const v = useMemo(() => campanha && verCampanha(campanha, completo(campanha)), [campanha]);
  const time = useMemo(() => (campanha && completo(campanha) ? timeDe(campanha).map((c) => verCarta(campanha, c, true)) : null), [campanha]);
  const atual = useRef(campanha);
  atual.current = campanha;
  const agir = useCallback(
    (a: AcaoCampanha, modo: Modo) => {
      let c = atual.current;
      try {
        if (!c || completo(c)) {
          c = semente === undefined ? novaCampanha(foto, Math.floor(Math.random() * 2 ** 32), modo) : comecarCampanha(foto, semente, modo);
          jogadas.current = [];
        }
        c = reduceCampanha(c, a);
      } catch {
        // A figurinha foi apagada bem na hora do toque: as opções já mudaram na tela.
        return Promise.resolve(false);
      }
      jogadas.current.push(a);
      setCampanha(c);
      return Promise.resolve(true);
    },
    [foto, semente],
  );
  const zera = useCallback(() => setCampanha(null), []);
  return { v, agir, time, zera, jogadas };
}
