"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./client";
import type { TvView } from "./room";

/** Acompanha a sala no telão: a mesma consulta "mudou algo?" dos celulares, só que sem credencial. */
export function useTv(code: string) {
  const [view, setView] = useState<TvView | null>(null);
  const [offline, setOffline] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const offset = useRef(0);

  useEffect(() => {
    let stop = false;
    let timer = 0;
    let failures = 0;
    let version: number | null = null;
    const tick = async () => {
      const res = await api<{ version: number; view: TvView | null }>(`/api/rooms/${code}/tv${version !== null ? `?v=${version}` : ""}`);
      if (stop) return;
      if (res.ok) {
        failures = 0;
        setOffline(false);
        version = res.data.version;
        if (res.data.view) {
          offset.current = res.data.view.serverNow - Date.now();
          setView(res.data.view);
        }
      } else if (res.status === 404 || res.status === 410) {
        setFatal(res.message);
        return;
      } else {
        failures++;
        setOffline(true);
      }
      timer = window.setTimeout(tick, failures ? Math.min(8000, 1000 * 2 ** failures) : 900);
    };
    void tick();
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
  }, [code]);

  const serverNow = useCallback(() => Date.now() + offset.current, []);
  return { view, offline, fatal, serverNow };
}

/** Impede a TV ou o notebook de apagar a tela no meio da festa (onde o navegador deixa). */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const l = await navigator.wakeLock.request("screen");
        if (gone) void l.release();
        else lock = l;
      } catch {
        // Sem suporte ou bateria fraca: a tela segue a configuração do aparelho.
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => {});
    };
  }, []);
}
