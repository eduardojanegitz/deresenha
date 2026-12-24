import type { RoomGame } from "@/rooms/room";

/** Assuntos da lista de jogos da sala. Cada jogo entra em um só, para ninguém procurar em dois lugares. */
export type Category = "turma" | "palpite" | "blefe" | "criar" | "correria" | "bola";

export const CATEGORIES: { id: Category; label: string }[] = [
  { id: "turma", label: "Conhecer a turma" },
  { id: "palpite", label: "Palpite" },
  { id: "blefe", label: "Blefe" },
  { id: "criar", label: "Criar e desenhar" },
  { id: "correria", label: "Correria e ritmo" },
  { id: "bola", label: "Futebol" },
];

/** Jogo novo de sala: o TypeScript reclama aqui até ele ganhar um assunto. */
export const CATEGORY_OF: Record<RoomGame, Category> = {
  nota: "turma",
  "voce-prefere": "turma",
  provavel: "turma",
  "eu-nunca": "turma",
  "quem-disse": "turma",
  termometro: "turma",
  concordo: "turma",
  pensa: "turma",
  verdade: "turma",
  quiz: "palpite",
  limite: "palpite",
  respostas: "palpite",
  emoji: "palpite",
  sexo: "palpite",
  "quem-sou-eu": "palpite",
  infiltrado: "blefe",
  mentira: "blefe",
  dicionario: "blefe",
  fakefato: "blefe",
  truco: "blefe",
  complete: "criar",
  desenha: "criar",
  telefone: "criar",
  timinho: "criar",
  stop: "correria",
  bomba: "correria",
  tabu: "correria",
  digita: "correria",
  guitarra: "correria",
  dj: "correria",
  "bingo-bola": "bola",
  "grade-bola": "bola",
};

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** Busca sem ligar para acento ou maiúscula, no nome e na frase do jogo. */
export const matchesSearch = (query: string, ...texts: string[]) => {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const all = plain(texts.join(" "));
  return words.every((w) => all.includes(w));
};
