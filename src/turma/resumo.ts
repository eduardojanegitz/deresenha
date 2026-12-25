import { plain } from "@/games/bolsa/util";
import type { TurmaView } from "@/engine/turma";
import { monthName } from "./prazos";

const WEEK = 7 * 24 * 60 * 60_000;
const MAX = 3;
const ANSWER = { vai: "aconteceu", nao: "não aconteceu" } as const;

/**
 * O que vai para o grupo do WhatsApp. O alvo de cada palpite também lê, então não tem cotação
 * nem quanto dinheiro está em jogo: só o que todo mundo já vê na página da turma.
 */
export function resumoText(view: TurmaView, now: number, url: string): string {
  const { palpites, ranking } = view.bolsa;
  const rows = ranking.filter((r) => view.people.some((p) => p.id === r.conta));
  const flat = rows.every((r) => r.balance === rows[0]?.balance);
  const top = rows.filter((r) => rows.filter((x) => x.balance > r.balance).length < MAX).slice(0, 5);
  const done = palpites
    .filter((p) => p.phase === "resolvido" && p.result && now - (p.closedAt ?? 0) < WEEK)
    .sort((a, b) => b.closedAt! - a.closedAt!)
    .slice(0, MAX);
  const open = palpites.filter((p) => p.phase === "aberto").sort((a, b) => a.closesAt - b.closesAt);
  const waiting = palpites.filter((p) => p.phase === "apuracao" || p.phase === "aviso" || p.phase === "votacao").length;
  const more = open.length - MAX;

  const blocks = [
    [`*${view.name}*, temporada de ${monthName(view.season.key)}`],
    flat ? [] : ["*Placar*", ...top.map((r) => `${rows.filter((x) => x.balance > r.balance).length + 1}º ${r.name}, ${plain(r.balance)} resenhas`)],
    done.length === 0 ? [] : ["*Já saiu*", ...done.map((p) => `${p.text} ${ANSWER[p.result!].replace(/^./, (c) => c.toUpperCase())}.`)],
    open.length === 0 ? [] : ["*Dá para apostar*", ...open.slice(0, MAX).map((p) => p.text), ...(more > 0 ? [`e mais ${more}`] : [])],
    waiting === 0 ? [] : [waiting === 1 ? "1 palpite espera a turma dizer o que aconteceu." : `${waiting} palpites esperam a turma dizer o que aconteceu.`],
    [url],
  ];
  return blocks.filter((b) => b.length > 0).map((b) => b.join("\n")).join("\n\n");
}

export const whatsappUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
