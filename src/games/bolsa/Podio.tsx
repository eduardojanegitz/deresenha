"use client";

import { Piece } from "@/brand/Piece";
import type { BolsaResult } from "@/engine/bolsa";
import type { Accessory, PieceKind } from "@/engine/core";
import { Podium } from "@/ui/play";
import { plain } from "./util";

/** Pódio da Bolsa: serve para a noite e para a temporada da turma. */
export interface PodioRow {
  id: string;
  name: string;
  piece: PieceKind;
  accessory: Accessory | null;
  score: number;
}

/** As duas menções. Servem para o celular e para o telão. */
export function mentions(r: Pick<BolsaResult, "zebra" | "blunder">) {
  return [
    r.zebra && { id: "zebra", piece: "capsula" as const, mood: "wow" as const, conta: r.zebra.conta, title: `Maior zebra: ${r.zebra.name}`, text: `Acertou “${r.zebra.text}” quando só ${Math.max(1, Math.round(r.zebra.chance))}% acreditavam.` },
    r.blunder && { id: "tombo", piece: "tijolo" as const, mood: "broke" as const, conta: r.blunder.conta, title: `Errou com convicção: ${r.blunder.name}`, text: `Perdeu ${plain(r.blunder.lost)} em “${r.blunder.text}”` },
  ].filter((x) => x !== null);
}

export function Podio({ rows, said, pieceOf, me }: { rows: PodioRow[]; said: ReturnType<typeof mentions>; pieceOf: (conta: string) => PieceKind | undefined; me?: string }) {
  const pos = (score: number) => rows.filter((x) => x.score > score).length + 1;
  const rest = rows.filter((x) => pos(x.score) > 3);
  return (
    <div className="grid gap-5">
      {/* Quem ganhou já sobe de coroa. */}
      <Podium entries={rows.map((x) => (pos(x.score) === 1 ? { ...x, accessory: "coroa" as const } : x))} unit="resenhas" />
      {rest.length > 0 && (
        <ol className="grid gap-1.5">
          {rest.map((x) => (
            <li key={x.id} className="flex items-center gap-2.5">
              <span className="num w-5 text-center text-[var(--fg-2)]">{pos(x.score)}</span>
              <Piece kind={x.piece} accessory={x.accessory} size={30} />
              <b className="min-w-0 flex-1 truncate">{x.id === me ? `${x.name} (você)` : x.name}</b>
              <span className="num">{plain(x.score)}</span>
            </li>
          ))}
        </ol>
      )}
      {said.length > 0 && (
        <ul className="grid gap-3">
          {said.map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <Piece kind={pieceOf(m.conta) ?? m.piece} mood={m.mood} size={44} />
              <span className="min-w-0 leading-snug [overflow-wrap:anywhere]">
                <b className="block">{m.title}</b>
                <span className="text-[15px] text-[var(--fg-2)]">{m.text}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
