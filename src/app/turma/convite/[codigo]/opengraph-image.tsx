import { PREVIA_SIZE, previaDaTurma } from "@/brand/previa";

export const alt = "Convite para uma turma do DeResenha";
export const size = PREVIA_SIZE;
export const contentType = "image/png";

/** Igual para qualquer convite: não consulta a turma nem diz se o código existe. */
export default function Image() {
  return previaDaTurma();
}
