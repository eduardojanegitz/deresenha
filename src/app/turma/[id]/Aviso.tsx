"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { InstallSteps } from "@/app/InstallApp";
import { PushToggle } from "@/app/sala/[code]/RoomAlerts";
import { Piece } from "@/brand/Piece";
import { usePushAt } from "@/rooms/alerts";
import { useInstall } from "@/ui/install";
import { Sheet } from "@/ui/play";

/** O aviso diário neste aparelho. No iPhone, primeiro vem o app instalado, que entra na conta por um código. */
export function useAvisoDaTurma(id: string) {
  return usePushAt({ path: `/api/turmas/${id}/aviso`, flag: `deresenha:aviso-turma:${id}`, renew: true });
}

export function AvisoDiario({ id, push }: { id: string; push: ReturnType<typeof useAvisoDaTurma> }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const { platform } = useInstall();
  return (
    <>
      <PushToggle push={push} title="Avisar quando tiver novidade" off="No máximo um aviso por dia, perto das 19h" on="Ligado. No máximo um por dia, perto das 19h" unsupported="Este navegador não recebe avisos. Tente pelo Chrome ou pelo app instalado." ios="No iPhone, o aviso só chega no app instalado." />
      {push.state === "ios-install" && (
        <button className="btn btn-ghost" aria-haspopup="dialog" onClick={() => setOpen(true)}>
          Como receber no iPhone
        </button>
      )}
      <Sheet open={open} onClose={close} title="Avisos no iPhone" piece={<Piece kind="meialua" mood="happy" size={44} />}>
        <p>Primeiro, coloque o DeResenha na tela inicial:</p>
        <InstallSteps platform={platform} />
        <p>
          O app abre sem a sua conta. Gere um código em{" "}
          <Link href={`/turma/${id}/conta#aparelho`} className="font-semibold underline underline-offset-4" onClick={close}>
            Ajustes
          </Link>
          , abra o app, toque em <b>Abrir a Bolsa da Turma</b> e em <b>Já tenho conta em uma turma</b>. Depois é só ligar o aviso por lá.
        </p>
        <button className="btn" onClick={close}>
          Entendi
        </button>
      </Sheet>
    </>
  );
}
