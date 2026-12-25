import { useCallback, useEffect, useState } from "react";
import type { Move } from "@/engine/bolsa";

/**
 * O que esta pessoa já viu, guardado no aparelho. `ready` só depois de ler: antes disso a tela não
 * pode mostrar nada que estrague a surpresa.
 */
export function useMark(key: string) {
  const [mark, setMark] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    try {
      setMark(localStorage.getItem(key));
    } catch {
      setMark(null);
    }
  }, [key]);
  const save = useCallback(
    (value: string) => {
      setMark(value);
      try {
        localStorage.setItem(key, value);
      } catch {}
    },
    [key],
  );
  return { mark: mark ?? null, ready: mark !== undefined, save };
}

const WEEK = 7 * 24 * 60 * 60_000;
/**
 * Mesadas que a pessoa ainda não viu. A de boas-vindas, de quem entra no meio do mês, não conta.
 * `seen` nulo: aparelho novo, só mostra a desta semana.
 */
export function newMesadas(extrato: readonly Move[], joinedAt: number, seen: number | null, now: number): { count: number; total: number; last: number } | null {
  const since = Math.max(joinedAt, seen ?? now - WEEK);
  const list = extrato.filter((m) => m.kind === "mesada" && m.at > since);
  if (list.length === 0) return null;
  return { count: list.length, total: list.reduce((t, m) => t + m.v, 0), last: Math.max(...list.map((m) => m.at)) };
}
