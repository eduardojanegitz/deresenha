import { PREVIA_SIZE, previaDoSite } from "@/brand/previa";

export const alt = "DeResenha: jogos pra turma reunida";
export const size = PREVIA_SIZE;
export const contentType = "image/png";

export default function Image() {
  return previaDoSite();
}
