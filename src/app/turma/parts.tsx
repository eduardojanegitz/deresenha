"use client";

import Link from "next/link";
import { Piece } from "@/brand/Piece";
import type { MesaErro } from "@/games/bolsa/mesa";

/** Quando não dá para mostrar a turma: diz o que houve e por onde seguir. */
export function Barrado({ error }: { error: MesaErro }) {
  const later = error.code === "not-ready";
  return (
    <div className="mx-auto grid max-w-[460px] justify-items-center gap-5 px-4 pt-12 pb-16 text-center">
      <Piece kind={later ? "meialua" : "pino"} mood={later ? "sleep" : "sus"} size={124} alive />
      <h1>{later ? "As turmas ainda não abriram" : error.code === "invite" ? "Esse convite não vale mais" : "Você não está nesta turma"}</h1>
      <p>{error.code === "invite" ? "Peça o link novo para a turma." : error.message}</p>
      {!later && (
        <Link href="/turma/entrar" className="btn btn-gema">
          Já tenho conta
        </Link>
      )}
      <Link href={later ? "/" : "/turma"} className="btn btn-ghost">
        {later ? "Voltar ao início" : "Minhas turmas"}
      </Link>
    </div>
  );
}

export const Loading = ({ label }: { label: string }) => (
  <div className="grid justify-items-center gap-3 px-4 pt-24 text-center" role="status">
    <Piece kind="pino" mood="sus" size={84} alive />
    <p className="muted">{label}</p>
  </div>
);
