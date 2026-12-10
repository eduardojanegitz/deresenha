import { assertRule, type Player, zeroScores } from "./core";

/**
 * Batalha de DJ: cada pessoa da sala vira DJ por um tempo (60 a 120 s) e mixa na Mesa de DJ do
 * próprio aparelho, ligado numa caixa de som. O celular de todo o resto vira o controle da galera:
 * manda 🔥, joga 🍅, grita "SOLTA O DROP!" e pede música. No fim do set, a galera dá de 1 a 5
 * estrelas. Pontos do set = nota média × 100 + fogos − tomates (até 150 cada) + pontos de pista
 * do aparelho do DJ ÷ 10 (até 200).
 *
 * Modo "festa": quem comanda a sala é o DJ da noite inteira (sem tempo); a galera manda
 * reações e pedidos o tempo todo, e a nota vem quando o DJ encerra.
 *
 * Quem julga as jogadas da mesa é o aparelho do DJ; ele manda o placar parcial a cada segundo
 * e o servidor só confere se os números são possíveis.
 */
export type DjBattleMode = "batalha" | "festa";
export interface DjBattleConfig {
  /** Quantas vezes cada um é DJ (na batalha). */
  rounds: number;
  /** Duração de cada set (segundos). */
  seconds: number;
  mode: DjBattleMode;
}
export const DEFAULT_DJ_BATTLE_CONFIG: DjBattleConfig = { rounds: 1, seconds: 90, mode: "batalha" };
export const DJ_BATTLE_MIN = 2;
/** Tempo para o DJ se preparar antes de o set começar sozinho. */
export const DJ_INTRO_MS = 60_000;
export const DJ_VOTE_MS = 25_000;
export const DJ_RESULT_MS = 15_000;
export const DJ_REQUEST_MAX = 60;
const FEED_MAX = 20;
const REQUESTS_MAX = 12;

export type DjCheer = "fire" | "tomato" | "drop";
export interface DjRequest {
  id: number;
  from: string;
  text: string;
  status: "novo" | "aceito" | "recusado";
}
export interface DjLive {
  points: number;
  peak: number;
  drops: number;
  mixes: number;
  onBeat: number;
}
export type DjCrowd = Record<DjCheer, number>;
export interface DjFeedItem {
  id: number;
  from: string;
  kind: DjCheer | "request";
  n: number;
}
export interface DjSet {
  dj: string;
  stars: number;
  votes: number;
  crowd: DjCrowd;
  live: DjLive;
  gained: number;
}

export interface DjBattleState {
  game: "dj";
  config: DjBattleConfig;
  players: Player[];
  phase: "intro" | "set" | "vote" | "result" | "end";
  /** Fila de DJs (na batalha, cada um `rounds` vezes; na festa, só quem comanda). */
  order: string[];
  turn: number;
  dj: string;
  phaseAt: number;
  /** Fim do set (null = sem tempo, no modo festa). */
  endsAt: number | null;
  live: DjLive;
  crowd: DjCrowd;
  feed: DjFeedItem[];
  requests: DjRequest[];
  seq: number;
  votes: Record<string, number>;
  sets: DjSet[];
  scores: Record<string, number>;
}

export type DjBattleAction =
  | { type: "start"; playerId: string; now: number }
  | { type: "progress"; playerId: string; now: number; live: DjLive }
  /** Toques da galera juntados (cada tipo vale no máximo 20 por envio). */
  | { type: "cheer"; playerId: string; counts: Partial<DjCrowd> }
  | { type: "request"; playerId: string; text: string }
  | { type: "answer"; playerId: string; id: number; ok: boolean }
  | { type: "end-set"; playerId: string; isHost: boolean; now: number; absent: string[] }
  | { type: "vote"; playerId: string; stars: number; now: number; absent: string[] }
  | { type: "next"; now: number }
  | { type: "time-up"; now: number; absent: string[] }
  | { type: "auto"; now: number; absent: string[] };

const zeroLive = (): DjLive => ({ points: 0, peak: 0, drops: 0, mixes: 0, onBeat: 0 });
const zeroCrowd = (): DjCrowd => ({ fire: 0, tomato: 0, drop: 0 });

/** Pontos de um set (sempre de 0 para cima). */
export function djSetPoints(stars: number, crowd: DjCrowd, live: DjLive) {
  return Math.max(0, Math.round(stars * 100) + Math.min(150, crowd.fire) - Math.min(150, crowd.tomato) + Math.min(200, Math.floor(live.points / 10)));
}

function intro(s: DjBattleState, turn: number, now: number): DjBattleState {
  return {
    ...s,
    phase: "intro",
    turn,
    dj: s.order[turn]!,
    phaseAt: now,
    endsAt: null,
    live: zeroLive(),
    crowd: zeroCrowd(),
    feed: [],
    requests: [],
    votes: {},
  };
}

export function createDjBattle(config: DjBattleConfig, players: Player[], hostId: string, now: number): DjBattleState {
  assertRule(players.length >= DJ_BATTLE_MIN, "players", `Precisa de pelo menos ${DJ_BATTLE_MIN} pessoas.`);
  const ids = players.map((p) => p.id);
  const host = ids.includes(hostId) ? hostId : ids[0]!;
  const order = config.mode === "festa" ? [host] : Array.from({ length: config.rounds }, () => ids).flat();
  const base: DjBattleState = {
    game: "dj",
    config,
    players,
    phase: "intro",
    order,
    turn: 0,
    dj: order[0]!,
    phaseAt: now,
    endsAt: null,
    live: zeroLive(),
    crowd: zeroCrowd(),
    feed: [],
    requests: [],
    seq: 0,
    votes: {},
    sets: [],
    scores: zeroScores(ids),
  };
  return intro(base, 0, now);
}

function startSet(s: DjBattleState, now: number): DjBattleState {
  return { ...s, phase: "set", phaseAt: now, endsAt: s.config.mode === "festa" ? null : now + s.config.seconds * 1000 };
}

/** Quem pode votar: todo mundo presente, menos o DJ. */
const voters = (s: DjBattleState, absent: string[]) => s.players.filter((p) => p.id !== s.dj && !absent.includes(p.id)).map((p) => p.id);

function toVote(s: DjBattleState, now: number, absent: string[]): DjBattleState {
  const next: DjBattleState = { ...s, phase: "vote", phaseAt: now, endsAt: null };
  return voters(next, absent).length ? next : finishSet(next, now);
}

function finishSet(s: DjBattleState, now: number): DjBattleState {
  const v = Object.values(s.votes);
  const stars = v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  const gained = djSetPoints(stars, s.crowd, s.live);
  const set: DjSet = { dj: s.dj, stars: Math.round(stars * 10) / 10, votes: v.length, crowd: s.crowd, live: s.live, gained };
  return { ...s, phase: "result", phaseAt: now, sets: [...s.sets, set], scores: { ...s.scores, [s.dj]: (s.scores[s.dj] ?? 0) + gained } };
}

function advance(s: DjBattleState, now: number, absent: string[] = []): DjBattleState {
  // Próximo DJ que ainda está na sala.
  let t = s.turn + 1;
  while (t < s.order.length && absent.includes(s.order[t]!)) t++;
  return t >= s.order.length ? { ...s, phase: "end", phaseAt: now, endsAt: null } : intro(s, t, now);
}

const pushFeed = (s: DjBattleState, item: Omit<DjFeedItem, "id">): Pick<DjBattleState, "feed" | "seq"> => ({ seq: s.seq + 1, feed: [...s.feed, { ...item, id: s.seq + 1 }].slice(-FEED_MAX) });

export function reduceDjBattle(s: DjBattleState, a: DjBattleAction): DjBattleState {
  switch (a.type) {
    case "start": {
      assertRule(s.phase === "intro", "phase", "O set já começou.");
      assertRule(a.playerId === s.dj, "not-dj", "Só quem é o DJ da vez começa o set.");
      return startSet(s, a.now);
    }
    case "progress": {
      if (s.phase !== "set" || a.playerId !== s.dj) return s;
      // Números possíveis: pontos crescem no máximo ~200 por segundo de set.
      const secs = Math.max(1, (a.now - s.phaseAt) / 1000);
      const cap = (v: number, max: number) => Math.max(0, Math.floor(Math.min(max, v)));
      const live: DjLive = {
        points: cap(a.live.points, 500 + secs * 200),
        peak: cap(a.live.peak, 100),
        drops: cap(a.live.drops, 1 + secs / 4),
        mixes: cap(a.live.mixes, 1 + secs / 6),
        onBeat: cap(a.live.onBeat, 100),
      };
      return { ...s, live };
    }
    case "cheer": {
      assertRule(s.phase === "set", "phase", "Só durante o set.");
      assertRule(a.playerId !== s.dj && s.players.some((p) => p.id === a.playerId), "not-crowd", "Quem é o DJ não torce para si mesmo.");
      let next = s;
      for (const kind of ["fire", "tomato", "drop"] as const) {
        const n = Math.max(0, Math.min(20, Math.floor(a.counts[kind] ?? 0)));
        if (n > 0) next = { ...next, crowd: { ...next.crowd, [kind]: Math.min(9999, next.crowd[kind] + n) }, ...pushFeed(next, { from: a.playerId, kind, n }) };
      }
      return next;
    }
    case "request": {
      assertRule(s.phase === "intro" || s.phase === "set", "phase", "Pedidos só antes ou durante o set.");
      assertRule(a.playerId !== s.dj && s.players.some((p) => p.id === a.playerId), "not-crowd", "Quem é o DJ não faz pedido.");
      const text = a.text.replace(/\s+/g, " ").trim().slice(0, DJ_REQUEST_MAX);
      assertRule(text.length > 0, "empty", "Escreva o nome da música.");
      assertRule(s.requests.filter((r) => r.from === a.playerId && r.status === "novo").length < 2, "too-many", "Espere o DJ responder seus pedidos.");
      const id = s.seq + 1;
      const requests = [...s.requests, { id, from: a.playerId, text, status: "novo" as const }].slice(-REQUESTS_MAX);
      return { ...s, seq: id, requests, feed: [...s.feed, { id, from: a.playerId, kind: "request" as const, n: 1 }].slice(-FEED_MAX) };
    }
    case "answer": {
      assertRule(a.playerId === s.dj, "not-dj", "Só o DJ responde os pedidos.");
      return { ...s, requests: s.requests.map((r) => (r.id === a.id && r.status === "novo" ? { ...r, status: a.ok ? "aceito" : "recusado" } : r)) };
    }
    case "end-set": {
      assertRule(s.phase === "set" || s.phase === "intro", "phase", "Não há set tocando.");
      assertRule(a.playerId === s.dj || a.isHost, "not-dj", "Só o DJ (ou quem comanda) encerra o set.");
      if (s.phase === "intro") return advance(s, a.now, a.absent);
      return toVote(s, a.now, a.absent);
    }
    case "vote": {
      assertRule(s.phase === "vote", "phase", "Agora não é hora de votar.");
      assertRule(a.playerId !== s.dj && s.players.some((p) => p.id === a.playerId), "not-crowd", "Quem é o DJ não vota no próprio set.");
      assertRule(Number.isInteger(a.stars) && a.stars >= 1 && a.stars <= 5, "stars", "Dê de 1 a 5 estrelas.");
      const next = { ...s, votes: { ...s.votes, [a.playerId]: a.stars } };
      return voters(next, a.absent).every((id) => next.votes[id] !== undefined) ? finishSet(next, a.now) : next;
    }
    case "next": {
      // Clique atrasado (o tempo já passou o set adiante): não faz nada.
      if (s.phase !== "result") return s;
      return advance(s, a.now);
    }
    case "time-up": {
      const dl = djBattleDeadline(s);
      if (dl === null || a.now < dl) return s;
      if (s.phase === "intro") return absentDj(s, a.absent) ? advance(s, a.now, a.absent) : startSet(s, a.now);
      if (s.phase === "set") return toVote(s, a.now, a.absent);
      if (s.phase === "vote") return finishSet(s, a.now);
      if (s.phase === "result") return advance(s, a.now, a.absent);
      return s;
    }
    case "auto": {
      // O DJ saiu da sala: antes do set, passa a vez; durante, vai direto para a nota.
      if (absentDj(s, a.absent)) {
        if (s.phase === "intro") return advance(s, a.now, a.absent);
        if (s.phase === "set") return toVote(s, a.now, a.absent);
      }
      if (s.phase === "vote") {
        const v = voters(s, a.absent);
        if (v.every((id) => s.votes[id] !== undefined)) return finishSet(s, a.now);
      }
      return s;
    }
  }
}
const absentDj = (s: DjBattleState, absent: string[]) => absent.includes(s.dj);

export function djBattleDeadline(s: DjBattleState): number | null {
  if (s.phase === "intro") return s.phaseAt + DJ_INTRO_MS;
  if (s.phase === "set") return s.endsAt;
  if (s.phase === "vote") return s.phaseAt + DJ_VOTE_MS;
  if (s.phase === "result") return s.phaseAt + DJ_RESULT_MS;
  return null;
}

/** O que cada um vê: as notas ficam escondidas até o resultado (só a própria aparece). */
export type DjBattleView = Omit<DjBattleState, "votes"> & { me: string; deadline: number | null; myVote: number | null; voted: number };
export function viewDjBattleFor(s: DjBattleState, viewer: string): DjBattleView {
  const { votes, ...rest } = s;
  return { ...rest, me: viewer, deadline: djBattleDeadline(s), myVote: votes[viewer] ?? null, voted: Object.keys(votes).length };
}

/** Melhor set da partida (maior nota; empate, mais pontos). */
export function bestDjSet(s: Pick<DjBattleState, "sets">): DjSet | null {
  return [...s.sets].sort((a, b) => b.stars - a.stars || b.gained - a.gained)[0] ?? null;
}
