"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { TurmaAction, TurmaView } from "@/engine/turma";
import { api } from "@/rooms/client";
import { newId } from "@/rooms/id";
import type { MesaErro, MesaOpts } from "@/games/bolsa/mesa";
import { clearAtalho, saveAtalho } from "./atalho";

/**
 * Cliente da turma. Quem é a pessoa vem do cookie, que o JavaScript não enxerga: aqui não há
 * credencial nenhuma. Pergunta se mudou algo a cada 5 s com a tela à vista; escondida, para.
 */
export type TurmaScreenView = TurmaView & { invite: string };
interface Reply {
  version: number;
  view: TurmaScreenView | null;
  now: number;
}
const EVERY = 5000;

export function useTurma(id: string) {
  const [view, setView] = useState<TurmaScreenView | null>(null);
  const [fatal, setFatal] = useState<MesaErro | null>(null);
  const [offline, setOffline] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const version = useRef<number | null>(null);
  const offset = useRef(0);

  const accept = useCallback((r: Reply) => {
    offset.current = r.now - Date.now();
    // As respostas podem chegar fora de ordem: nunca volta para trás.
    if (version.current !== null && r.version < version.current) return;
    version.current = r.version;
    if (!r.view) return;
    setView(r.view);
    saveAtalho({ id, name: r.view.name });
  }, [id]);
  /** Fora da turma, ou a turma ainda não existe por aqui: não adianta insistir. */
  const over = useCallback((e: { status: number } & MesaErro) => {
    const stop = e.status === 401 || e.status === 400 || e.code === "not-ready";
    if (stop) setFatal({ code: e.code, message: e.message });
    if (e.status === 401) clearAtalho(id);
    return stop;
  }, [id]);

  useEffect(() => {
    if (fatal) return;
    let stop = false;
    let timer = 0;
    let failures = 0;
    let running = false;
    const tick = async () => {
      window.clearTimeout(timer);
      if (running || document.visibilityState !== "visible") return;
      running = true;
      const v = version.current;
      const r = await api<Reply>(`/api/turmas/${id}${v === null ? "" : `?v=${v}`}`);
      running = false;
      if (stop) return;
      if (r.ok) accept(r.data);
      else if (over(r)) return;
      failures = r.ok ? 0 : failures + 1;
      setOffline(failures > 1);
      timer = window.setTimeout(tick, failures ? Math.min(20_000, 1500 * 2 ** failures) : EVERY);
    };
    void tick();
    const wake = () => void tick();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stop = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
    };
  }, [id, fatal, accept, over]);

  const act = useCallback(
    async (action: TurmaAction, opts: MesaOpts = {}) => {
      const body = JSON.stringify({ id: opts.id ?? newId(), action });
      if (!opts.quiet) setPending(true);
      setError(null);
      const send = () => api<Reply>(`/api/turmas/${id}/acoes`, { method: "POST", body });
      let r = await send();
      // O mesmo id em todas as tentativas: repetir nunca cobra duas vezes.
      for (let i = 0; i < 3 && !r.ok && (r.status === 0 || r.code === "busy"); i++) {
        await new Promise((ok) => window.setTimeout(ok, 200 + Math.random() * 400));
        r = await send();
      }
      if (!opts.quiet) setPending(false);
      if (r.ok) {
        accept(r.data);
        return true;
      }
      over(r);
      opts.onError?.(r);
      if (!opts.quiet) setError(r.message);
      return false;
    },
    [id, accept, over],
  );

  const serverNow = useCallback(() => Date.now() + offset.current, []);
  return { view, fatal, offline, pending, error, act, serverNow };
}
export type Turma = ReturnType<typeof useTurma>;

/** Compartilhar pelo celular; no computador, copia. */
export function useShare() {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(t);
  }, [copied]);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      return true;
    } catch {
      return false;
    }
  };
  /** Falso: nem compartilhou nem copiou (sem https não há como). */
  const share = async (text: string, url: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ text, url });
        return true;
      } catch (e) {
        if ((e as Error).name === "AbortError") return true;
      }
    }
    return copy(url);
  };
  return { copied, copy, share };
}
export const inviteUrl = (invite: string) => `${window.location.origin}/turma/convite/${invite}`;
export const inviteText = (name: string) => `Entra na turma ${name} no DeResenha. Toque no link e escolha seu boneco:`;
