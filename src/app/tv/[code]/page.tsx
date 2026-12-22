import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { codeSchema } from "@/rooms/schema";
import { TvScreen } from "./TvScreen";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  return { title: `Telão da sala ${(await params).code.toUpperCase()}`, robots: { index: false } };
}

export default async function TvRoomPage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const parsed = codeSchema.safeParse((await params).code);
  if (!parsed.success) notFound();
  // ?virada=90: ensaia a virada do ano, como se faltassem 90 segundos.
  const demo = Number((await searchParams).virada);
  return <TvScreen code={parsed.data} rehearse={Number.isInteger(demo) && demo > 0 && demo <= 21600 ? demo : null} />;
}
