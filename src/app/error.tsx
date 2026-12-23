"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Piece } from "@/brand/Piece";
import { reportError } from "@/usage/client";
import { isChunkError } from "@/usage/errors";

/** Algo quebrou nesta página. A partida da sala mora no servidor: recarregar volta para o mesmo ponto. */
export default function ErrorPage({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    // O site foi atualizado com a página aberta: recarregar resolve sozinho (uma vez só).
    if (isChunkError(`${error.name}: ${error.message}`)) {
      try {
        const last = Number(sessionStorage.getItem("deresenha:recarga") ?? 0);
        if (Date.now() - last > 60_000) {
          sessionStorage.setItem("deresenha:recarga", String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {}
    }
    // Com `digest`, o erro foi no servidor e já está registrado lá.
    if (!error.digest) reportError(error);
  }, [error]);
  return (
    <div className="mx-auto grid max-w-[480px] justify-items-center gap-5 px-4 pt-10 pb-16 text-center">
      <Piece kind="meialua" mood="sad" size={110} />
      <h1>Deu ruim aqui</h1>
      <p className="muted">Já ficamos sabendo do problema. Se você estava numa sala, recarregue: a partida continua de onde parou.</p>
      <button className="btn btn-gema" onClick={() => window.location.reload()}>
        Recarregar
      </button>
      <Link href="/" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
        Ir para o início
      </Link>
    </div>
  );
}
