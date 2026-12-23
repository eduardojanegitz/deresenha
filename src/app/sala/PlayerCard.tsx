"use client";

import { useReducedMotion } from "motion/react";
import { useId, useState } from "react";
import { ACCESSORY_NAME, Piece, PIECES } from "@/brand/Piece";
import { HAT_NAME, SEASONS } from "@/brand/seasons";
import { PICKABLE_ACCESSORIES, PIECE_KINDS, type Accessory } from "@/engine/core";
import type { Profile } from "@/rooms/profile";

/**
 * Como a pessoa vai aparecer para a turma: peça grande em cima, apelido logo abaixo, e as escolhas
 * em duas fileiras. Serve para criar e para entrar numa sala, e cabe inteiro na tela do celular.
 */
export function PlayerCard({ value, onChange, error, autoFocus = false }: { value: Profile; onChange: (p: Profile) => void; error?: string | null; autoFocus?: boolean }) {
  const reduce = useReducedMotion();
  const id = useId();
  // Muda a cada toque, para a peça pular de novo mesmo se for a mesma.
  const [hops, setHops] = useState(0);
  const p = PIECES[value.piece];
  const pick = (patch: Partial<Profile>) => {
    onChange({ ...value, ...patch });
    setHops((n) => n + 1);
  };

  return (
    <div className="grid gap-3">
      <div className="grid gap-4 rounded-[28px] p-4 text-[var(--color-tinta)] transition-colors duration-200" style={{ background: p.t }}>
        <div className="grid grid-cols-[104px_minmax(0,1fr)] items-center gap-3">
          <span key={hops} className={hops > 0 && !reduce ? "hop" : ""}>
            <Piece kind={value.piece} mood="happy" size={104} alive accessory={value.accessory} />
          </span>
          {/* A peça fala; o rabinho aponta para ela. */}
          <span className="relative justify-self-start rounded-[18px] bg-white px-3.5 py-3" aria-live="polite">
            <span aria-hidden="true" className="absolute top-1/2 -left-1.5 size-3 -translate-y-1/2 rotate-45 bg-white" />
            <b className="font-display relative block text-[16px] leading-snug font-extrabold">{p.line}</b>
          </span>
        </div>
        <label className="grid gap-1.5">
          <span className="font-bold">Seu apelido</span>
          <input
            className="input !bg-white !text-[var(--color-tinta)]"
            value={value.nickname}
            onChange={(e) => onChange({ ...value, nickname: e.target.value })}
            maxLength={24}
            size={1}
            autoComplete="nickname"
            placeholder="Como a turma te chama"
            autoFocus={autoFocus}
            aria-invalid={!!error}
            aria-describedby={`${id}-erro`}
          />
        </label>
      </div>
      <p id={`${id}-erro`} role="alert" className="text-[15px] font-semibold text-[var(--color-erro)] empty:hidden">
        {error}
      </p>

      <div className="grid grid-cols-6 gap-1.5" role="radiogroup" aria-label="Sua peça">
        {PIECE_KINDS.map((k) => {
          const on = value.piece === k;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={PIECES[k].name}
              title={PIECES[k].name}
              onClick={() => pick({ piece: k })}
              className="grid min-h-[54px] place-items-center rounded-[16px] border-[2.5px] transition-transform active:scale-95"
              style={{ background: on ? PIECES[k].t : "var(--card)", borderColor: on ? "var(--fg)" : "var(--line)" }}
            >
              <Piece kind={k} size={38} className="h-auto w-[min(38px,10vw)]" />
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Enfeite">
        {([null, ...PICKABLE_ACCESSORIES] as (Accessory | null)[]).map((a) => {
          const on = value.accessory === a;
          return (
            <button
              key={a ?? "nenhum"}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => pick({ accessory: a })}
              className={`min-h-11 rounded-[14px] border-[2.5px] px-0.5 text-[13px] font-bold transition-transform active:scale-95 ${on ? "border-[var(--fg)] bg-[var(--fg)] text-[var(--bg)]" : "border-[var(--line)] bg-[var(--card)] text-[var(--fg-2)]"}`}
            >
              {a ? (
                ACCESSORY_NAME[a].split(" ")[0]
              ) : (
                // Com um tema ligado, "sem enfeite" mostra o do tema (o gorro do Natal, o boné...).
                <>
                  <span data-season-default="hat">Nada</span>
                  {SEASONS.filter((s) => s.hat).map((s) => (
                    <span key={s.id} data-season-only={s.id}>
                      {HAT_NAME[s.hat!]}
                    </span>
                  ))}
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
