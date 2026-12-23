"use client";

import { useEffect } from "react";
import { countVisit, reportError } from "./client";

/** Fica em toda página: conta a visita do dia e escuta os erros que ninguém tratou. */
export function Watcher() {
  useEffect(() => {
    const onError = (e: ErrorEvent) => reportError(e.error ?? e.message);
    const onReject = (e: PromiseRejectionEvent) => reportError(e.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onReject);
    countVisit();
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onReject);
    };
  }, []);
  return null;
}
