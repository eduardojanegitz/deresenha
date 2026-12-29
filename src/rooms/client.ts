"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { newId } from "./id";
import { pollDelay } from "./poll";
import type { RoomAction, RoomView } from "./room";

/**
 * Cliente do Modo Sala. Pergunta ao servidor "mudou algo desde a versão N?" no ritmo de `poll.ts`
 * (mais devagar com a sala parada ou a aba em segundo plano). Se a rede cair, continua tentando e mostra
 * "reconectando"; quando volta, busca o estado atual e segue do ponto certo.
 * Trocar por avisos em tempo real (Ably, Supabase Realtime…) muda só este arquivo.
 */

export interface Creds {
  token: string;
  playerId: string;
}
type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string; message: string };

const key = (code: string) => `deresenha:sala:${code}`;
export function loadCreds(code: string): Creds | null {
  try {
    const raw = localStorage.getItem(key(code));
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (v && typeof v === "object" && "token" in v && "playerId" in v) return v as Creds;
  } catch {}
  return null;
}
const LAST = "deresenha:ultima-sala";
/** Código da última sala em que este aparelho entrou, para oferecer a volta na página inicial. */
export function lastRoom(): string | null {
  try {
    return localStorage.getItem(LAST);
  } catch {
    return null;
  }
}
export function saveCreds(code: string, c: Creds) {
  try {
    localStorage.setItem(LAST, code);
    localStorage.setItem(key(code), JSON.stringify(c));
  } catch {}
}
export function clearCreds(code: string) {
  try {
    localStorage.removeItem(key(code));
    if (lastRoom() === code) localStorage.removeItem(LAST);
  } catch {}
}

export async function api<T>(path: string, init: RequestInit & { token?: string | null } = {}): Promise<ApiResult<T>> {
  const { token, ...rest } = init;
  try {
    const r = await fetch(path, {
      ...rest,
      cache: "no-store",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    });
    const body = (await r.json().catch(() => null)) as (T & { error?: { code: string; message: string } }) | null;
    if (!r.ok) return { ok: false, status: r.status, code: body?.error?.code ?? "http", message: body?.error?.message ?? "Algo deu errado. Tente de novo." };
    return { ok: true, data: body as T };
  } catch {
    return { ok: false, status: 0, code: "offline", message: "Sem conexão. Confira a internet e tente de novo." };
  }
}

/** A sala acabou ou não existe, dito pelo nosso servidor. Um 404 sem código (ex.: publicação em andamento) é só um tropeço. */
export const roomGone = (e: { status: number; code: string }) => (e.status === 404 || e.status === 410) && e.code !== "http";

/** `paused`: a internet está boa, mas o banco do site está fora (código que vem do servidor). */
export type Connection = "connecting" | "ok" | "reconnecting" | "paused";

export function useRoom(code: string) {
  const [creds, setCreds] = useState<Creds | null | undefined>(undefined);
  const [view, setView] = useState<RoomView | null>(null);
  const [conn, setConn] = useState<Connection>("connecting");
  const [fatal, setFatal] = useState<{ code: string; message: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const version = useRef<number | null>(null);
  const offset = useRef(0); // relógio do servidor - relógio local
  const credsRef = useRef<Creds | null>(null);

  useEffect(() => {
    const c = loadCreds(code);
    credsRef.current = c;
    setCreds(c);
  }, [code]);

  const accept = useCallback((data: { version: number; view: RoomView | null }) => {
    if (data.view) {
      // Nunca volta para uma versão mais antiga (respostas podem chegar fora de ordem).
      if (version.current !== null && data.version < version.current) return;
      offset.current = data.view.serverNow - Date.now();
      setView(data.view);
    }
    version.current = data.version;
  }, []);

  const handleError = useCallback(
    (e: { status: number; code: string; message: string }) => {
      if (e.status === 401) {
        clearCreds(code);
        credsRef.current = null;
        setCreds(null);
        setView(null);
        version.current = null;
      } else if (roomGone(e)) {
        setFatal({ code: e.code, message: e.message });
      } else if (e.status === 0 || e.status >= 500 || e.status === 404) {
        setConn(e.code === "paused" ? "paused" : "reconnecting");
      }
    },
    [code],
  );

  // Laço de sincronização.
  useEffect(() => {
    if (!creds || fatal) return;
    let stop = false;
    let timer: number;
    let failures = 0;
    let running = false;
    let changedAt = Date.now();
    let hiddenAt = document.visibilityState === "visible" ? null : Date.now();
    let asleep = false;
    const tick = async () => {
      window.clearTimeout(timer);
      // Uma consulta por vez: voltar para a tela no meio de uma não pode abrir um segundo laço.
      if (running) return;
      running = true;
      asleep = false;
      const v = version.current;
      const res = await api<{ version: number; view: RoomView | null }>(`/api/rooms/${code}${v !== null ? `?v=${v}` : ""}`, { token: credsRef.current?.token, signal: AbortSignal.timeout?.(15_000) });
      running = false;
      if (stop) return;
      if (res.ok) {
        failures = 0;
        if (res.data.view) changedAt = Date.now();
        setConn("ok");
        accept(res.data);
      } else {
        failures++;
        handleError(res);
        if (res.status === 401 || roomGone(res)) return;
      }
      // Consulta barata (sem estado quando nada mudou): dá para olhar mais vezes com a tela aberta.
      const wait = pollDelay({ visible: document.visibilityState === "visible", hiddenFor: hiddenAt ? Date.now() - hiddenAt : 0, idleFor: Date.now() - changedAt, failures });
      asleep = wait === null;
      if (wait !== null) timer = window.setTimeout(tick, wait);
    };
    tick();
    const wake = () => {
      if (document.visibilityState !== "visible") {
        hiddenAt ??= Date.now();
        return;
      }
      hiddenAt = null;
      changedAt = Date.now();
      void tick();
    };
    // Tocar na tela de uma sala parada há muito tempo volta a acompanhar.
    const touch = () => {
      changedAt = Date.now();
      if (asleep) void tick();
    };
    window.addEventListener("pointerdown", touch);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);
    return () => {
      stop = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      window.removeEventListener("pointerdown", touch);
    };
  }, [creds, code, fatal, accept, handleError]);

  const act = useCallback(
    /**
     * `id`: o mesmo id para vários toques do mesmo pedido (uma aposta montada na tela), para o
     * servidor aplicar uma vez só. `onError` recebe o código do erro, quando a tela reage a ele.
     */
    async (action: RoomAction, opts: { quiet?: boolean; id?: string; onError?: (e: { code: string; message: string }) => void } = {}) => {
      if (!credsRef.current) return false;
      // O mesmo id em todas as tentativas: se a resposta se perder, reenviar é seguro.
      const id = opts.id ?? newId();
      if (!opts.quiet) setPending(true);
      setActionError(null);
      const token = credsRef.current.token;
      const send = () => api<{ version: number; view: RoomView }>(`/api/rooms/${code}/actions`, { method: "POST", token, body: JSON.stringify({ id, action }) });
      let res = await send();
      if (!res.ok && res.status === 0) res = await send();
      // Muita gente mandando ao mesmo tempo: espera um tiquinho, cada um o seu, e tenta de novo.
      for (let i = 0; i < 3 && !res.ok && res.code === "busy"; i++) {
        await new Promise((r) => window.setTimeout(r, 150 + Math.random() * 350));
        res = await send();
      }
      if (!opts.quiet) setPending(false);
      if (res.ok) {
        accept(res.data);
        return true;
      }
      handleError(res);
      opts.onError?.(res);
      if (!opts.quiet) setActionError(res.message);
      return false;
    },
    [code, accept, handleError],
  );

  const enter = useCallback(
    async (nickname: string, piece: string, accessory: string | null = null) => {
      const res = await api<{ code: string; token: string; playerId: string }>(`/api/rooms/${code}/join`, { method: "POST", body: JSON.stringify({ nickname, piece, accessory }) });
      if (!res.ok) return res.message;
      const c = { token: res.data.token, playerId: res.data.playerId };
      saveCreds(code, c);
      credsRef.current = c;
      version.current = null;
      setCreds(c);
      return null;
    },
    [code],
  );

  const forget = useCallback(() => {
    clearCreds(code);
    credsRef.current = null;
    setCreds(null);
    setView(null);
  }, [code]);

  return { creds, view, conn, fatal, pending, actionError, act, enter, forget, serverNow: () => Date.now() + offset.current };
}
