import { assertRule, drawFresh, type Player, type Rng, zeroScores } from "./core";
import type { PromptItem } from "./provavel";

/**
 * Pensou igual: aparece um pedido ("Uma fruta vermelha") e cada um escreve uma resposta só, em segredo.
 * Ganha ponto quem pensou igual aos outros: cada resposta vale 1 ponto para cada outra pessoa que
 * escreveu a mesma coisa. Resposta sozinha não pontua.
 */
export interface PensaConfig {
  rounds: number;
}
export const DEFAULT_PENSA_CONFIG: PensaConfig = { rounds: 8 };
export const PENSA_MIN = 3;

export interface PensaState {
  game: "pensa";
  config: PensaConfig;
  players: Player[];
  round: number;
  phase: "write" | "reveal" | "end";
  item: PromptItem;
  answers: Record<string, string>;
  gained: Record<string, number>;
  scores: Record<string, number>;
  used: string[];
}

export type PensaAction = { type: "write"; playerId: string; text: string } | { type: "reveal" } | { type: "swap" } | { type: "next" };

const ARTICLES = /\b(o|a|os|as|um|uma|uns|umas)\b/g;

/** Chave para juntar respostas iguais: sem acento, artigo, maiúscula, espaço e "s" do plural. */
export function pensaKey(text: string): string {
  const base = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ");
  const noArticles = base.replace(ARTICLES, " ").replace(/\s+/g, "");
  const key = noArticles || base.replace(/\s+/g, "");
  return key.length > 3 && key.endsWith("s") ? key.slice(0, -1) : key;
}

/** Grupos de respostas iguais, do maior para o menor. */
export function pensaGroups(answers: Record<string, string>): { key: string; label: string; ids: string[] }[] {
  const map = new Map<string, { key: string; label: string; ids: string[] }>();
  Object.entries(answers).forEach(([id, text]) => {
    const key = pensaKey(text);
    const g = map.get(key);
    if (g) g.ids.push(id);
    else map.set(key, { key, label: text.trim(), ids: [id] });
  });
  return [...map.values()].sort((a, b) => b.ids.length - a.ids.length || a.label.localeCompare(b.label));
}

function begin(s: PensaState, pool: readonly PromptItem[], rng: Rng): PensaState {
  const d = drawFresh(rng, pool, s.used, s.item?.id);
  return { ...s, round: s.round + 1, phase: "write", item: d.item, used: d.used, answers: {}, gained: {} };
}

export function createPensa(config: PensaConfig, players: Player[], pool: readonly PromptItem[], rng: Rng): PensaState {
  assertRule(players.length >= PENSA_MIN, "players", `Precisa de pelo menos ${PENSA_MIN} pessoas.`);
  const s: PensaState = {
    game: "pensa",
    config,
    players,
    round: 0,
    phase: "write",
    item: undefined as unknown as PromptItem,
    answers: {},
    gained: {},
    scores: zeroScores(players.map((p) => p.id)),
    used: [],
  };
  return begin(s, pool, rng);
}

export function reducePensa(s: PensaState, a: PensaAction, pool: readonly PromptItem[], rng: Rng): PensaState {
  switch (a.type) {
    case "write": {
      assertRule(s.phase === "write", "phase", "As respostas já fecharam.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      const text = a.text.trim().slice(0, 40);
      assertRule(pensaKey(text).length > 0, "empty", "Escreva uma resposta.");
      return { ...s, answers: { ...s.answers, [a.playerId]: text } };
    }
    case "reveal": {
      assertRule(s.phase === "write", "phase", "Já revelou.");
      assertRule(Object.keys(s.answers).length >= 2, "empty", "Precisa de pelo menos duas respostas.");
      const gained: Record<string, number> = {};
      pensaGroups(s.answers).forEach((g) => g.ids.length > 1 && g.ids.forEach((id) => (gained[id] = g.ids.length - 1)));
      const scores = { ...s.scores };
      Object.entries(gained).forEach(([id, v]) => (scores[id] = (scores[id] ?? 0) + v));
      return { ...s, phase: "reveal", gained, scores };
    }
    case "swap": {
      assertRule(s.phase === "write" && Object.keys(s.answers).length === 0, "phase", "Só dá para trocar antes da primeira resposta.");
      const d = drawFresh(rng, pool, s.used, s.item.id);
      return { ...s, item: d.item, used: d.used };
    }
    case "next":
      assertRule(s.phase === "reveal", "phase", "Revele antes de seguir.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end" };
      return begin(s, pool, rng);
  }
}

export function viewPensaFor(s: PensaState, viewerId: string) {
  const open = s.phase !== "write";
  return {
    game: "pensa" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    item: s.item,
    written: Object.keys(s.answers),
    mine: s.answers[viewerId] ?? null,
    groups: open ? pensaGroups(s.answers) : [],
    gained: open ? s.gained : {},
    scores: s.scores,
  };
}
export type PensaView = ReturnType<typeof viewPensaFor>;
