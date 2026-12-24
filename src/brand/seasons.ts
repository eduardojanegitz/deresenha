/**
 * Temas que mudam o visual do site inteiro: os de época (Natal, Carnaval, Festa Junina, Halloween)
 * ligam sozinhos na data; os outros (Noite neon, Praia...) só quando alguém escolhe.
 *
 * Um tema é só uma entrada nesta lista: período em que liga sozinho, cores que trocam,
 * gorro (ou outro enfeite) que as peças usam quando não escolheram nenhum, decoração da tela
 * e frase de boas-vindas. O CSS de cada tema é gerado daqui (ver `seasonCss`), então as telas
 * dos jogos não precisam saber de tema nenhum.
 *
 * Como o tema é escolhido (primeiro que valer):
 * 1. a escolha em "Visual do site" (`SeasonPicker`) ou `?tema=natal` na URL, guardada no aparelho (`?tema=nenhum` desliga, `?tema=auto` volta ao normal);
 * 2. a variável de ambiente `NEXT_PUBLIC_SEASON` (id de um tema, ou "nenhum") força para todo mundo;
 * 3. a data de hoje.
 */

/** Dia do ano no formato [mês, dia], com mês de 1 a 12. */
export type MonthDay = [number, number];

export type SeasonHat = "gorro" | "plumas" | "palha" | "bruxa" | "antenas" | "escuros" | "bone" | "capacete";
export const HAT_NAME: Record<SeasonHat, string> = { gorro: "Gorro", plumas: "Plumas", palha: "Palha", bruxa: "Bruxa", antenas: "Antenas", escuros: "Escuros", bone: "Boné", capacete: "Capacete" };
/** O que cai pela tela (brasa e bolha sobem). */
export type FallShape = "floco" | "confete" | "estrela" | "morcego" | "brasa" | "bolha";

export interface Season {
  id: string;
  name: string;
  /** Liga sozinho entre estas datas (inclusive). Pode virar o ano: [12, 1] até [1, 6]. Sem datas, só quando alguém escolhe. */
  from?: MonthDay;
  to?: MonthDay;
  /** Variáveis CSS trocadas no tema (tokens de `globals.css`). */
  colors: Record<string, string>;
  /** Cor da barra do navegador no celular. */
  themeColor?: string;
  /** Enfeite que as peças usam quando a pessoa não escolheu nenhum. */
  hat?: SeasonHat;
  /** Coisas caindo pela tela (neve, confete...). Some para quem pede menos movimento. */
  fall?: { shape: FallShape; colors: string[] };
  /** Cordão de luzinhas embaixo da barra do topo. */
  lights?: string[];
  /** Bandeirinhas no lugar das luzinhas. */
  flags?: string[];
  /** Frase de boas-vindas da página inicial. */
  greeting?: string;
}

export const SEASONS: Season[] = [
  {
    id: "natal",
    name: "Natal",
    from: [12, 1],
    to: [1, 6],
    colors: {
      // Botões, interruptores e a mesa da página inicial ficam vermelho de Natal;
      // o tom escuro das revelações continua verde, agora verde-pinheiro.
      "--color-feltro": "#c8312f",
      "--color-feltro-d": "#8f1d20",
      "--color-noite": "#0c3a27",
      "--color-noite-2": "#124a33",
      "--color-noite-3": "#072818",
      "--color-giz": "#f3f6f2",
    },
    themeColor: "#c8312f",
    hat: "gorro",
    fall: { shape: "floco", colors: ["#ffffff", "#e3f1ff", "#ffffff"] },
    lights: ["#e2434b", "#ffc23d", "#43c59e", "#6ec1ff", "#ff8a3d"],
    greeting: "Natal com a turma reunida? Escolhe um jogo, coloca os nomes e começa. Da ceia ao amigo secreto, sem cadastro.",
  },
  {
    id: "carnaval",
    name: "Carnaval",
    from: [2, 1],
    to: [2, 29],
    colors: {
      "--color-feltro": "#c2187a",
      "--color-feltro-d": "#8a0f56",
      "--color-noite": "#3f0d4f",
      "--color-noite-2": "#541467",
      "--color-noite-3": "#2b0737",
      "--color-noite-linha": "#7a2a92",
      "--color-noite-fg-2": "#e3bdee",
      "--color-noite-off": "#6b2a80",
      "--color-noite-off-t": "#b98ac8",
      "--color-giz": "#fdf3fa",
      "--color-sup-2": "#f7e1ef",
      "--color-linha": "#ecc9de",
    },
    themeColor: "#c2187a",
    hat: "plumas",
    fall: { shape: "confete", colors: ["#ff6f91", "#ffc23d", "#43c59e", "#6ec1ff", "#b7a4ff"] },
    greeting: "É Carnaval! Entre um bloco e outro, junta a turma, escolhe um jogo e começa. Sem cadastro.",
  },
  {
    id: "junina",
    name: "Festa Junina",
    from: [6, 1],
    to: [6, 30],
    colors: {
      "--color-feltro": "#b23a1c",
      "--color-feltro-d": "#7e2610",
      "--color-noite": "#4a2312",
      "--color-noite-2": "#60301a",
      "--color-noite-3": "#331608",
      "--color-noite-linha": "#855032",
      "--color-noite-fg-2": "#e8c9ae",
      "--color-noite-off": "#75432a",
      "--color-noite-off-t": "#c79f86",
      "--color-giz": "#fdf6e6",
      "--color-sup-2": "#f6e8cb",
      "--color-linha": "#ead5ad",
    },
    themeColor: "#b23a1c",
    hat: "palha",
    fall: { shape: "brasa", colors: ["#ff8a3d", "#ffc23d", "#f0602b"] },
    flags: ["#e2434b", "#ffc23d", "#3e97da", "#43c59e", "#ff8a3d"],
    greeting: "Olha a chuva! É mentira. Pega o milho, chama a turma para perto da fogueira e escolhe um jogo.",
  },
  {
    id: "halloween",
    name: "Halloween",
    from: [10, 20],
    to: [10, 31],
    colors: {
      "--color-feltro": "#5b2a9d",
      "--color-feltro-d": "#3e1b70",
      "--color-noite": "#22143a",
      "--color-noite-2": "#32204f",
      "--color-noite-3": "#150b26",
      "--color-noite-linha": "#54397c",
      "--color-noite-fg-2": "#cdbde6",
      "--color-noite-off": "#45306a",
      "--color-noite-off-t": "#9c86bf",
      "--color-giz": "#f5f1fa",
      "--color-sup-2": "#e8dff3",
      "--color-linha": "#d6c8e6",
    },
    themeColor: "#5b2a9d",
    hat: "bruxa",
    fall: { shape: "morcego", colors: ["#3e1b70", "#5b2a9d", "#22143a"] },
    lights: ["#ff8a3d", "#b7a4ff", "#ff8a3d", "#43c59e"],
    greeting: "Noite de susto e risada. Apaga a luz, junta a turma e escolhe um jogo, se tiver coragem.",
  },
  {
    id: "neon",
    name: "Noite neon",
    colors: {
      "--color-feltro": "#3f35dc",
      "--color-feltro-d": "#2a22a3",
      "--color-noite": "#12103f",
      "--color-noite-2": "#1e1b5c",
      "--color-noite-3": "#0a0828",
      "--color-noite-linha": "#3f3a9c",
      "--color-noite-fg-2": "#c0bff0",
      "--color-noite-off": "#302c7c",
      "--color-noite-off-t": "#8f8cd0",
      "--color-giz": "#f2f1fd",
      "--color-sup-2": "#e2e0fa",
      "--color-linha": "#ccc9f0",
    },
    themeColor: "#3f35dc",
    hat: "antenas",
    fall: { shape: "estrela", colors: ["#ff6f91", "#6ec1ff", "#ffc23d", "#43c59e"] },
    lights: ["#ff4fa3", "#35d6ff", "#ffe14d", "#7dff9b"],
    greeting: "Aumenta o som e chama a turma. A pista está aberta: escolhe um jogo e começa.",
  },
  {
    id: "praia",
    name: "Praia",
    colors: {
      "--color-feltro": "#00778a",
      "--color-feltro-d": "#005665",
      "--color-noite": "#06404f",
      "--color-noite-2": "#0c5467",
      "--color-noite-3": "#032c37",
      "--color-noite-linha": "#1f7286",
      "--color-noite-fg-2": "#b5dbe4",
      "--color-noite-off": "#1b6679",
      "--color-noite-off-t": "#7fb3c0",
      "--color-giz": "#fdf8ea",
      "--color-sup-2": "#f3ebd2",
      "--color-linha": "#e4d8b6",
    },
    themeColor: "#00778a",
    hat: "escuros",
    fall: { shape: "bolha", colors: ["#6ec1ff", "#43c59e", "#3e97da"] },
    greeting: "Pé na areia, turma na sombra. Escolhe um jogo e começa antes que o picolé derreta.",
  },
  {
    id: "jogo",
    name: "Dia de jogo",
    colors: {
      "--color-feltro": "#0a7a3c",
      "--color-feltro-d": "#07562a",
      "--color-noite": "#0d2a66",
      "--color-noite-2": "#153a85",
      "--color-noite-3": "#081c47",
      "--color-noite-linha": "#2f58ad",
      "--color-noite-fg-2": "#bdcff2",
      "--color-noite-off": "#28509f",
      "--color-noite-off-t": "#8ba5d9",
      "--color-giz": "#fdfaea",
      "--color-sup-2": "#f3efcc",
      "--color-linha": "#e2dca6",
    },
    themeColor: "#0a7a3c",
    hat: "bone",
    fall: { shape: "confete", colors: ["#1fa35a", "#ffd23d", "#2f6fe0"] },
    flags: ["#1fa35a", "#ffd23d", "#2f6fe0", "#ffd23d"],
    greeting: "Hoje tem jogo! No aquecimento, no intervalo ou depois do apito, a turma joga aqui.",
  },
  {
    id: "espaco",
    name: "Espaço",
    colors: {
      "--color-feltro": "#2b4c8c",
      "--color-feltro-d": "#1c3463",
      "--color-noite": "#0c1730",
      "--color-noite-2": "#172748",
      "--color-noite-3": "#060d1e",
      "--color-noite-linha": "#33497a",
      "--color-noite-fg-2": "#b9c9e8",
      "--color-noite-off": "#273b66",
      "--color-noite-off-t": "#8096c2",
      "--color-giz": "#f0f3f9",
      "--color-sup-2": "#dfe6f1",
      "--color-linha": "#c9d4e6",
    },
    themeColor: "#2b4c8c",
    hat: "capacete",
    fall: { shape: "estrela", colors: ["#8c76e0", "#3e97da", "#ffc23d"] },
    greeting: "Tripulação a bordo? Escolhe um jogo e começa a contagem: três, dois, um, resenha.",
  },
];

/** Cores do site sem tema, para desenhar o cartão "Clássico" mesmo com outro tema ligado. */
export const CLASSIC_COLORS: Record<string, string> = {
  "--color-feltro": "#0f6b52",
  "--color-noite-2": "#114a3a",
  "--color-noite-3": "#062a20",
  "--color-giz": "#f1f4ef",
};
export const CLASSIC_THEME_COLOR = "#0F6B52";

export const SEASON_STORAGE_KEY = "deresenha:tema";
export const SEASON_OFF = "nenhum";

/**
 * Qual tema vale numa data. `forced` é o id de um tema, "nenhum" para desligar, ou vazio para
 * seguir a data. O script inline (`seasonScript`) repete esta regra; os testes conferem os dois.
 */
export function pickSeason(periods: { id: string; from?: MonthDay | null; to?: MonthDay | null }[], month: number, day: number, forced: string | null): string | null {
  if (forced === "nenhum") return null;
  if (forced) {
    for (const p of periods) if (p.id === forced) return forced;
  }
  const n = month * 100 + day;
  for (const p of periods) {
    if (!p.from || !p.to) continue;
    const a = p.from[0] * 100 + p.from[1];
    const b = p.to[0] * 100 + p.to[1];
    if (a <= b ? n >= a && n <= b : n >= a || n <= b) return p.id;
  }
  return null;
}

/** O tema de agora, pela data e pela variável de ambiente (sem olhar o aparelho). */
export function seasonAt(date: Date, forced: string | null = process.env.NEXT_PUBLIC_SEASON ?? null): Season | null {
  const id = pickSeason(SEASONS, date.getMonth() + 1, date.getDate(), forced || null);
  return SEASONS.find((s) => s.id === id) ?? null;
}

/**
 * Script que roda antes da primeira pintura e põe `data-season` no `<html>`. Usa o relógio de
 * quem abre a página (as páginas são geradas uma vez só no servidor, então a data dele não serve).
 */
export function seasonScript(): string {
  const periods = SEASONS.map((s) => ({ id: s.id, from: s.from ?? null, to: s.to ?? null, color: s.themeColor ?? null }));
  const forced = process.env.NEXT_PUBLIC_SEASON ?? "";
  return `(function(){try{
var P=${JSON.stringify(periods)},K=${JSON.stringify(SEASON_STORAGE_KEY)},f=${JSON.stringify(forced)}||null;
// Mesma regra de pickSeason, escrita à mão: o código da função muda depois de minificado.
var pick=function(P,m,d,f){if(f==="nenhum")return null;var i;if(f)for(i=0;i<P.length;i++)if(P[i].id===f)return f;var n=m*100+d;for(i=0;i<P.length;i++){if(!P[i].from)continue;var a=P[i].from[0]*100+P[i].from[1],b=P[i].to[0]*100+P[i].to[1];if(a<=b?n>=a&&n<=b:n>=a||n<=b)return P[i].id;}return null;};
var q=new URLSearchParams(location.search).get("tema");
if(q!==null){if(q===""||q==="auto")localStorage.removeItem(K);else localStorage.setItem(K,q);}
var mine=localStorage.getItem(K);if(mine)f=mine;
var d=new Date(),id=pick(P,d.getMonth()+1,d.getDate(),f);
if(!id)return;
document.documentElement.setAttribute("data-season",id);
var c=null;for(var i=0;i<P.length;i++)if(P[i].id===id)c=P[i].color;
if(c)document.addEventListener("DOMContentLoaded",function(){var m=document.querySelectorAll('meta[name="theme-color"]');for(var j=0;j<m.length;j++)m[j].setAttribute("content",c);});
}catch(e){}})();`;
}

/**
 * CSS gerado de `SEASONS`: troca de cores e quais enfeites, decorações e textos de cada tema
 * aparecem. Fora de tema, tudo marcado com `data-season-only` fica escondido. Esses elementos
 * devem ser só embrulhos, sem classe de `display` (o tema devolve o display padrão da tag).
 */
export function seasonCss(): string {
  const rules = [`[data-season-only]{display:none}`];
  for (const s of SEASONS) {
    const sel = `html[data-season="${s.id}"]`;
    const vars = Object.entries(s.colors)
      .map(([k, v]) => `${k}:${v};`)
      .join("");
    if (vars) rules.push(`${sel}{${vars}}`);
    // O cordão pende da barra do topo: as telas de jogo descem um pouco para ele não cobrir a primeira linha.
    if (s.lights || s.flags) rules.push(`${sel} .phase-stage{padding-top:14px}`);
    rules.push(`${sel} [data-season-only="${s.id}"]{display:revert}`);
    rules.push(`${sel} svg [data-season-only="${s.id}"]{display:inline}`);
    // O que o tema substitui some: o texto normal de boas-vindas, o "Nenhum" do enfeite...
    if (s.greeting) rules.push(`${sel} [data-season-default="greeting"]{display:none}`);
    if (s.hat) rules.push(`${sel} [data-season-default="hat"]{display:none}`);
  }
  return rules.join("\n");
}
