"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadAtalho, type Atalho } from "@/turma/atalho";

/** Atalho para a última turma aberta neste aparelho. */
export function BackToTurma() {
  const [turma, setTurma] = useState<Atalho | null>(null);
  useEffect(() => setTurma(loadAtalho()), []);
  if (!turma) return null;
  return (
    <Link href={`/turma/${turma.id}`} className="btn btn-ceu">
      <span className="min-w-0 [overflow-wrap:anywhere]">Abrir {turma.name}</span>
    </Link>
  );
}
