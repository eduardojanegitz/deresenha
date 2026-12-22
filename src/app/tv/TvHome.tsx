"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Piece } from "@/brand/Piece";
import { codeSchema } from "@/rooms/schema";

/** Entrada do telão: só o código, porque digitar no controle da TV é chato. */
export function TvHome() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const open = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = codeSchema.safeParse(code);
    if (!parsed.success) return setErr(parsed.error.issues[0]?.message ?? "Código inválido.");
    router.push(`/tv/${parsed.data}`);
  };
  return (
    <div className="mx-auto grid max-w-[560px] gap-6 px-4 pt-6 pb-16">
      <div className="flex items-center gap-4">
        <Piece kind="estrela" mood="happy" size={72} alive />
        <div>
          <h1>Modo TV</h1>
          <p className="muted mt-1">Esta tela vira o telão da festa. Cada um joga no próprio celular.</p>
        </div>
      </div>
      <form onSubmit={open} className="card grid gap-4 rounded-[28px] p-5" noValidate>
        <label className="grid gap-2">
          <span className="label">Código da sala</span>
          <input
            className="input num h-20 text-center text-[44px] tracking-[0.3em] uppercase"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase().slice(0, 4));
              setErr(null);
            }}
            autoCapitalize="characters"
            autoComplete="off"
            autoFocus
            maxLength={4}
            placeholder="ABCD"
            aria-invalid={!!err}
            aria-describedby="tv-err"
          />
        </label>
        <p id="tv-err" role="alert" className="text-[15px] font-semibold text-[var(--color-erro)] empty:hidden">
          {err}
        </p>
        <button className="btn btn-gema" type="submit">
          Abrir o telão
        </button>
      </form>
      <p className="muted text-center">
        Ainda não tem sala? <Link href="/sala" className="font-semibold underline underline-offset-4">Crie uma no celular</Link> e volte com o código.
      </p>
    </div>
  );
}
