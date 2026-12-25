import type { AcessorioId, PoderId } from "@/content/timinho";
import { assertRule, type PieceKind } from "./core";

/**
 * O baralho do Timinho: figurinhas da turma, raridade e pontos.
 * Não conhece sala nem celular. Cada amigo é um id, e quem usa diz qual pessoa é qual amigo.
 *
 * A nota da turma só define a ORDEM: a raridade vem da posição no baralho. Assim, dar nota máxima
 * para todo mundo não deixa todo mundo forte.
 */
export interface Amigo {
  id: string;
  name: string;
  piece: PieceKind;
  /** Cor emprestada de outra peça, para duas pessoas com a mesma forma não se confundirem. */
  cor?: PieceKind;
}
export interface Epoca {
  id: string;
  label: string;
}
export interface Atributos {
  chute: number;
  marcacao: number;
  folego: number;
}
export interface Figurinha {
  id: string;
  amigo: string;
  epoca: string;
  apelido: string;
  /** Completa "Lá vem Fulano, que ...". */
  frase: string;
  poder: PoderId | null;
  acessorios: AcessorioId[];
  /** Média das notas da turma, de 0 a 10. */
  nota: number;
  /** Média dos três controles. Só a proporção entre eles importa. */
  controles: Atributos;
}
export interface Baralho {
  amigos: Amigo[];
  epocas: Epoca[];
  figurinhas: Figurinha[];
}

export type Raridade = "lenda" | "craque" | "titular" | "bagre";
export const RARIDADES: readonly Raridade[] = ["lenda", "craque", "titular", "bagre"];
export const PONTOS: Record<Raridade, number> = { lenda: 230, craque: 200, titular: 165, bagre: 130 };
const FATIA = { lenda: 0.08, craque: 0.2, titular: 0.42 };

export const ATRIBUTO_MIN = 10;
export const ATRIBUTO_MAX = 95;
/**
 * Somado a cada controle antes da proporção. Sem isto, controle no máximo de um lado e zero nos
 * outros cria especialistas que ganham tudo. Com isto, a parte
 * maior é no máximo umas duas vezes e meia a menor.
 */
export const CONTROLE_BASE = 7;
export const FIGURINHAS_MIN = 15;
export const FIGURINHAS_IDEAL = 24;
export const AMIGOS_MIN = 5;

/** Figurinha pronta para jogar. */
export interface Carta extends Figurinha {
  raridade: Raridade;
  atributos: Atributos;
  /** Apagada por quem aparece nela: ficam os números, some todo o texto. */
  vetada?: boolean;
}

/** Quantas de cada raridade. Sempre existe pelo menos uma Lenda. */
export function divisao(total: number): Record<Raridade, number> {
  const lenda = Math.min(total, Math.max(1, Math.round(total * FATIA.lenda)));
  const craque = Math.min(total - lenda, Math.round(total * FATIA.craque));
  const titular = Math.min(total - lenda - craque, Math.round(total * FATIA.titular));
  return { lenda, craque, titular, bagre: total - lenda - craque - titular };
}

/**
 * Reparte o total na proporção dos controles, com cada atributo entre o mínimo e o máximo.
 * Quem passa do limite fica nele, e a sobra é repartida entre os outros. A soma é sempre exata.
 */
export function repartir(total: number, controles: Atributos): Atributos {
  const pesos = [controles.chute, controles.marcacao, controles.folego].map((v) => CONTROLE_BASE + Math.min(10, Math.max(0, v)));
  const valor = [0, 0, 0];
  let livres = [0, 1, 2];
  let resta = total;
  while (livres.length > 0) {
    const soma = livres.reduce((t, i) => t + pesos[i]!, 0);
    for (const i of livres) valor[i] = (resta * pesos[i]!) / soma;
    const abaixo = livres.filter((i) => valor[i]! < ATRIBUTO_MIN);
    const acima = livres.filter((i) => valor[i]! > ATRIBUTO_MAX);
    if (abaixo.length === 0 && acima.length === 0) break;
    const falta = abaixo.reduce((t, i) => t + ATRIBUTO_MIN - valor[i]!, 0);
    const sobra = acima.reduce((t, i) => t + valor[i]! - ATRIBUTO_MAX, 0);
    // Resolve primeiro o lado que mais estourou: o outro pode se acertar com a sobra.
    const [presos, limite] = sobra >= falta ? [acima, ATRIBUTO_MAX] : [abaixo, ATRIBUTO_MIN];
    for (const i of presos) valor[i] = limite;
    resta -= presos.length * limite;
    livres = livres.filter((i) => !presos.includes(i));
  }
  const inteiro = valor.map(Math.floor);
  const ordem = [0, 1, 2].sort((a, b) => valor[b]! - inteiro[b]! - (valor[a]! - inteiro[a]!) || a - b);
  const faltam = total - inteiro.reduce((t, v) => t + v, 0);
  for (let k = 0; k < faltam; k++) inteiro[ordem[k]!]! += 1;
  return { chute: inteiro[0]!, marcacao: inteiro[1]!, folego: inteiro[2]! };
}

/** Raridade e atributos de todas. Refaz tudo do zero: é só chamar de novo quando o baralho muda. */
export function cartasDe(figurinhas: readonly Figurinha[]): Carta[] {
  // Empate na nota: o id decide, para o resultado não depender da ordem em que a lista chegou.
  const ordem = [...figurinhas].sort((a, b) => b.nota - a.nota || (a.id < b.id ? -1 : 1));
  const partes = divisao(ordem.length);
  const raridades = RARIDADES.flatMap((r) => Array<Raridade>(partes[r]).fill(r));
  return ordem.map((f, i) => ({ ...f, raridade: raridades[i]!, atributos: repartir(PONTOS[raridades[i]!], f.controles) }));
}

/** O que falta para dar para jogar. */
export function falta(figurinhas: readonly Pick<Figurinha, "amigo">[]) {
  const amigos = new Set(figurinhas.map((f) => f.amigo)).size;
  const r = {
    figurinhas: Math.max(0, FIGURINHAS_MIN - figurinhas.length),
    amigos: Math.max(0, AMIGOS_MIN - amigos),
    paraIdeal: Math.max(0, FIGURINHAS_IDEAL - figurinhas.length),
  };
  return { ...r, pronto: r.figurinhas === 0 && r.amigos === 0 };
}

/** Só quem aparece na figurinha pode apagar, e apaga de verdade. */
export function vetar(b: Baralho, id: string, amigo: string): Baralho {
  const alvo = b.figurinhas.find((f) => f.id === id);
  assertRule(alvo, "gone", "Essa figurinha não está mais no baralho.");
  assertRule(alvo.amigo === amigo, "veto", "Só quem aparece na figurinha pode apagar.");
  return { ...b, figurinhas: b.figurinhas.filter((f) => f.id !== id) };
}

/**
 * O mesmo veto numa campanha que já guardou as cartas: o texto some, os números ficam, e o
 * resultado de quem já jogou não muda. `amigo` continua só para o servidor não repetir a pessoa.
 */
export const apagarTexto = (cartas: readonly Carta[], id: string): Carta[] =>
  cartas.map((c) => (c.id === id ? { ...c, apelido: "", frase: "", acessorios: [], vetada: true } : c));

/* ---------- jogo em andamento, sem segunda cópia do texto ---------- */

/** Os números de uma figurinha como estavam no começo do jogo. O texto fica só no baralho. */
export interface Fixa extends Pick<Figurinha, "id" | "amigo" | "epoca" | "poder"> {
  raridade: Raridade;
  atributos: Atributos;
}
export const fixar = (b: Baralho): Fixa[] => cartasDe(b.figurinhas).map(({ id, amigo, epoca, poder, raridade, atributos }) => ({ id, amigo, epoca, poder, raridade, atributos }));

/** Junta de novo os números com o texto. Figurinha que saiu do baralho volta como vetada, sem texto. */
export function soltar(fixas: readonly Fixa[], b: Baralho): Carta[] {
  const vivas = new Map(b.figurinhas.map((f) => [f.id, f]));
  return fixas.map((x) => {
    const f = vivas.get(x.id);
    const base = { ...x, nota: 0, controles: x.atributos };
    return f ? { ...base, apelido: f.apelido, frase: f.frase, acessorios: f.acessorios } : { ...base, apelido: "", frase: "", acessorios: [], vetada: true };
  });
}
