import type { Metadata } from "next";
import { TurmaHome } from "./TurmaHome";

export const metadata: Metadata = { title: "Bolsa da Turma" };

export default function TurmaPage() {
  return <TurmaHome />;
}
