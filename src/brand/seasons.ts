/**
 * Temas sazonais (Natal, e no futuro Carnaval, Festa Junina, Halloween...).
 *
 * Um tema é só uma entrada nesta lista: período em que liga sozinho, cores que trocam,
 * gorro (ou outro enfeite) que as peças usam quando não escolheram nenhum, decoração da tela
 * e frase de boas-vindas. O CSS de cada tema é gerado daqui (ver `seasonCss`), então as telas
 * dos jogos não precisam saber de tema nenhum.
 *
 * Como o tema é escolhido (primeiro que valer):
 * 1. `?tema=natal` na URL fica guardado no aparelho (`?tema=nenhum` desliga, `?tema=auto` volta ao normal);
 * 2. a variável de ambiente `NEXT_PUBLIC_SEASON` (id de um tema, ou "nenhum") força para todo mundo;
 * 3. a data de hoje.
 */

/** Dia do ano no formato [mês, dia], com mês de 1 a 12. */
export type MonthDay = [number, number];

export type SeasonHat = "gorro";
export const HAT_NAME: Record<SeasonHat, string> = { gorro: "Gorro" };

export interface Season {
  id: string;
  name: string;
  /** Liga sozinho entre estas datas (inclusive). Pode virar o ano: [12, 1] até [1, 6]. */
  from: MonthDay;
  to: MonthDay;
  /** Variáveis CSS trocadas no tema (tokens de `globals.css`). */
  colors: Record<string, string>;
  /** Cor da barra do navegador no celular. */
  themeColor?: string;
  /** Enfeite que as peças usam quando a pessoa não escolheu nenhum. */
  hat?: SeasonHat;
  /** Coisas caindo pela tela (neve, confete...). Some para quem pede menos movimento. */
  fall?: { shape: "floco" | "confete"; colors: string[] };
  /** Cordão de luzinhas embaixo da barra do topo. */
  lights?: string[];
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
];

export const SEASON_STORAGE_KEY = "deresenha:tema";
export const SEASON_OFF = "nenhum";

/**
 * Qual tema vale numa data. `forced` é o id de um tema, "nenhum" para desligar, ou vazio para
 * seguir a data. O script inline (`seasonScript`) repete esta regra; os testes conferem os dois.
 */
export function pickSeason(periods: { id: string; from: MonthDay; to: MonthDay }[], month: number, day: number, forced: string | null): string | null {
  if (forced === "nenhum") return null;
  if (forced) {
    for (const p of periods) if (p.id === forced) return forced;
  }
  const n = month * 100 + day;
  for (const p of periods) {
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
  const periods = SEASONS.map((s) => ({ id: s.id, from: s.from, to: s.to, color: s.themeColor ?? null }));
  const forced = process.env.NEXT_PUBLIC_SEASON ?? "";
  return `(function(){try{
var P=${JSON.stringify(periods)},K=${JSON.stringify(SEASON_STORAGE_KEY)},f=${JSON.stringify(forced)}||null;
// Mesma regra de pickSeason, escrita à mão: o código da função muda depois de minificado.
var pick=function(P,m,d,f){if(f==="nenhum")return null;var i;if(f)for(i=0;i<P.length;i++)if(P[i].id===f)return f;var n=m*100+d;for(i=0;i<P.length;i++){var a=P[i].from[0]*100+P[i].from[1],b=P[i].to[0]*100+P[i].to[1];if(a<=b?n>=a&&n<=b:n>=a||n<=b)return P[i].id;}return null;};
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
    rules.push(`${sel} [data-season-only="${s.id}"]{display:revert}`);
    rules.push(`${sel} svg [data-season-only="${s.id}"]{display:inline}`);
    // O que o tema substitui some: o texto normal de boas-vindas, o "Nenhum" do enfeite...
    if (s.greeting) rules.push(`${sel} [data-season-default="greeting"]{display:none}`);
    if (s.hat) rules.push(`${sel} [data-season-default="hat"]{display:none}`);
  }
  return rules.join("\n");
}
