import { Piece, type Mood } from "@/brand/Piece";
import type { Accessory, PieceKind } from "@/engine/core";

/**
 * No telão tudo é medido em `em`: a letra base acompanha o tamanho da tela (TvScreen), então
 * a mesma tela serve de um notebook a uma TV 4K.
 */
export function TvPiece({ kind, size, mood = "neutral", accessory, dim = false }: { kind: PieceKind; size: number; mood?: Mood; accessory?: Accessory | null; dim?: boolean }) {
  return (
    <span className={`block shrink-0 [&>svg]:size-full ${dim ? "opacity-40" : ""}`} style={{ width: `${size}em`, height: `${size}em` }}>
      <Piece kind={kind} mood={mood} accessory={accessory} alive />
    </span>
  );
}
