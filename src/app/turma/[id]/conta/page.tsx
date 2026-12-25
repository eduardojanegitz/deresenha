import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { turmaIdSchema } from "@/turma/schema";
import { Conta } from "./Conta";

export const metadata: Metadata = { title: "Ajustes da turma", robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = turmaIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  return <Conta id={id.data} />;
}
