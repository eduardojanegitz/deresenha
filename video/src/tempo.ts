import TEMPO from "./tempo.json";

export type CenaId = "abertura" | "proposta" | "problema" | "demonstracao" | "jornada" | "diferenciais" | "novidades" | "prenda" | "encerramento";
export const CENAS = TEMPO.cenas as { id: CenaId; inicio: number; duracao: number }[];
export const TOTAL = TEMPO.total;
export const cena = (id: CenaId) => CENAS.find((c) => c.id === id)!;
