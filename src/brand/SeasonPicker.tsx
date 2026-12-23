"use client";

import { useEffect, useState } from "react";
import { PIECE_KINDS } from "@/engine/core";
import { Piece } from "./Piece";
import { chooseSeason, readSeasonChoice, SEASON_AUTO, seasonFor } from "./seasonChoice";
import { CLASSIC_COLORS, SEASON_OFF, SEASONS } from "./seasons";

/**
 * Escolha do visual do site. Cada cartão é uma amostra do próprio tema: fundo, mesa e uma peça
 * com o enfeite dele. `narrow` é para caber numa folha, com duas colunas também no computador.
 */
export function SeasonPicker({ narrow = false }: { narrow?: boolean }) {
  // Só o navegador sabe a escolha e a data; até lá, nenhum cartão aparece marcado.
  const [choice, setChoice] = useState<string | null>(null);
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    setChoice(readSeasonChoice());
    setToday(seasonFor(SEASON_AUTO));
  }, []);

  const now = SEASONS.find((s) => s.id === today);
  const options = [
    { id: SEASON_AUTO, name: "Automático", hint: now ? `Hoje: ${now.name}` : "Muda nas festas", season: now },
    { id: SEASON_OFF, name: "Clássico", hint: "", season: undefined },
    ...SEASONS.map((s) => ({ id: s.id, name: s.name, hint: "", season: s })),
  ];

  return (
    <div role="radiogroup" aria-label="Visual do site" className={`grid grid-cols-2 gap-3 ${narrow ? "" : "sm:grid-cols-3 md:grid-cols-5"}`}>
      {options.map((o, i) => {
        const on = choice === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => {
              setChoice(o.id);
              chooseSeason(o.id);
            }}
            style={{ ...CLASSIC_COLORS, ...o.season?.colors } as React.CSSProperties}
            className={`grid grid-rows-[1fr_auto] overflow-hidden rounded-[22px] border-[3px] bg-[var(--color-giz)] text-left transition-transform active:scale-[.97] ${on ? "border-[var(--color-tinta)]" : "border-[var(--color-sup-2)]"}`}
          >
            <span className="grid justify-items-center pt-8">
              <Piece kind={PIECE_KINDS[i % PIECE_KINDS.length]!} mood={on ? "happy" : "neutral"} size={56} hat={o.season?.hat ?? null} />
            </span>
            <span className="-mt-1.5 grid min-h-[58px] content-center gap-0.5 rounded-t-[16px] bg-[var(--color-noite-2)] px-3 py-2 text-white">
              <span className="flex items-center justify-between gap-1.5">
                <b className="font-display text-[16px] leading-tight font-extrabold">{o.name}</b>
                {on && (
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-gema)" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" className="shrink-0" aria-hidden="true">
                    <path d="M5 13l5 5L19 7" />
                  </svg>
                )}
              </span>
              {o.hint && <span className="text-[13px] leading-tight text-white/80">{o.hint}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
