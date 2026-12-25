import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { turmaIdSchema } from "@/turma/schema";
import { TurmaScreen } from "./TurmaScreen";

export const metadata: Metadata = { title: "Bolsa da Turma", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = turmaIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  return <TurmaScreen id={id.data} />;
}
