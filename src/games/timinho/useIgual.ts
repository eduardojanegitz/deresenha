"use client";

import { useRef } from "react";

/** O servidor manda tudo de novo a cada novidade. Se o conteúdo é o mesmo, devolve o objeto de antes: nada redesenha nem recomeça. */
export function useIgual<T>(valor: T): T {
  const guardado = useRef<{ valor: T; texto: string } | null>(null);
  if (guardado.current?.valor === valor) return valor;
  const texto = JSON.stringify(valor) ?? "";
  if (guardado.current?.texto !== texto) guardado.current = { valor, texto };
  return guardado.current.valor;
}
