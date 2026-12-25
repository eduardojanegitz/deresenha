import type { PieceKind } from "@/engine/core";

/**
 * Timinho: nome, poderes e adversários. O nome ainda pode mudar: qualquer tela, link ou aviso
 * lê daqui. As regras ficam em `src/engine/timinho*.ts`.
 */
export const TIMINHO = {
  name: "Timinho",
  slug: "timinho",
  tagline: "Seus amigos em campo. Infelizmente.",
} as const;

export type PoderId = "some" | "atrasado" | "area" | "final" | "caixa" | "juiz" | "fominha" | "nunca";

/** Os números de cada efeito ficam em `AJUSTE` (src/engine/timinho-partida.ts). */
export const PODERES: Record<PoderId, { name: string; text: string }> = {
  some: { name: "Some no segundo tempo", text: "Depois do intervalo, rende bem menos." },
  atrasado: { name: "Chega atrasado", text: "Só entra em campo aos 15 minutos." },
  area: { name: "Cai na área", text: "Pode cavar um pênalti. Ou ser expulso pela atuação." },
  final: { name: "Aparece na final", text: "Ganha 15 em tudo no sétimo jogo." },
  caixa: { name: "Leva a caixa de som", text: "O resto do time ganha 4 em tudo." },
  juiz: { name: "Discute com o juiz", text: "O time pode ganhar moral. Ou perder um jogador." },
  fominha: { name: "Fominha", text: "Ganha 15 de chute. Cada colega perde 5 de chute." },
  nunca: { name: "Nunca faltou", text: "Nada tira essa pessoa de campo." },
};
export const PODER_IDS = Object.keys(PODERES) as PoderId[];

export type AcessorioId = "escuros" | "gravata" | "avental" | "olheira" | "fone";
export const ACESSORIO_NOME: Record<AcessorioId, string> = { escuros: "Óculos escuros", gravata: "Gravata", avental: "Avental", olheira: "Olheira", fone: "Fone" };
export const ACESSORIO_IDS = Object.keys(ACESSORIO_NOME) as AcessorioId[];
export const MAX_ACESSORIOS = 2;

export const APELIDO_MAX = 28;
export const FRASE_MAX = 90;

export interface Adversario {
  id: string;
  name: string;
  forca: number;
  uniforme: { cor: string; detalhe: string; estampa: "liso" | "listras" | "faixa" | "xadrez" };
  capitao: { piece: PieceKind; name: string };
  /** O que o capitão fala antes do jogo. */
  provocacao: string;
}

/** Na ordem em que aparecem: três de grupo, oitavas, quartas, semifinal e final. */
export const ADVERSARIOS: readonly Adversario[] = [
  { id: "posto", name: "Catadão do Posto", forca: 44, uniforme: { cor: "#ff8a3d", detalhe: "#ffffff", estampa: "liso" }, capitao: { piece: "bolota", name: "Seu Calibragem" }, provocacao: "A gente se conheceu há dez minutos. Vai ser suficiente." },
  { id: "primos", name: "Primos do Interior", forca: 50, uniforme: { cor: "#43c59e", detalhe: "#ffc23d", estampa: "xadrez" }, capitao: { piece: "capsula", name: "Primo Tião" }, provocacao: "Viemos em nove num carro só. Cansados vocês vão ficar." },
  { id: "firma", name: "Firma FC", forca: 56, uniforme: { cor: "#6ec1ff", detalhe: "#1d2b33", estampa: "listras" }, capitao: { piece: "tijolo", name: "Gerson do RH" }, provocacao: "Conforme alinhado em reunião, vocês vão perder." },
  { id: "condominio-b", name: "Condomínio B", forca: 61, uniforme: { cor: "#a78bfa", detalhe: "#ffffff", estampa: "faixa" }, capitao: { piece: "pino", name: "Subsíndico Valter" }, provocacao: "Barulho de gol só até as dez. Então vamos fazer cedo." },
  { id: "cunhados", name: "Os Cunhados", forca: 66, uniforme: { cor: "#ff6f91", detalhe: "#ffc23d", estampa: "listras" }, capitao: { piece: "meialua", name: "Cunhado Marcão" }, provocacao: "Eu quase fui profissional. Senta que eu vou contar." },
  { id: "veteranos", name: "Veteranos do Society", forca: 70, uniforme: { cor: "#1d2b33", detalhe: "#ffffff", estampa: "faixa" }, capitao: { piece: "tijolo", name: "Professor Ademir" }, provocacao: "A gente não corre. A bola é que corre atrás da gente." },
  { id: "condominio-a", name: "Turma do Condomínio A", forca: 75, uniforme: { cor: "#ffc23d", detalhe: "#1d2b33", estampa: "xadrez" }, capitao: { piece: "estrela", name: "Síndica Marlene" }, provocacao: "A quadra é nossa, a bola é nossa e a ata já diz que ganhamos." },
];

/** O "que" e o ponto já vêm do jogo: tira os de quem escreveu a frase inteira. */
export const limpaFrase = (frase: string) => frase.trim().replace(/^(?:…|\.{3})?\s*que\s+/i, "").replace(/\.+$/, "");
