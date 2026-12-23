"use client";

import { useEffect } from "react";
import { reportError } from "@/usage/client";

/** Último recurso: quebrou até a moldura do site, então nada do visual está disponível. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    if (!error.digest) reportError(error);
  }, [error]);
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#0f6b52", color: "#fff3d6", fontFamily: "system-ui, sans-serif", textAlign: "center" }}>
        <div style={{ padding: 24 }}>
          <h1>Deu ruim aqui</h1>
          <p>Já ficamos sabendo. Recarregue para continuar.</p>
          <button onClick={() => window.location.reload()} style={{ minHeight: 48, padding: "0 28px", border: 0, borderRadius: 16, background: "#ffc23d", color: "#14241e", font: "inherit", fontWeight: 800 }}>
            Recarregar
          </button>
        </div>
      </body>
    </html>
  );
}
