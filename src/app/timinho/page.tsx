import { redirect } from "next/navigation";
import { TIMINHO } from "@/content/timinho";

/** Endereço curto do jogo. */
export default function TiminhoPage() {
  redirect(`/jogos/${TIMINHO.slug}/jogar`);
}
