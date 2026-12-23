import type { GameId } from "@/content/types";
import { CATEGORIES, CATEGORY_OF, matchesSearch, type Category } from "@/games/categories";
import { GAMES, type GameDefinition } from "@/games/registry";
import type { RoomGame } from "@/rooms/room";

/** Filtros da página Jogos, sem tela, para testar e para guardar no endereço. */
export interface Filters {
  query: string;
  /** 0 = tanto faz; 4 = quatro ou mais. */
  people: number;
  onePhone: boolean;
  category: Category | null;
}
export const ALL: Filters = { query: "", people: 0, onePhone: false, category: null };

/** Jogos que não existem no Modo Sala também precisam de assunto aqui. */
const ONLY_SHARED: Partial<Record<GameId, Category>> = { mimica: "correria", ranking: "palpite" };
export const categoryOf = (id: GameId): Category | undefined => ONLY_SHARED[id] ?? CATEGORY_OF[id as RoomGame];

export function filterGames(f: Filters): GameDefinition[] {
  return GAMES.filter(
    (g) =>
      g.status === "ready" &&
      // "Só eu" pede jogo feito para uma pessoa; com turma, basta caber.
      (f.people === 0 || g.players.min <= f.people) &&
      (!f.onePhone || g.available.includes("shared")) &&
      // Quem busca pelo nome quer achar o jogo em qualquer assunto.
      (f.query.trim() !== "" || !f.category || categoryOf(g.id) === f.category) &&
      matchesSearch(f.query, g.name, g.tagline),
  );
}

export function readFilters(search: string): Filters {
  const p = new URLSearchParams(search);
  const people = Number(p.get("gente"));
  return {
    query: p.get("busca") ?? "",
    people: [1, 2, 3, 4].includes(people) ? people : 0,
    onePhone: p.get("num") === "celular",
    category: CATEGORIES.find((c) => c.id === p.get("assunto"))?.id ?? null,
  };
}

export function writeFilters(f: Filters): string {
  const p = new URLSearchParams();
  if (f.query) p.set("busca", f.query);
  if (f.people) p.set("gente", String(f.people));
  if (f.onePhone) p.set("num", "celular");
  if (f.category) p.set("assunto", f.category);
  const s = p.toString();
  return s ? `?${s}` : "";
}
