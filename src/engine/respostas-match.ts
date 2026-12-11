/**
 * Respostas Sem Perguntas: o "juiz" que decide se um palpite é a mesma pergunta da carta.
 *
 * Não compara só letras: cada pergunta vira um conjunto de PALAVRAS DE CONTEÚDO
 * ("Qual é o maior planeta do Sistema Solar?" → maior, planeta, sistema, solar), sem acento,
 * pontuação, artigos e palavras de pergunta. O palpite vale quando tem todas essas palavras
 * (aceitando errinhos de digitação, plural e verbos parecidos) e pouca coisa a mais.
 *
 * Para não aceitar perguntas DIFERENTES que usam palavras parecidas:
 * - "onde", "quando", "quanto" e "por que" contam como palavras de verdade: "Quando nasceu?"
 *   nunca vale por "Onde nasceu?";
 * - "não"/"nunca"/"sem" precisam bater dos dois lados;
 * - palavras pequenas precisam estar certinhas ("maior" e "menor" são diferentes);
 * - palpite com palavras da RESPOSTA ("Júpiter é o maior planeta?") não vale: queremos a pergunta.
 * Cada carta ainda traz jeitos alternativos de perguntar a mesma coisa (`alts`).
 *
 * Tudo roda no servidor, na hora, sem depender de serviço externo. Um juiz com IA poderia
 * entrar como segunda opinião aqui (com tempo limite e esta regra como reserva), mas a partida
 * nunca depende dele.
 */

export interface AnswerWord {
  /** O miolo da palavra (letras e números), que fica escondido. */
  core: string;
  /** Pontuação colada antes e depois (aspas, vírgula, ponto...), sempre visível. */
  pre: string;
  post: string;
}

const LETTER = /[\p{L}\p{N}]/u;

/** Quebra a frase-resposta em blocos. Pontuação solta gruda na palavra vizinha. */
export function splitAnswer(answer: string): AnswerWord[] {
  const out: AnswerWord[] = [];
  for (const piece of answer.trim().split(/\s+/)) {
    if (!piece) continue;
    const chars = [...piece];
    const first = chars.findIndex((c) => LETTER.test(c));
    if (first < 0) {
      // Só pontuação ("—", "?"): vai junto da palavra anterior.
      const prev = out[out.length - 1];
      if (prev) prev.post += ` ${piece}`;
      continue;
    }
    let last = chars.length - 1;
    while (last > first && !LETTER.test(chars[last]!)) last--;
    out.push({ pre: chars.slice(0, first).join(""), core: chars.slice(first, last + 1).join(""), post: chars.slice(last + 1).join("") });
  }
  return out;
}

/* ---------- normalização ---------- */

export const plain = (t: string) =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/(\d)[.,](\d)/g, "$1$2")
    .replace(/(\d+)\s*[ºª°]/g, "$1")
    .replace(/-/g, "")
    .replace(/[^a-z0-9@]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Chave para saber se a pessoa mandou o mesmo palpite duas vezes. */
export const guessKey = (t: string) => plain(t).replace(/\s+/g, "");

const PHRASES: [RegExp, string][] = [
  [/\b(em|de|no|na) (que|qual) ano\b|\bqual (foi )?(o )?ano\b|\bque ano\b|\bquando\b/g, " @quando "],
  [/\b(em|de|no|na|para) (que|qual) (pais|cidade|lugar|estado|continente|regiao|parte)\b|\b(de |para )?onde\b|\baonde\b/g, " @onde "],
  [/\bpor (que|qual motivo|qual razao)\b|\bporque\b|\bpq\b|\bqual (e )?(o )?motivo\b/g, " @porque "],
  [/\bquant(o|a|os|as)\b/g, " @quanto "],
  [/\bcomo (se )?chama(m|va)?\b|\bo que\b|\be que\b/g, " "],
];

const STOP = new Set(
  (
    "a o as os um uma uns umas de do da dos das d no na nos nas num numa nuns numas em ao aos e eh foi era sao ser seria sera fui " +
    "esta estao estava estavam tem tinha tinham teve ter tera ha que qual quais quem se ja la isso isto esse essa este aquele aquela aquilo " +
    "ele ela eles elas seu sua seus suas meu minha nosso nossa me te lhe pra pro pras pros para por pelo pela pelos pelas com como " +
    "nome chama chamado chamada chamados chamava conhecido conhecida conhecidos conhecidas famoso famosa ficou fica ficam ficar " +
    "existe existem algum alguma voce vc sabe diz diga entao afinal mesmo tambem so x vs versus ai"
  ).split(" "),
);

/** Palavras que, sobrando no palpite, mudam a pergunta ("capital do Brasil ANTES de Brasília"). */
const CHANGERS = ["antes", "depois", "primeiro", "ultimo", "segundo", "terceiro", "maior", "menor", "mai", "menos", "melhor", "pior", "antigo", "novo", "unico", "nao"];

/** Palavras que, se faltarem no palpite, não fazem diferença. */
const SOFT = new Set(["atual", "atualmente", "historia", "hoje", "oficial", "inteiro", "todo", "toda", "sempre", "verdade", "normalmente", "geralmente", "comum", "mundo"]);

const NUM: Record<string, string> = {
  dois: "2", duas: "2", tres: "3", quatro: "4", cinco: "5", seis: "6", sete: "7", oito: "8", nove: "9", dez: "10", onze: "11", doze: "12",
  quinze: "15", vinte: "20", trinta: "30", cinquenta: "50", setenta: "70", cem: "100", mil: "1000", primeiro: "primeiro",
};

const NOSTEM = new Set(["pais", "mais", "tres", "deus", "lapis", "onibus", "virus", "bonus", "atlas", "simpsons", "chaves", "friends", "jesus", "paris"]);

function stem(w: string): string {
  if (/^\d+$/.test(w) || NOSTEM.has(w) || w.length <= 3) return w;
  if (w.length > 4 && (w.endsWith("oes") || w.endsWith("aes"))) return `${w.slice(0, -3)}ao`;
  if (w.length > 4 && w.endsWith("ais")) return `${w.slice(0, -3)}al`;
  if (w.length > 4 && w.endsWith("eis")) return `${w.slice(0, -3)}el`;
  if (w.length > 4 && w.endsWith("ois")) return `${w.slice(0, -3)}ol`;
  if (w.length > 4 && /(r|z|s)es$/.test(w)) return w.slice(0, -2);
  if (w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** Sinônimos que não mudam a pergunta (chaves já no singular, sem acento). */
const SYN: Record<string, string> = {
  clube: "time", equipe: "time", selecao: "time",
  cancao: "musica",
  canta: "cantar", cantou: "cantar", cantam: "cantar", cantava: "cantar", cantaram: "cantar", gravou: "cantar", gravaram: "cantar", interpreta: "cantar",
  venceu: "ganhar", ganhou: "ganhar", conquistou: "ganhar", vence: "ganhar", ganha: "ganhar", venceram: "ganhar", ganharam: "ganhar", levou: "ganhar", ganhar: "ganhar", vencer: "ganhar", conquistar: "ganhar",
  criou: "criar", fundou: "criar", inventou: "criar", inventaram: "criar", criaram: "criar", fundaram: "criar", criador: "criar", fundador: "criar", inventor: "criar",
  inventado: "criar", inventada: "criar", criado: "criar", criada: "criar", fundado: "criar", fundada: "criar", inventar: "criar", fundar: "criar", surgiu: "criar", nasceu: "criar", surgir: "criar", nascer: "criar",
  partida: "jogo", game: "jogo",
  treinador: "tecnico", treinou: "tecnico", comandou: "tecnico",
  goleador: "artilheiro",
  cachorra: "cachorro", cadela: "cachorro", cao: "cachorro", cachorrinho: "cachorro",
  bicho: "animal",
  comida: "alimento",
  terra: "mundo", planeta_terra: "mundo",
  vive: "morar", mora: "morar", moram: "morar", vivem: "morar", morava: "morar", viviam: "morar", moravam: "morar", morar: "morar", viver: "morar",
  nunca: "nao", sem: "nao",
  dorme: "dormir", dormem: "dormir", dorm: "dormir",
  aplicativo: "app",
  km: "quilometro",
  surf: "surfe",
  gente: "pessoa", pessoa: "pessoa",
  usado: "usa", usada: "usa", usam: "usa", usar: "usa",
  escreveu: "compos", escreveram: "compos", compuseram: "compos", compositor: "compositor",
  autor: "criar", autora: "criar", fez: "fez", fizeram: "fez",
  pintou: "pintar", pintor: "pintar", pintado: "pintar", pintada: "pintar",
  idade: "@quanto ano",
};

/** Palavras de conteúdo de uma pergunta (ou da resposta), já normalizadas. */
export function contentTokens(t: string): string[] {
  let s = ` ${plain(t)} `;
  for (const [re, rep] of PHRASES) s = s.replace(re, rep);
  const out: string[] = [];
  for (const raw of s.split(" ")) {
    if (!raw || STOP.has(raw)) continue;
    const n = NUM[raw] ?? raw;
    const st = n.startsWith("@") ? n : stem(n);
    const syn = SYN[st] ?? SYN[n] ?? st;
    for (const piece of syn.split(" ")) if (piece && !out.includes(piece)) out.push(piece);
  }
  return out;
}

/** Distância de edição com troca de letras vizinhas ("maoir" → "maior" = 1). */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, d[i - 2]![j - 2]! + 1);
      d[i]![j] = v;
    }
  }
  return d[a.length]![b.length]!;
}

/** Duas palavras "são a mesma" para o jogo? */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.startsWith("@") || b.startsWith("@")) return false;
  if (/\d/.test(a) || /\d/.test(b)) return false;
  const min = Math.min(a.length, b.length);
  if (min >= 5 && editDistance(a, b) <= (min >= 9 ? 2 : 1)) return true;
  // Mesma raiz comprida: "inventou"/"inventado", "primeiro"/"primeira", "descobriu"/"descobridor".
  if (min >= 6) {
    let p = 0;
    while (p < min && a[p] === b[p]) p++;
    if (p >= Math.max(5, min - 3)) return true;
  }
  return false;
}

export type Verdict = { ok: true } | { ok: false; why: "answer" | "miss" };

export interface JudgeCard {
  question: string;
  answer: string;
  alts: readonly string[];
}

function judgeForm(guess: string[], form: string[], answerOnly: string[]): Verdict {
  // Palavras grudadas ou separadas ("homem aranha" × "homemaranha", "k pop" × "kpop").
  const pairs = guess.slice(0, -1).map((w, i) => ({ w: w + guess[i + 1], parts: [i, i + 1] }));
  const used = new Set<number>();
  for (let fi = 0; fi < form.length; fi++) {
    const f = form[fi]!;
    const i = guess.findIndex((g, k) => !used.has(k) && sameWord(f, g));
    // O contrário: a pergunta separa ("mona lisa") e o palpite junta ("monalisa").
    const joined = fi + 1 < form.length ? guess.findIndex((g, k) => !used.has(k) && sameWord(f + form[fi + 1], g)) : -1;
    if (i < 0 && joined >= 0) {
      used.add(joined);
      fi++;
      continue;
    }
    if (i >= 0) {
      used.add(i);
      continue;
    }
    const pair = pairs.find((p) => sameWord(f, p.w) && p.parts.every((k) => !used.has(k)));
    if (pair) {
      pair.parts.forEach((k) => used.add(k));
      continue;
    }
    if (SOFT.has(f)) continue;
    return { ok: false, why: "miss" };
  }
  const extras = guess.filter((_, k) => !used.has(k));
  // "Quando" no lugar de "onde", ou um "não" que a pergunta não tem: é outra pergunta.
  if (extras.some((w) => w.startsWith("@") || CHANGERS.some((c) => sameWord(stem(c), w)))) return { ok: false, why: "miss" };
  if (extras.some((w) => !SOFT.has(w) && answerOnly.some((a) => sameWord(a, w)))) return { ok: false, why: "answer" };
  return extras.filter((w) => !SOFT.has(w)).length <= (form.length >= 5 ? 3 : 2) ? { ok: true } : { ok: false, why: "miss" };
}

/** O palpite é a pergunta da carta? Diz também se a pessoa mandou a resposta em vez da pergunta. */
export function judgeGuess(card: JudgeCard, text: string): Verdict {
  const g = contentTokens(text);
  if (g.length === 0) return { ok: false, why: "miss" };
  const answerTokens = contentTokens(card.answer);
  let answerLeak = false;
  for (const q of [card.question, ...card.alts]) {
    if (guessKey(q) === guessKey(text)) return { ok: true };
    const form = contentTokens(q);
    if (form.length === 0) continue;
    const answerOnly = answerTokens.filter((a) => !form.some((f) => sameWord(a, f)));
    const v = judgeForm(g, form, answerOnly);
    if (v.ok) return v;
    if (v.why === "answer") answerLeak = true;
  }
  // Palpite feito quase só de palavras da resposta ("Elvis Presley"): a pessoa respondeu em vez de perguntar.
  if (!answerLeak) {
    const asked = [card.question, ...card.alts].flatMap(contentTokens);
    const onlyAnswer = answerTokens.filter((a) => !SOFT.has(a) && !asked.some((f) => sameWord(a, f)));
    const hits = g.filter((w) => onlyAnswer.some((a) => sameWord(a, w))).length;
    if (hits > 0 && hits >= Math.ceil(g.length * 0.6)) answerLeak = true;
  }
  return { ok: false, why: answerLeak ? "answer" : "miss" };
}
