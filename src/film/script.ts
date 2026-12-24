import type { FilmMoment, FilmPerson } from "./moments";

/** Roteiro do Filme da noite: quais cenas entram, em que ordem e por quanto tempo. */
export type FilmScene =
  | { kind: "intro"; title: string; date: string; people: FilmPerson[] }
  | { kind: "numbers"; matches: number; people: number }
  | FilmMoment
  | { kind: "line"; at: number; game: string; text: string }
  | { kind: "podium"; rows: (FilmPerson & { score: number; position: number })[] }
  | { kind: "outro"; host: string };

export type FilmPick = Exclude<FilmScene, { kind: "intro" | "numbers" | "podium" | "outro" }>;

/** Máximo de momentos: com abertura, pódio e fim, o filme fica em cerca de 30 segundos. */
export const MAX_PICKS = 6;
export const SECONDS: Record<FilmScene["kind"], number> = { intro: 2.6, numbers: 2, drawing: 3.4, phone: 3.6, quote: 3.2, answer: 3.2, title: 3, mission: 3, line: 2.8, podium: 4, outro: 2 };

const ORDER: FilmPick["kind"][] = ["phone", "drawing", "quote", "answer", "mission", "title", "line"];

/** Escolha automática: reveza os tipos, para não sair um filme só de desenhos. Devolve os índices. */
export function autoPick(all: readonly FilmPick[], max = MAX_PICKS): Set<number> {
  const piles = ORDER.map((k) => all.map((m, i) => ({ m, i })).filter((x) => x.m.kind === k).map((x) => x.i));
  const out = new Set<number>();
  while (out.size < max && piles.some((p) => p.length > 0)) {
    for (const p of piles) {
      const i = p.shift();
      if (i !== undefined && out.size < max) out.add(i);
    }
  }
  return out;
}

export interface FilmTimeline {
  scenes: { scene: FilmScene; start: number; end: number }[];
  total: number;
}

export function buildTimeline(scenes: readonly FilmScene[]): FilmTimeline {
  let t = 0;
  const out = scenes.map((scene) => {
    const start = t;
    t += SECONDS[scene.kind];
    return { scene, start, end: t };
  });
  return { scenes: out, total: t };
}

/** Texto curto de cada momento, para a lista de escolha. */
export function pickLabel(m: FilmPick): { tag: string; text: string } {
  switch (m.kind) {
    case "drawing":
      return { tag: `Desenho de ${m.who.name}`, text: m.word };
    case "phone":
      return { tag: "Telefone sem fio", text: `“${m.from}” virou “${m.to}”` };
    case "quote":
      return { tag: `Frase de ${m.who.name}`, text: m.text };
    case "answer":
      return { tag: `${m.tag}: ${m.who.name}`, text: m.text };
    case "title":
      return { tag: `Mais votos: ${m.who.name}`, text: m.text };
    case "mission":
      return { tag: m.caughtBy ? `Missão de ${m.who.name}, descoberta` : `Missão de ${m.who.name}`, text: m.text };
    case "line":
      return { tag: m.game, text: m.text };
  }
}
