import { z } from "zod";
import { assertRule } from "./core";

/**
 * Traços de desenho compartilhados pelo Desenha Aí e pelo Telefone sem fio desenhado.
 * Coordenadas inteiras de 0 a 1000 (largura) e 0 a 750 (altura): o quadro é 4:3.
 * `g` agrupa os pedaços de um mesmo traço (o desenho ao vivo manda o traço em pedaços)
 * para o "desfazer" apagar o traço inteiro.
 */
export interface Stroke {
  id: string;
  g: string;
  /** Índice na paleta e na lista de espessuras. */
  c: number;
  w: number;
  /** x0, y0, x1, y1, ... */
  p: number[];
}

export const DRAW_W = 1000;
export const DRAW_H = 750;
export const PALETTE = ["#14241e", "#ffffff", "#ff6f91", "#ffc23d", "#6ec1ff", "#43c59e", "#b7a4ff", "#ff8a3d", "#8a5a3b"];
export const WIDTHS = [6, 14, 30];
/** Limites para o estado da sala não crescer sem fim. */
export const MAX_POINTS_PER_STROKE = 800;
export const MAX_POINTS_PER_DRAWING = 16000;

export const strokeSchema = z.object({
  id: z.string().min(1).max(24),
  g: z.string().min(1).max(24),
  c: z.number().int().min(0).max(PALETTE.length - 1),
  w: z.number().int().min(0).max(WIDTHS.length - 1),
  p: z
    .array(z.number().int().min(-20).max(1020))
    .min(2)
    .max(MAX_POINTS_PER_STROKE)
    .refine((p) => p.length % 2 === 0, "Traço inválido."),
});
export const strokesSchema = z.array(strokeSchema).max(60);

export const pointCount = (strokes: readonly Stroke[]) => strokes.reduce((n, s) => n + s.p.length, 0);

/** Junta traços novos sem repetir ids e sem passar do limite do desenho. */
export function appendStrokes(current: readonly Stroke[], incoming: readonly Stroke[]): Stroke[] {
  const ids = new Set(current.map((s) => s.id));
  const fresh = incoming.filter((s) => !ids.has(s.id));
  assertRule(pointCount(current) + pointCount(fresh) <= MAX_POINTS_PER_DRAWING, "full", "O desenho ficou grande demais. Apague alguma coisa.");
  return [...current, ...fresh];
}

/** Desfaz o último traço inteiro (todos os pedaços do mesmo grupo). */
export function undoStroke(current: readonly Stroke[]): Stroke[] {
  const last = current[current.length - 1];
  return last ? current.filter((s) => s.g !== last.g) : [...current];
}
