/** Regras puras dos erros: o que ignorar, o que apagar do texto e como juntar os iguais. */
export interface ErrorInput {
  message: string;
  stack?: string;
  place: string;
  version?: string;
}

/** Barulho que não é defeito nosso: internet caindo, extensões, som bloqueado, publicação nova. */
export const isChunkError = (m: string) => /ChunkLoadError|Loading (CSS )?chunk|dynamically imported module|importing a module script failed/i.test(m);
export function isNoise(message: string, stack = "") {
  return (
    isChunkError(message) ||
    /^Script error\.?$|ResizeObserver loop|AbortError|NotAllowedError|Failed to fetch|Load failed|NetworkError|network connection was lost|The operation was aborted|play\(\) request was interrupted/i.test(message) ||
    /(chrome|moz|safari-web|safari)-extension:\/\//.test(stack)
  );
}

/** Tira o que pode identificar alguém: código de sala, convite de turma, parâmetros, e-mails, senhas de banco e textos digitados. */
export function scrub(text: string, max: number, side: "aparelho" | "servidor" = "aparelho") {
  let t = text
    .replace(/\b(postgres(ql)?|https?):\/\/[^\s/]*@[^\s)]*/gi, "[endereço]")
    .replace(/\/(sala|tv|rooms)\/[a-z0-9]{4}(?![a-z0-9])/gi, "/$1/[código]")
    .replace(/\/convite\/[^\s/?#:)"']+/gi, "/convite/[código]")
    .replace(/\?[^\s:)"']*/g, "")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[e-mail]")
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[chave]");
  if (side === "aparelho") t = t.replace(/"[^"\n]*"/g, '"…"');
  return t.trim().slice(0, max);
}

/** Lugar do site, sem o código: "/sala/[código] · quiz". */
export const cleanPlace = (p: string) => scrub(p, 120);

/** Mesmo erro no mesmo lugar é uma linha só: números soltos não separam. */
export const errorKey = (side: string, message: string, place: string) => `${side}|${message.replace(/\d+/g, "#")}|${place}`;

/** "iPhone · Safari", sem versão nem modelo. */
export function deviceName(ua: string) {
  const os = /iPhone|iPod/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "Mac" : /Linux|CrOS/.test(ua) ? "Linux" : "Outro";
  const b = /WhatsApp/.test(ua) ? "WhatsApp" : /Instagram/.test(ua) ? "Instagram" : /FBAN|FBAV/.test(ua) ? "Facebook" : /SamsungBrowser/.test(ua) ? "Samsung" : /Edg/.test(ua) ? "Edge" : /OPR|Opera/.test(ua) ? "Opera" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "outro navegador";
  return `${os} · ${b}`;
}
