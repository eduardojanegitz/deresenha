import { PREVIA_SIZE, previaDoJogo, previaDoSite } from "@/brand/previa";
import { GAMES, getGame } from "@/games/registry";

export const alt = "Um jogo do DeResenha";
export const size = PREVIA_SIZE;
export const contentType = "image/png";

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const g = getGame((await params).id);
  return g ? previaDoJogo(g) : previaDoSite();
}
