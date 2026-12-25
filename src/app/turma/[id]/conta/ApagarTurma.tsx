"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { Piece } from "@/brand/Piece";
import { api } from "@/rooms/client";
import { clearAtalho } from "@/turma/atalho";
import { ErrorNote, Sheet } from "@/ui/play";

/** Quem cuida da turma pode acabar com ela inteira. */
export function ApagarTurma({ id, nome }: { id: string; nome: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const close = useCallback(() => setOpen(false), []);
  const apagar = async () => {
    setBusy(true);
    setErr(null);
    const r = await api(`/api/turmas/${id}`, { method: "DELETE" });
    if (r.ok) {
      clearAtalho(id);
      return router.replace("/turma");
    }
    setBusy(false);
    setErr(r.message);
  };
  return (
    <>
      <button className="min-h-11 justify-self-start font-semibold underline underline-offset-4" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        Apagar a turma inteira
      </button>
      <Sheet open={open} onClose={close} title={`Apagar ${nome}?`} piece={<Piece kind="meialua" mood="sad" size={44} />}>
        <p>Some para todo mundo, agora: pessoas, palpites, saldos, figurinhas, times e rankings. Não dá para desfazer.</p>
        <ErrorNote message={err} />
        <button className="btn btn-rosa" disabled={busy} onClick={() => void apagar()}>
          {busy ? "Apagando…" : "Apagar para todo mundo"}
        </button>
        <button className="btn btn-ghost" onClick={close}>
          Ficar com a turma
        </button>
      </Sheet>
    </>
  );
}
