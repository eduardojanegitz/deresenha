import type { Metadata } from "next";
import { Convite } from "./Convite";

/** A prévia do link não diz o nome da turma: ela aparece até para quem só viu o link passar. */
export const metadata: Metadata = {
  title: "Convite para uma turma",
  robots: { index: false },
  openGraph: { siteName: "DeResenha", locale: "pt_BR", type: "website", title: "Te chamaram para uma turma no DeResenha", description: "Aposte resenhas, um dinheiro de mentira, no que a turma vai aprontar. Sem cadastro." },
};

export default async function Page({ params }: { params: Promise<{ codigo: string }> }) {
  return <Convite codigo={(await params).codigo} />;
}
