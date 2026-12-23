import type { Instrumentation } from "next";

/** Erros ao montar as páginas no servidor. Os das rotas da sala passam pelo `handle` (src/server/http.ts). */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  // A condição precisa envolver o import: é assim que o Next deixa o web-push fora da versão "edge".
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { saveServerError } = await import("./server/errors");
    await saveServerError(error, context.routePath);
  }
};
