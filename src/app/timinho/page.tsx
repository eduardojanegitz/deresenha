import type { Metadata } from "next";
import { TIMINHO } from "@/content/timinho";
import { Mesa } from "@/games/timinho/Mesa";

/** Mesa de teste enquanto o jogo não está pronto: sem link em lugar nenhum e fora dos buscadores. */
export const metadata: Metadata = { title: TIMINHO.name, description: TIMINHO.tagline, robots: { index: false, follow: false } };

export default function TiminhoPage() {
  return <Mesa />;
}
