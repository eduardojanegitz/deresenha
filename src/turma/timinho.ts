"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AcaoCampanha, CampanhaVista, Modo } from "@/engine/timinho";
import type { AcaoTurma } from "@/engine/timinho-turma";
import type { MesaErro } from "@/games/bolsa/mesa";
import { api } from "@/rooms/client";
import type { TimResposta } from "@/server/timinho";

const CADA = 15_000;

/** Timinho da turma: lê a cada 15 s com a tela à vista, manda uma jogada por vez e mostra a escalação antes de o servidor responder. */
export function useTiminho(id: string) {
  const [r, setR] = useState<TimResposta | null>(null);
  const [fatal, setFatal] = useState<MesaErro | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /** Escalação que ainda está a caminho do servidor. */
  const [palpite, setPalpite] = useState<CampanhaVista | null>(null);
  const relogio = useRef(0);
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const pedidos = useRef(0);

  const aceita = useCallback((d: TimResposta) => {
    relogio.current = d.now - Date.now();
    setR(d);
  }, []);
  const parou = useCallback((e: { status: number } & MesaErro) => {
    const fim = e.status === 401 || e.status === 400 || e.code === "not-ready";
    if (fim) setFatal({ code: e.code, message: e.message });
    return fim;
  }, []);

  const ler = useCallback(async () => {
    const n = pedidos.current;
    const x = await api<TimResposta>(`/api/turmas/${id}/timinho`);
    // Uma jogada saiu enquanto isto vinha: a resposta dela é mais nova.
    if (n !== pedidos.current) return;
    if (x.ok) aceita(x.data);
    else if (!parou(x)) setErro((e) => e ?? (x.status === 0 ? x.message : null));
  }, [id, aceita, parou]);

  useEffect(() => {
    if (fatal) return;
    const olha = () => void (document.visibilityState === "visible" && ler());
    olha();
    const t = window.setInterval(olha, CADA);
    document.addEventListener("visibilitychange", olha);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", olha);
    };
  }, [fatal, ler]);

  const agir = useCallback(
    (a: AcaoTurma): Promise<boolean> => {
      const vez = fila.current.then(async () => {
        pedidos.current++;
        setOcupado(true);
        setErro(null);
        const x = await api<TimResposta>(`/api/turmas/${id}/timinho`, { method: "POST", body: JSON.stringify(a) });
        pedidos.current++;
        setOcupado(false);
        setPalpite(null);
        if (x.ok) {
          aceita(x.data);
          return true;
        }
        if (!parou(x)) {
          await ler();
          setErro(x.message);
        }
        return false;
      });
      fila.current = vez;
      return vez;
    },
    [id, aceita, parou, ler],
  );

  const hoje = r?.vista.hoje ?? null;
  const v = palpite ?? hoje?.minha ?? null;
  const montar = (acao: AcaoCampanha, modo: Modo) => {
    if (!hoje) return Promise.resolve(false);
    if (acao.type === "escalar" && v?.sorteio) {
      const carta = v.sorteio.opcoes.find((o) => o.id === acao.carta) ?? null;
      const time = v.time.map((t) => (t.vaga === acao.vaga ? { ...t, carta } : t));
      setPalpite({ ...v, time, sorteio: null, completo: time.every((t) => t.carta) });
    }
    return agir({ type: "montar", dia: hoje.dia, modo, acao });
  };
  const agora = useCallback(() => Date.now() + relogio.current, []);
  return { r, v, fatal, erro, ocupado, agir, montar, agora };
}
