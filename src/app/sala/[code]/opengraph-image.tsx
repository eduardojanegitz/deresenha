import { PREVIA_SIZE, previaDaSala, previaDoSite } from "@/brand/previa";
import { codeSchema } from "@/rooms/schema";

export const alt = "Convite para uma sala do DeResenha";
export const size = PREVIA_SIZE;
export const contentType = "image/png";

/** Não consulta a sala: a imagem sai igual para qualquer código, sem dizer se ele existe. */
export default async function Image({ params }: { params: Promise<{ code: string }> }) {
  const code = codeSchema.safeParse((await params).code);
  return code.success ? previaDaSala(code.data) : previaDoSite();
}
