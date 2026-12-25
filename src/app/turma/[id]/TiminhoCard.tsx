import Link from "next/link";
import { TIMINHO } from "@/content/timinho";
import { Craque } from "@/games/timinho/Craque";

/** Na página da turma: o caminho para o outro jogo dela. */
export function TiminhoCard({ id }: { id: string }) {
  return (
    <Link href={`/turma/${id}/timinho`} className="flex min-h-[84px] items-center gap-3.5 rounded-[24px] bg-[var(--color-menta)] px-4 py-3 text-[var(--color-tinta)] shadow-[0_5px_0_var(--color-menta-d)] active:translate-y-[3px]">
      <span className="w-[54px] shrink-0">
        <Craque kind="estrela" acessorios={["fone"]} mood="happy" alive />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <b className="font-display block text-[22px] leading-tight font-black">{TIMINHO.name}</b>
        <span className="text-[15px] font-semibold">Rodada do Dia, ranking e o álbum da turma</span>
      </span>
    </Link>
  );
}
