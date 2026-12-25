"use client";

import { useEffect, useState } from "react";
import { Piece } from "@/brand/Piece";
import { SwitchRow } from "./roomParts";
import { usePush } from "@/rooms/alerts";

/** Cartão do lobby: pedir para ser avisado no celular quando a partida começar. */
export function PushRow({ code, token, amHost }: { code: string; token: string | null; amHost: boolean }) {
  const push = usePush(code, token);
  if (push.state === "hidden" || push.state === "loading") return null;
  return (
    <li className="py-3">
      <PushToggle
        push={push}
        title="Avisar quando começar"
        off={amHost ? "O celular toca quando precisarem de você" : "O celular toca mesmo se você sair do site"}
        on="Ligado, mesmo com o DeResenha fechado"
        unsupported="Este navegador não recebe avisos. O alerta toca só com a sala aberta na tela."
        ios="No iPhone, primeiro instale o DeResenha: botão Compartilhar, depois Adicionar à Tela de Início."
      />
    </li>
  );
}

/** Chave de ligar o aviso, ou por que ela não aparece neste aparelho. */
export function PushToggle({ push, title, off, on, unsupported, ios }: { push: ReturnType<typeof usePush>; title: string; off: string; on: string; unsupported: string; ios: string }) {
  const { state, error, enable, disable } = push;
  if (state === "hidden" || state === "loading") return null;
  const text: Record<string, string> = {
    unsupported,
    "ios-install": ios,
    denied: "Os avisos deste site estão bloqueados. Libere nas configurações do navegador.",
    off,
    busy: "Ativando…",
    on,
  };
  const canToggle = state === "off" || state === "on" || state === "busy";
  return (
    <div>
      {canToggle ? (
        <SwitchRow piece="capsula" mood={state === "on" ? "happy" : "wow"} title={title} hint={text[state]!} checked={state !== "off"} onChange={(next) => state !== "busy" && void (next ? enable() : disable())} />
      ) : (
        <div className="flex items-center gap-3">
          <Piece kind="capsula" mood="sleep" size={40} />
          <p>
            <b className="block leading-tight">{title}</b>
            <span className="muted block text-[14px] leading-snug">{text[state]}</span>
          </p>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1 text-[14px] font-semibold text-[var(--color-erro)]">
          {error}
        </p>
      )}
    </div>
  );
}

/** Botão para abrir a sala na janelinha flutuante (só aparece onde o navegador permite). */
export function PipButton({ supported, onOpen, error }: { supported: boolean; onOpen: () => void; error: string | null }) {
  if (!supported) return null;
  return (
    <div className="mt-6 grid justify-items-center gap-2 text-center">
      <button className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-[15px] font-semibold whitespace-nowrap text-[var(--fg-2)] hover:bg-black/5" onClick={onOpen}>
        <PipIcon />
        Abrir numa janelinha por cima de tudo
      </button>
      {error && (
        <p role="alert" className="text-[14px] font-semibold text-[var(--color-erro)]">
          {error}
        </p>
      )}
    </div>
  );
}

/** Tela da aba principal enquanto a sala está na janelinha. */
export function PipPlaceholder({ code, onBack }: { code: string; onBack: () => void }) {
  return (
    <div className="mx-auto grid max-w-[460px] justify-items-center gap-4 px-4 pt-12 pb-16 text-center">
      <Piece kind="meialua" mood="happy" size={90} alive />
      <h1 className="text-[clamp(26px,7vw,34px)]">A sala {code} está na janelinha</h1>
      <p className="muted max-w-[34ch]">Pode usar o computador à vontade: a janelinha fica por cima das outras e avisa quando a partida começar.</p>
      <button className="btn btn-ghost w-auto px-8" onClick={onBack}>
        Trazer a sala de volta para cá
      </button>
    </div>
  );
}

/** Dentro da janelinha: esconde a barra do topo e pede um toque para liberar o som. */
export function useEmbedMode(embed: boolean) {
  const [needsTap, setNeedsTap] = useState(embed);
  useEffect(() => {
    if (!embed) return;
    document.documentElement.dataset.embed = "1";
    const tap = () => setNeedsTap(false);
    window.addEventListener("pointerdown", tap, { once: true });
    return () => {
      delete document.documentElement.dataset.embed;
      window.removeEventListener("pointerdown", tap);
    };
  }, [embed]);
  return needsTap;
}

export function SoundTapBanner() {
  return (
    <div className="mb-3 rounded-2xl bg-[var(--color-gema)] px-4 py-2.5 text-center text-[15px] font-semibold text-[var(--color-tinta)]" role="note">
      Toque aqui uma vez para o alerta sonoro funcionar na janelinha.
    </div>
  );
}

const PipIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="2.5" y="4" width="19" height="15" rx="3" />
    <rect x="12" y="11" width="7" height="5.5" rx="1.5" fill="currentColor" stroke="none" />
  </svg>
);
