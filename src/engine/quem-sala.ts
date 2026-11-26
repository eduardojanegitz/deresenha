import type { QuemChallenge } from "@/content/types";
import { assertRule, drawFresh, shuffle, type Player, type Rng, zeroScores } from "./core";
import { sameWord } from "./infiltrado";

/**
 * Quem Sou Eu? no Modo Sala: cada um no seu celular vê o personagem de todo mundo, menos o
 * próprio. As perguntas e respostas são de voz (na roda ou na chamada de vídeo); o app cuida
 * da vez, do chute e da classificação. Não tem limite de tempo.
 *
 * Os personagens vêm dos amigos (cada um escreve, em segredo, o de outra pessoa sorteada)
 * ou do app (sorteados dos temas escolhidos). Quem comanda decide no lobby.
 */
export type QuemSalaSource = "amigos" | "app";
export interface QuemSalaConfig {
  source: QuemSalaSource;
}
export const DEFAULT_QUEM_SALA_CONFIG: QuemSalaConfig = { source: "amigos" };
export const QUEM_SALA_MIN = 2;
export const QUEM_NAME_MAX = 40;

export type QuemSalaPhase = "write" | "play" | "end";

export interface QuemIdentity {
  name: string;
  /** Quem escreveu (modo "amigos"); null quando o app sorteou. */
  by: string | null;
}

export type QuemEvent =
  | { type: "hit"; playerId: string; guess: string; place: number }
  | { type: "miss"; playerId: string; guess: string }
  | { type: "gave-up"; playerId: string }
  | { type: "pass"; playerId: string };

export interface QuemSalaState {
  game: "quem-sala";
  config: QuemSalaConfig;
  players: Player[];
  phase: QuemSalaPhase;
  /** Modo "amigos": para quem cada pessoa escreve (nunca para si mesma). */
  writerFor: Record<string, string>;
  identities: Record<string, QuemIdentity>;
  /** Ordem da roda e de quem é a vez agora. */
  order: string[];
  turnId: string | null;
  /** Quantas vezes cada um já teve a vez (as perguntas feitas). */
  turns: Record<string, number>;
  /** Na ordem em que acertaram. */
  solved: string[];
  gaveUp: string[];
  /** Chute que não bateu letra por letra: a turma decide se vale. */
  pendingGuess: { playerId: string; guess: string } | null;
  /** Último acontecimento, para a tela comemorar ou lamentar. Muda a cada ação. */
  event: (QuemEvent & { n: number }) | null;
  scores: Record<string, number>;
  used: string[];
}

export type QuemSalaAction =
  | { type: "write"; playerId: string; name: string }
  | { type: "fill-missing" }
  | { type: "pass"; playerId: string }
  | { type: "guess"; playerId: string; guess: string }
  | { type: "judge"; judgeId: string; ok: boolean }
  | { type: "give-up"; playerId: string }
  | { type: "skip-turn" }
  | { type: "finish" };

const isActive = (s: QuemSalaState, id: string) => !s.solved.includes(id) && !s.gaveUp.includes(id);
export const activeIds = (s: QuemSalaState) => s.order.filter((id) => isActive(s, id));

/** 1º lugar vale tanto quanto o número de pessoas; cada colocação depois vale um a menos. */
export const placePoints = (players: number, place: number) => Math.max(1, players - place + 1);

function drawIdentity(rng: Rng, pool: readonly QuemChallenge[], used: string[], taken: Set<string>): { identity: QuemIdentity; used: string[] } {
  // Evita dois personagens iguais na mesma partida.
  const fresh = pool.filter((c) => !taken.has(c.name.toLowerCase()));
  const d = drawFresh(rng, fresh.length > 0 ? fresh : pool, used);
  return { identity: { name: d.item.name, by: null }, used: d.used };
}

function fillFromApp(s: QuemSalaState, ids: string[], pool: readonly QuemChallenge[], rng: Rng): QuemSalaState {
  let used = s.used;
  const identities = { ...s.identities };
  const taken = new Set(Object.values(identities).map((i) => i.name.toLowerCase()));
  for (const id of ids) {
    const d = drawIdentity(rng, pool, used, taken);
    identities[id] = d.identity;
    taken.add(d.identity.name.toLowerCase());
    used = d.used;
  }
  return { ...s, identities, used };
}

function startPlay(s: QuemSalaState): QuemSalaState {
  return { ...s, phase: "play", turnId: s.order[0] ?? null };
}

function bump(s: QuemSalaState, e: QuemEvent): QuemSalaState["event"] {
  return { ...e, n: (s.event?.n ?? 0) + 1 };
}

/** Passa a vez para o próximo da roda que ainda está jogando. Se ninguém sobrou, acaba. */
function advance(s: QuemSalaState): QuemSalaState {
  const left = activeIds(s);
  if (left.length === 0) return { ...s, phase: "end", turnId: null, pendingGuess: null };
  const from = s.turnId ? s.order.indexOf(s.turnId) : -1;
  for (let k = 1; k <= s.order.length; k++) {
    const id = s.order[(from + k) % s.order.length] as string;
    if (isActive(s, id)) return { ...s, turnId: id, pendingGuess: null };
  }
  return { ...s, phase: "end", turnId: null, pendingGuess: null };
}

function countTurn(s: QuemSalaState, id: string): QuemSalaState {
  return { ...s, turns: { ...s.turns, [id]: (s.turns[id] ?? 0) + 1 } };
}

function hit(s: QuemSalaState, id: string, guess: string): QuemSalaState {
  const place = s.solved.length + 1;
  const pts = placePoints(s.players.length, place);
  const next = countTurn({ ...s, solved: [...s.solved, id], scores: { ...s.scores, [id]: (s.scores[id] ?? 0) + pts } }, id);
  return advance({ ...next, event: bump(s, { type: "hit", playerId: id, guess, place }) });
}

function miss(s: QuemSalaState, id: string, guess: string): QuemSalaState {
  return advance({ ...countTurn(s, id), event: bump(s, { type: "miss", playerId: id, guess }) });
}

export function createQuemSala(config: QuemSalaConfig, players: Player[], pool: readonly QuemChallenge[], rng: Rng): QuemSalaState {
  assertRule(players.length >= QUEM_SALA_MIN, "players", `Quem Sou Eu? precisa de pelo menos ${QUEM_SALA_MIN} pessoas.`);
  const ids = players.map((p) => p.id);
  const ring = shuffle(rng, ids);
  const writerFor: Record<string, string> = {};
  // Cada um escreve para o próximo de uma roda embaralhada: ninguém escreve para si mesmo.
  if (config.source === "amigos") ring.forEach((id, i) => (writerFor[id] = ring[(i + 1) % ring.length] as string));
  const s: QuemSalaState = {
    game: "quem-sala",
    config,
    players,
    phase: config.source === "amigos" ? "write" : "play",
    writerFor,
    identities: {},
    order: shuffle(rng, ids),
    turnId: null,
    turns: zeroScores(ids),
    solved: [],
    gaveUp: [],
    pendingGuess: null,
    event: null,
    scores: zeroScores(ids),
    used: [],
  };
  if (config.source === "amigos") return s;
  assertRule(pool.length > 0, "no-content", "Nenhum personagem disponível para os temas escolhidos.");
  return startPlay(fillFromApp(s, ids, pool, rng));
}

export function reduceQuemSala(s: QuemSalaState, a: QuemSalaAction, pool: readonly QuemChallenge[], rng: Rng): QuemSalaState {
  switch (a.type) {
    case "write": {
      assertRule(s.phase === "write", "phase", "A hora de escrever os personagens já passou.");
      const target = s.writerFor[a.playerId];
      assertRule(target, "forbidden", "Você não está nesta partida.");
      const name = a.name.trim().replace(/\s+/g, " ");
      assertRule(name.length >= 1, "empty", "Escreva um personagem.");
      assertRule(name.length <= QUEM_NAME_MAX, "long", `Use até ${QUEM_NAME_MAX} letras.`);
      const identities = { ...s.identities, [target]: { name, by: a.playerId } };
      const next = { ...s, identities };
      // Dá para corrigir até todo mundo terminar; quando o último escreve, o jogo começa.
      return s.players.every((p) => identities[p.id]) ? startPlay(next) : next;
    }
    case "fill-missing": {
      assertRule(s.phase === "write", "phase", "A hora de escrever os personagens já passou.");
      const missing = s.players.filter((p) => !s.identities[p.id]).map((p) => p.id);
      assertRule(pool.length > 0, "no-content", "Nenhum personagem disponível para sortear.");
      return startPlay(fillFromApp(s, missing, pool, rng));
    }
    case "pass":
      assertRule(s.phase === "play", "phase", "O jogo não está rolando.");
      assertRule(a.playerId === s.turnId, "turn", "Não é a sua vez.");
      assertRule(!s.pendingGuess, "pending", "Esperando a turma decidir o chute.");
      return advance({ ...countTurn(s, a.playerId), event: bump(s, { type: "pass", playerId: a.playerId }) });
    case "guess": {
      assertRule(s.phase === "play", "phase", "O jogo não está rolando.");
      assertRule(a.playerId === s.turnId, "turn", "Só dá para chutar na sua vez.");
      assertRule(!s.pendingGuess, "pending", "Esperando a turma decidir o chute.");
      const guess = a.guess.trim().replace(/\s+/g, " ");
      assertRule(guess.length >= 1 && guess.length <= 60, "empty", "Escreva seu chute.");
      const real = s.identities[a.playerId]?.name ?? "";
      if (sameWord(guess, real)) return hit(s, a.playerId, guess);
      // Não bateu exatamente: pode ser apelido, erro de digitação... a turma decide.
      return { ...s, pendingGuess: { playerId: a.playerId, guess } };
    }
    case "judge": {
      assertRule(s.phase === "play" && s.pendingGuess, "phase", "Não tem chute esperando decisão.");
      assertRule(a.judgeId !== s.pendingGuess.playerId, "forbidden", "Quem chutou não pode julgar o próprio chute.");
      const { playerId, guess } = s.pendingGuess;
      return a.ok ? hit({ ...s, pendingGuess: null }, playerId, guess) : miss({ ...s, pendingGuess: null }, playerId, guess);
    }
    case "give-up":
      assertRule(s.phase === "play", "phase", "O jogo não está rolando.");
      assertRule(a.playerId === s.turnId, "turn", "Só dá para desistir na sua vez.");
      return advance({ ...countTurn({ ...s, gaveUp: [...s.gaveUp, a.playerId], pendingGuess: null }, a.playerId), event: bump(s, { type: "gave-up", playerId: a.playerId }) });
    case "skip-turn":
      // Quem está na vez sumiu ou travou: passa sem contar pergunta.
      assertRule(s.phase === "play" && s.turnId, "phase", "O jogo não está rolando.");
      return advance({ ...s, pendingGuess: null });
    case "finish":
      assertRule(s.phase !== "end", "phase", "O jogo já acabou.");
      return { ...s, phase: "end", turnId: null, pendingGuess: null };
  }
}

/**
 * Projeção para cada celular: os personagens de todo mundo, menos o seu (até você acertar
 * ou desistir). Na fase de escrever, cada um só vê para quem escreve e o que escreveu.
 */
export function viewQuemSalaFor(s: QuemSalaState, viewerId: string) {
  const over = s.phase === "end";
  const iKnow = over || !isActive(s, viewerId);
  const identities: Record<string, QuemIdentity | null> = {};
  if (s.phase !== "write") for (const p of s.players) identities[p.id] = p.id === viewerId && !iKnow ? null : (s.identities[p.id] ?? null);
  const target = s.writerFor[viewerId];
  return {
    game: "quem-sala" as const,
    phase: s.phase,
    config: s.config,
    players: s.players,
    identities,
    /** Fase de escrever: para quem eu escrevo, o que já escrevi e quem já terminou. */
    myTarget: s.phase === "write" ? (target ?? null) : null,
    myWritten: s.phase === "write" && target ? (s.identities[target]?.name ?? null) : null,
    written: s.phase === "write" ? Object.values(s.identities).map((i) => i.by).filter((id): id is string => !!id) : [],
    order: s.order,
    turnId: s.turnId,
    turns: s.turns,
    solved: s.solved,
    gaveUp: s.gaveUp,
    pendingGuess: s.pendingGuess,
    event: s.event,
    scores: s.scores,
  };
}
export type QuemSalaView = ReturnType<typeof viewQuemSalaFor>;
