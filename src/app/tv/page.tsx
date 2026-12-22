import type { Metadata } from "next";
import { TvHome } from "./TvHome";

export const metadata: Metadata = { title: "Modo TV", description: "Ponha a sala do DeResenha na TV: QR Code, placar e pódio na tela grande." };

export default function TvPage() {
  return <TvHome />;
}
