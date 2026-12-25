"use client";

import { useCallback, useState } from "react";
import { Piece } from "@/brand/Piece";
import { inviteUrl, useShare, type TurmaScreenView } from "@/turma/client";
import { resumoText, whatsappUrl } from "@/turma/resumo";
import { countUse } from "@/usage/client";
import { Sheet } from "@/ui/play";

/** O resumo da semana para o grupo. A pessoa lê antes o que vai mandar. */
export function Resumo({ view, now }: { view: TurmaScreenView; now: number }) {
  const [text, setText] = useState<string | null>(null);
  const { copied, copy } = useShare();
  const [failed, setFailed] = useState(false);
  const close = useCallback(() => setText(null), []);
  const used = () => countUse({ event: "bolsa-turma", detail: "resumo" });
  return (
    <>
      <button
        className="btn btn-ghost"
        aria-haspopup="dialog"
        onClick={() => {
          setFailed(false);
          setText(resumoText(view, now, inviteUrl(view.invite)));
        }}
      >
        Mandar resumo no grupo
      </button>
      <Sheet open={text !== null} onClose={close} title="Resumo para o grupo" piece={<Piece kind="capsula" mood="happy" size={44} />}>
        {/* Os asteriscos viram negrito no WhatsApp: aqui já aparece assim. */}
        <div className="max-h-[42dvh] overflow-y-auto rounded-[20px] rounded-tl-[6px] bg-[var(--color-menta-t)] px-4 py-3 text-[15px] leading-snug whitespace-pre-line text-[var(--color-tinta)] [overflow-wrap:anywhere]" tabIndex={0} role="region" aria-label="Texto do resumo">
          {(text ?? "").split("\n").map((line, i) => {
            const bold = /^\*(.+)\*(.*)$/.exec(line);
            return <p key={i} className="min-h-[.7em]">{bold ? <><b>{bold[1]}</b>{bold[2]}</> : line}</p>;
          })}
        </div>
        <a className="btn btn-gema" href={whatsappUrl(text ?? "")} target="_blank" rel="noopener noreferrer" onClick={used}>
          Mandar no WhatsApp
        </a>
        <button
          className="btn btn-ghost"
          onClick={async () => {
            const ok = await copy(text ?? "");
            setFailed(!ok);
            if (ok) used();
          }}
        >
          {copied ? "Texto copiado" : "Copiar o texto"}
        </button>
        {failed && <p role="alert">Este navegador não deixou copiar. Segure o dedo no texto para selecionar.</p>}
      </Sheet>
    </>
  );
}
