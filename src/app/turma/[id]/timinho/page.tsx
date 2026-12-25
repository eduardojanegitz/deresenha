import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TIMINHO } from "@/content/timinho";
import { turmaIdSchema } from "@/turma/schema";
import { TiminhoTurma } from "./TiminhoTurma";

export const metadata: Metadata = { title: `${TIMINHO.name} da turma`, robots: { index: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const id = turmaIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  return <TiminhoTurma id={id.data} />;
}
