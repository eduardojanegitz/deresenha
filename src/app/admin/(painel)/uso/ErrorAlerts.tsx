"use client";

import { useEffect, useState } from "react";
import { subscribeDevice } from "@/rooms/alerts";
import { disableErrorAlerts, enableErrorAlerts } from "../../actions";

const FLAG = "deresenha:aviso-erros";

/** Liga neste aparelho o aviso de erro novo. No iPhone, só com o site instalado na tela de início. */
export function ErrorAlerts({ configured }: { configured: boolean }) {
  const [state, setState] = useState<"loading" | "unsupported" | "off" | "busy" | "on">("loading");
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return setState("unsupported");
    let on = false;
    try {
      on = localStorage.getItem(FLAG) === "1" && Notification.permission === "granted";
    } catch {}
    setState(on ? "on" : "off");
  }, []);

  if (!configured) return <p className="muted max-w-[44ch] text-[14px]">Para receber aviso no celular, falta cadastrar na hospedagem as chaves geradas por npm run push:keys.</p>;
  if (state === "loading") return null;
  if (state === "unsupported") return <p className="muted max-w-[44ch] text-[14px]">Este navegador não recebe avisos. No iPhone, instale o DeResenha na tela de início e abra o painel por lá.</p>;

  const toggle = async () => {
    const was = state;
    setState("busy");
    setMsg(null);
    try {
      if (was === "on") {
        const sub = await (await navigator.serviceWorker.getRegistration("/sw.js"))?.pushManager.getSubscription();
        if (sub) await disableErrorAlerts(sub.endpoint);
        localStorage.removeItem(FLAG);
        return setState("off");
      }
      const sub = await subscribeDevice();
      if (!sub) {
        setMsg("As notificações estão bloqueadas para este site no navegador.");
        return setState("off");
      }
      const ok = await enableErrorAlerts(JSON.stringify(sub.toJSON()));
      if (!ok) throw new Error();
      localStorage.setItem(FLAG, "1");
      setMsg("Mandamos um aviso de teste.");
      setState("on");
    } catch {
      setMsg("Não deu para mudar o aviso. Tente de novo.");
      setState(was);
    }
  };
  return (
    <div className="grid justify-items-start gap-1 sm:justify-items-end">
      <button className={`btn ${state === "on" ? "btn-ghost" : ""}`} onClick={toggle} disabled={state === "busy"}>
        {state === "on" ? "Desligar aviso neste aparelho" : "Avisar erros neste aparelho"}
      </button>
      {msg && (
        <span role="status" className="text-[14px] text-[var(--fg-2)]">
          {msg}
        </span>
      )}
    </div>
  );
}
