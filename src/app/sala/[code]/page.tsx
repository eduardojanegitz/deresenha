import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { codeSchema } from "@/rooms/schema";
import { RoomScreen } from "./RoomScreen";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const code = (await params).code.toUpperCase();
  return {
    title: `Sala ${code}`,
    robots: { index: false },
    openGraph: { siteName: "DeResenha", locale: "pt_BR", type: "website", title: `Entra na sala ${code} do DeResenha`, description: "Toque no link, escolha seu boneco e jogue com a turma. Sem cadastro." },
  };
}

export default async function RoomPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const parsed = codeSchema.safeParse((await params).code);
  if (!parsed.success) notFound();
  // ?janela=1: a sala aberta dentro da janelinha flutuante.
  return <RoomScreen code={parsed.data} embed={(await searchParams).janela === "1"} />;
}
