import { assertRule, type Player } from "./core";

/**
 * Conferência das revelações: a turma aplaude o que mais gostou, cada um avisa que já viu, e a partida
 * segue sozinha quando todos avisam ou quando o tempo acaba. Quem quiser contar a história por trás
 * da resposta segura o relógio. Aplauso não vale ponto: vira a lista das melhores no fim.
 * Serve a qualquer jogo com uma fase de revelação por rodada (ver `withCheck` em src/rooms/extra.ts).
 */
export interface CheckItem {
  id: string;
  /** Quem escreveu. Mais de uma pessoa quando a resposta é igual. */
  by: string[];
  text: string;
}
export interface Check {
  until: number | null;
  /** Tempo cheio desta rodada, para a barra. */
  total: number;
  /** Quem segurou o relógio para contar a história. */
  held: string | null;
  ready: string[];
  /** resposta -> quem aplaudiu. */
  claps: Record<string, string[]>;
}
export interface Applause {
  by: string[];
  text: string;
  prompt: string;
  round: number;
  claps: number;
}
/** O que a conferência acrescenta ao estado do jogo. Partidas começadas antes disto não têm nada. */
export interface Checked {
  check?: Check | null;
  top?: Applause[];
}

/** Quantas respostas aplaudidas ficam guardadas para o fim. */
export const CHECK_TOP = 5;
/** Ao soltar o relógio, sobra isto para quem ainda não viu tudo. */
export const CHECK_RELEASE_MS = 10_000;

/** Pouca resposta, pouca espera. */
export const checkMs = (items: number, t: { base: number; each: number; max: number }) => Math.min(t.max, t.base + items * t.each) * 1000;

export const openCheck = (total: number, now: number): Check => ({ until: now + total, total, held: null, ready: [], claps: {} });

export type CheckAction =
  | { type: "check-clap"; id: string; on: boolean }
  | { type: "check-ok" }
  | { type: "check-hold"; on: boolean };

export function reduceCheck(c: Check, a: CheckAction, playerId: string, players: readonly Player[], items: readonly CheckItem[], now: number): Check {
  assertRule(players.some((p) => p.id === playerId), "forbidden", "Você não está nesta partida.");
  switch (a.type) {
    case "check-clap": {
      const item = items.find((x) => x.id === a.id);
      assertRule(item, "target", "Resposta desconhecida.");
      assertRule(!item.by.includes(playerId), "self", "Essa resposta é sua.");
      const others = (c.claps[a.id] ?? []).filter((x) => x !== playerId);
      return { ...c, claps: { ...c.claps, [a.id]: a.on ? [...others, playerId] : others } };
    }
    case "check-ok": {
      const ready = c.ready.includes(playerId) ? c.ready : [...c.ready, playerId];
      // Quem segurou terminou a história: o relógio volta.
      return c.held === playerId ? { ...release(c, now), ready } : { ...c, ready };
    }
    case "check-hold":
      // Quem segura ainda não acabou, então deixa de contar como pronto.
      if (a.on) return c.held ? c : { ...c, held: playerId, until: null, ready: c.ready.filter((x) => x !== playerId) };
      return c.held ? release(c, now) : c;
  }
}
const release = (c: Check, now: number): Check => ({ ...c, held: null, until: now + CHECK_RELEASE_MS });

/** Fecha a rodada: as aplaudidas entram na lista das melhores da partida. */
export function closeCheck(top: readonly Applause[], c: Check, items: readonly CheckItem[], prompt: string, round: number): Applause[] {
  const fresh = items.flatMap(({ id, by, text }) => {
    const claps = c.claps[id]?.length ?? 0;
    return claps ? [{ by, text, prompt, round, claps }] : [];
  });
  return [...top, ...fresh].sort((a, b) => b.claps - a.claps).slice(0, CHECK_TOP);
}
