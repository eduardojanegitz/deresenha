import { MISSIONS } from "@/content/missoes";
import { assertRule, drawFresh, shuffle, type Rng } from "./core";

/**
 * Missões secretas: um jogo por baixo dos outros. Cada pessoa tem uma missão para cumprir com
 * a turma, a noite toda, no lobby e no meio de qualquer partida.
 *  - Cumpriu: avisa, todo mundo fica sabendo qual era e vem outra. A maioria pode dizer que não valeu.
 *  - Desconfiou de alguém: abre a acusação e escolhe, entre quatro missões, qual é a da pessoa.
 * As quatro opções só aparecem para quem já se comprometeu a acusar; senão, daria para espiar de graça.
 */
export const MISSION_MIN = 3;
export const MISSION_SWAPS = 2;
export const MISSION_POINTS = { done: 3, caught: 2, wrong: -1 } as const;
/** Tempo para a turma dizer que uma missão não valeu. */
export const CONTEST_MS = 3 * 60_000;
const FEED_MAX = 40;

interface Hand {
  /** Número único da missão entregue: um toque atrasado nunca vale para a missão seguinte. */
  n: number;
  id: string;
  text: string;
  /** A certa e três falsas, já embaralhadas. */
  options: string[];
  /** Quem abriu acusação e ainda não escolheu. */
  opened: string[];
  /** Quem acusou e errou: não tenta de novo nesta missão. */
  missed: string[];
}

export interface MissionEvent {
  n: number;
  at: number;
  kind: "done" | "caught" | "wrong";
  by: string;
  target?: string;
  /** A missão, quando ela deixou de ser segredo. */
  text?: string;
  contests?: string[];
  void?: boolean;
}

export interface MissionsState {
  hands: Record<string, Hand>;
  scores: Record<string, number>;
  swaps: Record<string, number>;
  feed: MissionEvent[];
  used: string[];
  seq: number;
}

/** O que fica na tela depois de encerrar. */
export interface MissionsResult {
  at: number;
  scores: Record<string, number>;
  leftovers: Record<string, string>;
}

export type MissionAction =
  | { type: "start" }
  | { type: "stop" }
  | { type: "claim"; n: number }
  | { type: "swap"; n: number }
  | { type: "open"; targetId: string; n: number }
  | { type: "accuse"; targetId: string; n: number; choice: number }
  | { type: "contest"; n: number };

function deal(s: MissionsState, playerId: string, rng: Rng): MissionsState {
  const busy = new Set(Object.values(s.hands).map((h) => h.id));
  const d = drawFresh(rng, MISSIONS.filter((m) => !busy.has(m.id)), s.used);
  const decoys = shuffle(rng, MISSIONS.filter((m) => m.id !== d.item.id)).slice(0, 3);
  const seq = s.seq + 1;
  const hand: Hand = { n: seq, id: d.item.id, text: d.item.text, options: shuffle(rng, [d.item, ...decoys]).map((m) => m.text), opened: [], missed: [] };
  return { ...s, seq, used: d.used, hands: { ...s.hands, [playerId]: hand } };
}

/** Acerta as mãos com quem está na sala: dá missão a quem chegou e tira a de quem foi removido. */
export function syncMissions(s: MissionsState, active: readonly string[], everyone: readonly string[], rng: Rng): MissionsState {
  let next = s;
  if (Object.keys(s.hands).some((id) => !everyone.includes(id))) next = { ...next, hands: Object.fromEntries(Object.entries(s.hands).filter(([id]) => everyone.includes(id))) };
  for (const id of active) if (!next.hands[id]) next = deal(next, id, rng);
  return next;
}

export function createMissions(active: readonly string[], rng: Rng): MissionsState {
  assertRule(active.length >= MISSION_MIN, "players", `As missões precisam de pelo menos ${MISSION_MIN} pessoas na sala.`);
  return syncMissions({ hands: {}, scores: {}, swaps: {}, feed: [], used: [], seq: 0 }, active, active, rng);
}

/** Quantos precisam dizer que não valeu: mais da metade dos outros. */
export const contestsNeeded = (active: readonly string[], by: string) => Math.floor(active.filter((id) => id !== by).length / 2) + 1;

const add = (scores: Record<string, number>, id: string, v: number) => ({ ...scores, [id]: (scores[id] ?? 0) + v });

export function reduceMissions(s: MissionsState, actorId: string, a: Exclude<MissionAction, { type: "start" | "stop" }>, active: readonly string[], now: number, rng: Rng): MissionsState {
  const log = (st: MissionsState, e: Omit<MissionEvent, "n" | "at">): MissionsState => ({ ...st, seq: st.seq + 1, feed: [...st.feed, { ...e, n: st.seq + 1, at: now }].slice(-FEED_MAX) });
  const mine = () => {
    const h = s.hands[actorId];
    assertRule(h && h.n === (a as { n: number }).n, "old", "Essa missão já mudou.");
    return h;
  };
  const theirs = (targetId: string, n: number) => {
    assertRule(targetId !== actorId, "self", "Você não pode acusar a si mesmo.");
    assertRule(active.includes(targetId), "target", "Essa pessoa não está na sala.");
    const h = s.hands[targetId];
    assertRule(h && h.n === n, "old", "A missão dessa pessoa acabou de mudar.");
    assertRule(!h.missed.includes(actorId), "missed", "Você já errou essa. Espere a próxima missão da pessoa.");
    return h;
  };
  switch (a.type) {
    case "claim": {
      const h = mine();
      const next = log({ ...s, scores: add(s.scores, actorId, MISSION_POINTS.done) }, { kind: "done", by: actorId, text: h.text, contests: [] });
      return deal(next, actorId, rng);
    }
    case "swap": {
      mine();
      const used = s.swaps[actorId] ?? 0;
      assertRule(used < MISSION_SWAPS, "swaps", "Você já usou suas trocas.");
      return deal({ ...s, swaps: { ...s.swaps, [actorId]: used + 1 } }, actorId, rng);
    }
    case "open": {
      const h = theirs(a.targetId, a.n);
      if (h.opened.includes(actorId)) return s;
      return { ...s, hands: { ...s.hands, [a.targetId]: { ...h, opened: [...h.opened, actorId] } } };
    }
    case "accuse": {
      const h = theirs(a.targetId, a.n);
      assertRule(h.opened.includes(actorId), "closed", "Abra a acusação primeiro.");
      const picked = h.options[a.choice];
      assertRule(picked, "choice", "Escolha uma das missões.");
      if (picked === h.text) {
        const next = log({ ...s, scores: add(s.scores, actorId, MISSION_POINTS.caught) }, { kind: "caught", by: actorId, target: a.targetId, text: h.text });
        return deal(next, a.targetId, rng);
      }
      const hands = { ...s.hands, [a.targetId]: { ...h, opened: h.opened.filter((id) => id !== actorId), missed: [...h.missed, actorId] } };
      return log({ ...s, hands, scores: add(s.scores, actorId, MISSION_POINTS.wrong) }, { kind: "wrong", by: actorId, target: a.targetId });
    }
    case "contest": {
      const e = s.feed.find((x) => x.n === a.n);
      assertRule(e && e.kind === "done" && !e.void, "event", "Essa missão não dá mais para contestar.");
      assertRule(e.by !== actorId, "self", "Essa missão é sua.");
      assertRule(now - e.at < CONTEST_MS, "late", "Passou o tempo de contestar.");
      if (e.contests?.includes(actorId)) return s;
      const contests = [...(e.contests ?? []), actorId];
      const out = contests.filter((id) => active.includes(id)).length >= contestsNeeded(active, e.by);
      return {
        ...s,
        scores: out ? add(s.scores, e.by, -MISSION_POINTS.done) : s.scores,
        feed: s.feed.map((x) => (x.n === e.n ? { ...x, contests, ...(out ? { void: true } : {}) } : x)),
      };
    }
  }
}

export const finishMissions = (s: MissionsState, now: number): MissionsResult => ({ at: now, scores: s.scores, leftovers: Object.fromEntries(Object.entries(s.hands).map(([id, h]) => [id, h.text])) });

export interface MissionsView {
  mine: { n: number; text: string } | null;
  swapsLeft: number;
  scores: Record<string, number>;
  feed: MissionEvent[];
  /** Quem dá para acusar. `options` só vem depois de abrir a acusação. */
  targets: { id: string; n: number; missed: boolean; options: string[] | null }[];
}

/** Nunca leva a missão de outra pessoa, nem conta para alguém que está sendo acusado. */
export function viewMissions(s: MissionsState, viewerId: string): MissionsView {
  const h = s.hands[viewerId];
  return {
    mine: h ? { n: h.n, text: h.text } : null,
    swapsLeft: Math.max(0, MISSION_SWAPS - (s.swaps[viewerId] ?? 0)),
    scores: s.scores,
    feed: s.feed.slice(-15),
    targets: h
      ? Object.entries(s.hands)
          .filter(([id]) => id !== viewerId)
          .map(([id, t]) => ({ id, n: t.n, missed: t.missed.includes(viewerId), options: t.opened.includes(viewerId) ? t.options : null }))
      : [],
  };
}

/** Frase do acontecimento, para o aviso no celular e no telão. `name` resolve o apelido. */
export function missionHeadline(e: MissionEvent, name: (id: string) => string): string {
  if (e.kind === "done") return e.void ? `A missão de ${name(e.by)} não valeu` : `${name(e.by)} cumpriu uma missão secreta!`;
  if (e.kind === "caught") return `${name(e.by)} descobriu a missão de ${name(e.target!)}!`;
  return `${name(e.by)} acusou ${name(e.target!)} e errou`;
}
