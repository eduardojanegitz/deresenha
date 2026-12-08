import { FOOTBALLER_BY_ID, FOOTBALLERS, FUT_CONDS, fits, type Footballer } from "@/content/futebol";
import { assertRule, shuffle, type Player, type Rng, zeroScores } from "./core";

/**
 * Bingo da Bola: todo mundo tem a mesma cartela 4x4 de "casas" (Jogou no Flamengo, Campeão
 * do Mundo, Argentino...). A cada rodada aparece um jogador e cada um decide, no seu aparelho,
 * em qual casa colocá-lo (ou passa). Casa certa: marcada, +1. Casa errada: perde uma das 3 vidas.
 * Linha ou coluna completa: BINGO (+3; o primeiro da partida ganha +3 extra). Cartela cheia: +10
 * e a partida acaba. Também acaba quando os jogadores sorteados terminam ou ninguém tem vida.
 * Serve para a sala e para o modo sozinho (um jogador só).
 */
export interface BingoConfig {
  seconds: number;
  /** Quantos jogadores de futebol aparecem na partida. */
  deck: number;
}
export const DEFAULT_BINGO_CONFIG: BingoConfig = { seconds: 10, deck: 36 };
export const BINGO_MIN = 1;
export const BINGO_SECONDS = [6, 10, 15];
export const BINGO_SIZE = 4;
export const BINGO_LIVES = 3;
export const BINGO_REVEAL_MS = 2800;
export const BINGO_POINTS = { cell: 1, line: 3, firstLine: 3, full: 10 } as const;

export interface BingoPick {
  cell: number | null;
  ok: boolean;
}

export interface BingoState {
  game: "bingo";
  config: BingoConfig;
  players: Player[];
  cells: string[];
  deck: string[];
  /** Posição do jogador da vez no baralho. */
  pos: number;
  phase: "pick" | "reveal" | "end";
  deadline: number | null;
  /** Cartela de cada um: id do jogador de futebol em cada casa. */
  boards: Record<string, (string | null)[]>;
  lives: Record<string, number>;
  picks: Record<string, BingoPick>;
  /** Linhas e colunas já completas de cada um (índices 0-3 linhas, 4-7 colunas). */
  lines: Record<string, number[]>;
  /** Quem fez BINGO nesta rodada (para a festa na tela). */
  bingos: string[];
  firstLine: string | null;
  full: string[];
  scores: Record<string, number>;
}

export type BingoAction =
  | { type: "pick"; playerId: string; cell: number | null; now: number }
  | { type: "time-up"; now: number }
  | { type: "next"; now: number }
  | { type: "auto"; now: number; absent: string[] };

const pool = (cond: string) => FOOTBALLERS.filter((f) => fits(f, cond));

/** Sorteia uma cartela variada: clubes do Brasil e de fora, países, posição e títulos. */
export function makeCard(rng: Rng): string[] {
  const enough = (ids: string[]) => ids.filter((id) => pool(id).length >= 5);
  const take = (ids: string[], n: number) => shuffle(rng, enough(ids)).slice(0, n);
  const clubsBr = FUT_CONDS.filter((c) => c.kind === "club" && !["realmadrid", "barcelona", "atletico-madrid", "milan", "inter", "juventus", "roma", "manutd", "mancity", "chelsea", "liverpool", "arsenal", "psg", "bayern"].includes(c.value)).map((c) => c.id);
  const clubsEu = FUT_CONDS.filter((c) => c.kind === "club" && !clubsBr.includes(c.id)).map((c) => c.id);
  const nats = FUT_CONDS.filter((c) => c.kind === "nat" && c.value !== "BR").map((c) => c.id);
  const pos = FUT_CONDS.filter((c) => c.kind === "pos").map((c) => c.id);
  const tags = FUT_CONDS.filter((c) => c.kind === "tag").map((c) => c.id);
  const chosen = [...take(clubsBr, 4), ...take(clubsEu, 4), "nat:BR", ...take(nats, 2), ...take(pos, 1), ...take(tags, 4)];
  return shuffle(rng, chosen).slice(0, BINGO_SIZE * BINGO_SIZE);
}

/** Baralho: garante ao menos um jogador para cada casa e completa com quem serve em alguma. */
export function makeDeck(rng: Rng, cells: string[], size: number): string[] {
  const deck: string[] = [];
  for (const c of shuffle(rng, cells)) {
    const options = shuffle(rng, pool(c)).filter((f) => !deck.includes(f.id));
    if (options[0]) deck.push(options[0].id);
  }
  const useful = shuffle(rng, FOOTBALLERS.filter((f) => !deck.includes(f.id) && cells.some((c) => fits(f, c))));
  const useless = shuffle(rng, FOOTBALLERS.filter((f) => !deck.includes(f.id) && !cells.some((c) => fits(f, c))));
  // Um ou outro "não cabe em lugar nenhum", para quem sai marcando sem pensar.
  const extra = Math.max(0, size - deck.length);
  const nUseless = Math.min(useless.length, Math.round(extra * 0.12));
  deck.push(...useful.slice(0, extra - nUseless).map((f) => f.id), ...useless.slice(0, nUseless).map((f) => f.id));
  return shuffle(rng, deck);
}

export const bingoFootballer = (s: Pick<BingoState, "deck" | "pos">): Footballer | null => FOOTBALLER_BY_ID.get(s.deck[s.pos] ?? "") ?? null;
/** Casas onde o jogador da vez cabe. */
export const bingoFits = (s: Pick<BingoState, "cells" | "deck" | "pos">) => {
  const f = bingoFootballer(s);
  return f ? s.cells.map((c, i) => (fits(f, c) ? i : -1)).filter((i) => i >= 0) : [];
};

const LINES: number[][] = [
  ...Array.from({ length: BINGO_SIZE }, (_, r) => Array.from({ length: BINGO_SIZE }, (_, c) => r * BINGO_SIZE + c)),
  ...Array.from({ length: BINGO_SIZE }, (_, c) => Array.from({ length: BINGO_SIZE }, (_, r) => r * BINGO_SIZE + c)),
];
export const BINGO_LINES = LINES;

export function createBingo(config: BingoConfig, players: Player[], rng: Rng, now: number): BingoState {
  assertRule(players.length >= BINGO_MIN, "players", "Precisa de pelo menos uma pessoa.");
  const cells = makeCard(rng);
  const ids = players.map((p) => p.id);
  return {
    game: "bingo",
    config,
    players,
    cells,
    deck: makeDeck(rng, cells, config.deck),
    pos: 0,
    phase: "pick",
    deadline: now + config.seconds * 1000,
    boards: Object.fromEntries(ids.map((id) => [id, Array(cells.length).fill(null)])),
    lives: Object.fromEntries(ids.map((id) => [id, BINGO_LIVES])),
    picks: {},
    lines: Object.fromEntries(ids.map((id) => [id, []])),
    bingos: [],
    firstLine: null,
    full: [],
    scores: zeroScores(ids),
  };
}

const alive = (s: BingoState, id: string) => (s.lives[id] ?? 0) > 0 && !s.full.includes(id);

function reveal(s: BingoState, now: number): BingoState {
  if (s.phase !== "pick") return s;
  return { ...s, phase: "reveal", deadline: now + BINGO_REVEAL_MS };
}

function advance(s: BingoState, now: number): BingoState {
  if (s.phase !== "reveal") return s;
  const anyAlive = s.players.some((p) => alive(s, p.id));
  if (s.full.length > 0 || !anyAlive || s.pos + 1 >= s.deck.length) return { ...s, phase: "end", deadline: null };
  return { ...s, phase: "pick", pos: s.pos + 1, picks: {}, bingos: [], deadline: now + s.config.seconds * 1000 };
}

export function reduceBingo(s: BingoState, a: BingoAction): BingoState {
  switch (a.type) {
    case "pick": {
      assertRule(s.phase === "pick", "phase", "Espere o próximo jogador.");
      assertRule(!!s.boards[a.playerId], "forbidden", "Você não está nesta partida.");
      assertRule(!s.picks[a.playerId], "already", "Você já escolheu.");
      assertRule(alive(s, a.playerId), "out", "Suas vidas acabaram. Agora é torcer!");
      const f = bingoFootballer(s);
      if (a.cell === null || !f) return { ...s, picks: { ...s.picks, [a.playerId]: { cell: null, ok: false } } };
      const board = s.boards[a.playerId]!;
      assertRule(a.cell >= 0 && a.cell < board.length && board[a.cell] === null, "cell", "Essa casa já está ocupada.");
      const ok = fits(f, s.cells[a.cell]!);
      if (!ok) {
        return { ...s, picks: { ...s.picks, [a.playerId]: { cell: a.cell, ok } }, lives: { ...s.lives, [a.playerId]: (s.lives[a.playerId] ?? 0) - 1 } };
      }
      const nextBoard = board.map((x, i) => (i === a.cell ? f.id : x));
      let gain = BINGO_POINTS.cell;
      const done = s.lines[a.playerId] ?? [];
      const newLines = LINES.map((l, i) => (l.every((c) => nextBoard[c]) && !done.includes(i) ? i : -1)).filter((i) => i >= 0);
      let firstLine = s.firstLine;
      if (newLines.length) {
        gain += newLines.length * BINGO_POINTS.line;
        if (!firstLine) {
          firstLine = a.playerId;
          gain += BINGO_POINTS.firstLine;
        }
      }
      const isFull = nextBoard.every(Boolean);
      if (isFull) gain += BINGO_POINTS.full;
      return {
        ...s,
        picks: { ...s.picks, [a.playerId]: { cell: a.cell, ok } },
        boards: { ...s.boards, [a.playerId]: nextBoard },
        lines: { ...s.lines, [a.playerId]: [...done, ...newLines] },
        bingos: newLines.length ? [...s.bingos, a.playerId] : s.bingos,
        firstLine,
        full: isFull ? [...s.full, a.playerId] : s.full,
        scores: { ...s.scores, [a.playerId]: (s.scores[a.playerId] ?? 0) + gain },
      };
    }
    case "time-up":
      if (s.phase === "pick") return reveal(s, a.now);
      if (s.phase === "reveal") return advance(s, a.now);
      return s;
    case "next":
      return s.phase === "reveal" ? advance(s, a.now) : s;
    case "auto": {
      if (s.phase !== "pick") return s;
      const waiting = s.players.filter((p) => alive(s, p.id) && !a.absent.includes(p.id) && !s.picks[p.id]);
      return waiting.length === 0 ? reveal(s, a.now) : s;
    }
  }
}

export type BingoView = Omit<BingoState, "picks"> & { me: string; picks: Record<string, BingoPick | "done"> };
/** Na hora de escolher, ninguém vê onde os outros colocaram (só que já escolheram). */
export function viewBingoFor(s: BingoState, viewer: string): BingoView {
  const picks: Record<string, BingoPick | "done"> = {};
  const boards = { ...s.boards };
  for (const [id, p] of Object.entries(s.picks)) {
    const hidden = s.phase === "pick" && id !== viewer;
    picks[id] = hidden ? "done" : p;
    // A casa que a pessoa acabou de marcar só aparece para os outros na revelação.
    if (hidden && p.ok && p.cell !== null) boards[id] = boards[id]!.map((x, i) => (i === p.cell ? null : x));
  }
  return { ...s, picks, boards, me: viewer };
}
