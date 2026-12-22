"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { codeSchema } from "@/rooms/schema";
import { readCode } from "./readCode";

const COLORS = ["gema", "chiclete", "ceu", "menta"];

/**
 * O código da sala digitado direto nas peças coloridas, iguais às que aparecem no lobby.
 * É um campo só, invisível por cima das quatro (teclado do celular, colar e leitor de tela
 * funcionam como num campo comum). Na quarta letra, já entra.
 */
export function CodeEntry() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [focus, setFocus] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [going, setGoing] = useState(false);

  const enter = (value: string) => {
    const parsed = codeSchema.safeParse(value);
    if (!parsed.success) return setErr(parsed.error.issues[0]?.message ?? "Código inválido.");
    setGoing(true);
    router.push(`/sala/${parsed.data}`);
  };

  return (
    <form
      className="grid justify-items-center gap-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        enter(code);
      }}
    >
      <label htmlFor="codigo" className="font-display text-center text-[clamp(18px,5vw,20px)] leading-tight font-extrabold">
        Tem um código? Digite aqui
      </label>
      <div className="relative">
        <div className="flex gap-2" aria-hidden="true">
          {COLORS.map((c, i) => (
            <span
              key={c}
              className="num grid h-[68px] w-[54px] place-items-center rounded-2xl text-[38px] text-[var(--color-tinta)]"
              style={{
                background: `var(--color-${c})`,
                boxShadow: `0 5px 0 var(--color-${c}-d)`,
                rotate: `${[-4, 3, -2, 4][i]}deg`,
                outline: focus && i === Math.min(code.length, 3) ? "3px solid var(--fg)" : "none",
                outlineOffset: 3,
              }}
            >
              {code[i] ?? ""}
            </span>
          ))}
        </div>
        <input
          id="codigo"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          value={code}
          // 16 px: abaixo disso o iPhone dá zoom na página ao tocar no campo.
          style={{ fontSize: 16 }}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          disabled={going}
          aria-invalid={!!err}
          aria-describedby="codigo-aviso"
          onFocus={() => setFocus(true)}
          onBlur={() => setFocus(false)}
          onChange={(e) => {
            const next = readCode(e.target.value);
            setErr(null);
            setCode(next);
            if (next.length === 4 && next !== code) enter(next);
          }}
        />
      </div>
      <p id="codigo-aviso" role="status" className={`min-h-6 text-center text-[15px] ${err ? "font-bold" : "text-[var(--fg-2)]"}`}>
        {err ?? (going ? "Entrando na sala…" : "São 4 letras e números, na tela de quem criou.")}
      </p>
    </form>
  );
}
