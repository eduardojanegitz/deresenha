import { PICKABLE_ACCESSORIES, PIECE_KINDS, type Accessory, type PieceKind } from "@/engine/core";

/** Como a pessoa apareceu na última sala. Fica só neste aparelho, para não preencher tudo de novo. */
export interface Profile {
  nickname: string;
  piece: PieceKind;
  accessory: Accessory | null;
}
const KEY = "deresenha:eu";

export function parseProfile(raw: string | null): Profile | null {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<Profile> | null;
    if (!v || typeof v.nickname !== "string" || !v.nickname.trim()) return null;
    const piece = PIECE_KINDS.find((k) => k === v.piece);
    if (!piece) return null;
    return { nickname: v.nickname.trim().slice(0, 24), piece, accessory: PICKABLE_ACCESSORIES.find((a) => a === v.accessory) ?? null };
  } catch {
    return null;
  }
}

export function loadProfile(): Profile | null {
  try {
    return parseProfile(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
export function saveProfile(p: Profile) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {}
}
