"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Piece } from "@/brand/Piece";
import { VALE_AMOUNT } from "@/engine/bolsa";
import { ErrorNote, Sheet } from "@/ui/play";
import type { BolsaMesa, MesaAcao } from "./mesa";
import { missingText } from "./util";

/* ---------- Vale-Resenha ---------- */

const nameOf = (b: BolsaMesa["b"], conta: string) => b.ranking.find((r) => r.conta === conta)?.name ?? "Alguém";

/** O vale que pede alguma coisa desta pessoa agora, do mais urgente para o menos. */
export function valeFor(b: BolsaMesa["b"]): { conta: string; label: string } | null {
  const mine = b.vales.find((v) => v.conta === b.me);
  if (mine?.phase === "decide") return { conta: mine.conta, label: "Seu mico saiu. Topa?" };
  const vote = b.vales.find((v) => v.conta !== b.me && v.phase === "voto" && v.myVote === null);
  if (vote) return { conta: vote.conta, label: `${nameOf(b, vote.conta)} quebrou! Escolha o mico` };
  if (mine?.phase === "pagando") return { conta: mine.conta, label: "Pague o mico e volte ao jogo" };
  const paying = b.vales.find((v) => v.conta !== b.me && v.phase === "pagando");
  if (paying) return { conta: paying.conta, label: `${nameOf(b, paying.conta)} pagou o mico?` };
  if (mine?.phase === "voto") return { conta: mine.conta, label: "A turma está escolhendo seu mico" };
  if (b.broke && b.me) return { conta: b.me, label: mine ? "Mudou de ideia? Peça o Vale-Resenha" : "Você quebrou. Peça o Vale-Resenha" };
  return null;
}

/** Faixa no alto do pregão. A explicação e os botões ficam na folha, para não empurrar a gangorra. */
export function ValeBar({ mesa, now, onSheet }: { mesa: BolsaMesa; now: number; onSheet: (open: boolean) => void }) {
  const { b, who: faceOf } = mesa;
  const [conta, setConta] = useState<string | null>(null);
  const close = useCallback(() => setConta(null), []);
  useEffect(() => onSheet(conta !== null), [conta, onSheet]);
  const call = valeFor(b);
  const v = b.vales.find((x) => x.conta === conta);
  const mine = conta === b.me;
  // O vale dos outros some quando se resolve: a folha não fica aberta falando sozinha.
  const over = conta !== null && !mine && !v;
  useEffect(() => {
    if (over) setConta(null);
  }, [over]);

  const who = conta ? nameOf(b, conta) : "";
  const person = conta ? faceOf(conta) : undefined;
  const send = (action: MesaAcao, then?: () => void) => void mesa.act(action).then((ok) => ok && then?.());
  const left = v?.until ? missingText(v.until - now) : null;

  return (
    <>
      {call && (
        <button className="mt-1 flex min-h-12 shrink-0 items-center gap-2.5 rounded-2xl bg-[var(--color-lilas)] px-3 text-left font-bold text-[var(--color-tinta)] shadow-[0_4px_0_var(--color-lilas-d)]" aria-haspopup="dialog" onClick={() => setConta(call.conta)}>
          <Piece kind={faceOf(call.conta)?.piece ?? "bolota"} mood="broke" size={32} />
          <span className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">{call.label}</span>
        </button>
      )}
      {createPortal(
        <Sheet open={conta !== null} onClose={close} title={mine ? "Vale-Resenha" : `O mico de ${who}`} piece={<Piece kind={person?.piece ?? "bolota"} mood="broke" size={44} />}>
          {!v || v.phase === "assistindo" ? (
            mine && b.broke ? (
              <>
                <p>Bolso vazio acontece. A turma escolhe um mico, você paga e volta com {VALE_AMOUNT} resenhas.</p>
                <button className="btn btn-gema" disabled={mesa.pending} onClick={() => send({ type: "vale-ask" })}>
                  Pedir o Vale-Resenha
                </button>
                <button className="btn btn-ghost" onClick={close}>
                  Só quero assistir
                </button>
              </>
            ) : (
              <>
                <p>Mico pago. Você já pode apostar de novo.</p>
                <button className="btn btn-gema" onClick={close}>
                  Voltar ao pregão
                </button>
              </>
            )
          ) : v.phase === "voto" ? (
            mine ? (
              <p>A turma está escolhendo entre três micos. {left !== null && `${left}.`}</p>
            ) : (
              <>
                <p>
                  O mais votado ganha. {left !== null && `${left}.`}
                </p>
                {v.options.map((o, i) => (
                  <button key={o} className={`w-full rounded-2xl px-4 py-3.5 text-left leading-snug font-semibold ${v.myVote === i ? "bg-[var(--color-tinta)] text-white" : "bg-[var(--color-sup-2)]"}`} aria-pressed={v.myVote === i} disabled={mesa.pending} onClick={() => send({ type: "vale-vote", conta: v.conta, i })}>
                    {o}
                  </button>
                ))}
              </>
            )
          ) : (
            <>
              <p className="prompt-text">{v.mico}</p>
              {!mine ? (
                v.phase === "decide" ? (
                  <p className="text-[var(--color-tinta-2)]">{who} ainda está decidindo se topa.</p>
                ) : (
                  <button className="btn btn-gema" disabled={mesa.pending} onClick={() => send({ type: "vale-paid", conta: v.conta }, close)}>
                    Pagou! Pode dar as {VALE_AMOUNT}
                  </button>
                )
              ) : v.phase === "decide" ? (
                <>
                  <button className="btn btn-gema" disabled={mesa.pending} onClick={() => send({ type: "vale-answer", ok: true })}>
                    Topo
                  </button>
                  <button className="btn btn-ghost" disabled={mesa.pending} onClick={() => send({ type: "vale-answer", ok: false }, close)}>
                    Não topo, fico só assistindo
                  </button>
                </>
              ) : (
                <p className="text-[var(--color-tinta-2)]">{mesa.slow ? "Pague no grupo da turma." : "Pague na frente da turma."} Quando alguém confirmar, caem {VALE_AMOUNT} resenhas.</p>
              )}
            </>
          )}
          <ErrorNote message={mesa.error} />
        </Sheet>,
        document.body,
      )}
    </>
  );
}
