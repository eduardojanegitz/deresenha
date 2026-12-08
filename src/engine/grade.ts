import { CLUBS, FOOTBALLER_BY_ID, FOOTBALLERS, FUT_CONDS, fits } from "@/content/futebol";
import { assertRule, shuffle, type Player, type Rng, zeroScores } from "./core";

/**
 * Grade da Bola: jogo da velha de futebol. Uma grade 3x3 com uma casa em cada linha e em cada
 * coluna (ex.: linha "Flamengo", coluna "Campeão do Mundo"). Para marcar um quadrado é preciso
 * dizer um jogador que cumpre as duas. Cada jogador só vale uma vez por grade.
 *
 * Na sala: dois times se revezam (qualquer um do time da vez responde); acertou, o quadrado é
 * do time; errou ou o tempo acabou, a vez passa. Três em linha ganha a grade.
 * Sozinho: complete os 9 quadrados com até 12 tentativas.
 */
export interface GradeConfig {
  rounds: number;
  seconds: number;
}
export const DEFAULT_GRADE_CONFIG: GradeConfig = { rounds: 3, seconds: 25 };
export const GRADE_MIN = 1;
export const GRADE_SECONDS = [15, 25, 40, 0];
export const GRADE_SOLO_TRIES = 12;
export const GRADE_RESULT_MS = 7000;

export interface GradeCell {
  team: number;
  fid: string;
  by: string;
}
export interface GradeTry {
  team: number;
  by: string;
  cell: number | null;
  fid: string | null;
  ok: boolean;
  reason: "ok" | "wrong" | "used" | "time" | "pass";
}

export interface GradeState {
  game: "grade";
  config: GradeConfig;
  players: Player[];
  solo: boolean;
  teams: [string[], string[]];
  round: number;
  rows: string[];
  cols: string[];
  cells: (GradeCell | null)[];
  turn: number;
  phase: "play" | "result" | "end";
  deadline: number | null;
  used: string[];
  /** Vencedor da grade: 0, 1, ou null (empate). */
  winner: number | null;
  winLine: number[] | null;
  wins: [number, number];
  last: GradeTry | null;
  tries: number;
  scores: Record<string, number>;
}

export type GradeAction =
  | { type: "answer"; playerId: string; cell: number; fid: string; now: number }
  | { type: "pass"; playerId: string; now: number }
  | { type: "time-up"; now: number }
  | { type: "next"; now: number };

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

/** Quantos jogadores do banco servem num quadrado. */
export const gradeAnswers = (row: string, col: string) => FOOTBALLERS.filter((f) => fits(f, row) && fits(f, col));

/** Sorteia linhas (clubes) e colunas (clubes, países e títulos) com resposta em todos os quadrados. */
export function makeGrid(rng: Rng): { rows: string[]; cols: string[] } {
  const clubs = CLUBS.map((c) => `club:${c.id}`);
  const colPool = FUT_CONDS.filter((c) => c.kind === "club" || c.kind === "tag" || (c.kind === "nat" && FOOTBALLERS.filter((f) => f.nat === c.value).length >= 6)).map((c) => c.id);
  for (const need of [2, 2, 2, 1]) {
    for (let attempt = 0; attempt < 400; attempt++) {
      const rows = shuffle(rng, clubs).slice(0, 3);
      const cols = shuffle(
        rng,
        colPool.filter((c) => !rows.includes(c)),
      ).slice(0, 3);
      // Nada de coluna "Brasileiro" com três clubes do Brasil: fica fácil demais. Mistura os tipos.
      if (new Set(cols.map((c) => c.split(":")[0])).size < 2) continue;
      if (rows.every((r) => cols.every((c) => gradeAnswers(r, c).length >= need))) return { rows, cols };
    }
  }
  return { rows: ["club:flamengo", "club:santos", "club:realmadrid"], cols: ["tag:libertadores", "nat:BR", "tag:champions"] };
}

function newGrid(s: GradeState, rng: Rng, now: number, starter: number): GradeState {
  const { rows, cols } = makeGrid(rng);
  return {
    ...s,
    round: s.round + 1,
    rows,
    cols,
    cells: Array(9).fill(null),
    turn: starter,
    phase: "play",
    used: [],
    winner: null,
    winLine: null,
    last: null,
    tries: GRADE_SOLO_TRIES,
    deadline: !s.solo && s.config.seconds ? now + s.config.seconds * 1000 : null,
  };
}

export function createGrade(config: GradeConfig, players: Player[], rng: Rng, now: number): GradeState {
  assertRule(players.length >= GRADE_MIN, "players", "Precisa de pelo menos uma pessoa.");
  const order = shuffle(rng, players.map((p) => p.id));
  const teams: [string[], string[]] = [order.filter((_, i) => i % 2 === 0), order.filter((_, i) => i % 2 === 1)];
  const s: GradeState = {
    game: "grade",
    config,
    players,
    solo: players.length === 1,
    teams,
    round: 0,
    rows: [],
    cols: [],
    cells: [],
    turn: 0,
    phase: "play",
    deadline: null,
    used: [],
    winner: null,
    winLine: null,
    wins: [0, 0],
    last: null,
    tries: GRADE_SOLO_TRIES,
    scores: zeroScores(players.map((p) => p.id)),
  };
  return newGrid(s, rng, now, 0);
}

export const gradeTeamOf = (s: Pick<GradeState, "teams">, id: string) => (s.teams[0].includes(id) ? 0 : s.teams[1].includes(id) ? 1 : -1);

function finishGrid(s: GradeState, winner: number | null, winLine: number[] | null, now: number): GradeState {
  const wins: [number, number] = [...s.wins];
  const scores = { ...s.scores };
  if (s.solo) {
    const me = s.players[0]!.id;
    scores[me] = (scores[me] ?? 0) + s.cells.filter(Boolean).length;
  } else if (winner !== null) {
    wins[winner as 0 | 1]++;
    for (const id of s.teams[winner as 0 | 1]) scores[id] = (scores[id] ?? 0) + 3;
  }
  return { ...s, phase: "result", winner, winLine, wins, scores, deadline: s.solo ? null : now + GRADE_RESULT_MS };
}

function afterMove(s: GradeState, now: number): GradeState {
  if (s.solo) {
    if (s.cells.every(Boolean) || s.tries <= 0) return finishGrid(s, null, null, now);
    return s;
  }
  for (const t of [0, 1]) {
    const line = WIN_LINES.find((l) => l.every((i) => s.cells[i]?.team === t));
    if (line) return finishGrid(s, t, line, now);
  }
  if (s.cells.every(Boolean)) {
    const count = [0, 1].map((t) => s.cells.filter((c) => c?.team === t).length);
    return finishGrid(s, count[0]! === count[1]! ? null : count[0]! > count[1]! ? 0 : 1, null, now);
  }
  return { ...s, turn: 1 - s.turn, deadline: s.config.seconds ? now + s.config.seconds * 1000 : null };
}

export function reduceGrade(s: GradeState, a: GradeAction, rng: Rng): GradeState {
  switch (a.type) {
    case "answer": {
      assertRule(s.phase === "play", "phase", "Espere a próxima grade.");
      const team = s.solo ? 0 : gradeTeamOf(s, a.playerId);
      assertRule(team >= 0, "forbidden", "Você não está nesta partida.");
      assertRule(s.solo || team === s.turn, "turn", "Calma, é a vez do outro time.");
      assertRule(a.cell >= 0 && a.cell < 9 && !s.cells[a.cell], "cell", "Esse quadrado já foi marcado.");
      const f = FOOTBALLER_BY_ID.get(a.fid);
      assertRule(!!f, "player", "Esse jogador não está no nosso banco.");
      const row = s.rows[Math.floor(a.cell / 3)]!;
      const col = s.cols[a.cell % 3]!;
      const used = s.used.includes(f.id);
      const ok = !used && fits(f, row) && fits(f, col);
      const last: GradeTry = { team, by: a.playerId, cell: a.cell, fid: f.id, ok, reason: ok ? "ok" : used ? "used" : "wrong" };
      const tries = s.solo ? s.tries - 1 : s.tries;
      if (!ok) return afterMove({ ...s, last, tries }, a.now);
      const cells = s.cells.map((c, i) => (i === a.cell ? { team, fid: f.id, by: a.playerId } : c));
      return afterMove({ ...s, cells, used: [...s.used, f.id], last, tries }, a.now);
    }
    case "pass": {
      assertRule(s.phase === "play", "phase", "Espere a próxima grade.");
      if (s.solo) return finishGrid(s, null, null, a.now);
      const team = gradeTeamOf(s, a.playerId);
      assertRule(team === s.turn, "turn", "Só o time da vez pode passar.");
      return afterMove({ ...s, last: { team, by: a.playerId, cell: null, fid: null, ok: false, reason: "pass" } }, a.now);
    }
    case "time-up":
      if (s.phase === "play" && !s.solo) return afterMove({ ...s, last: { team: s.turn, by: "", cell: null, fid: null, ok: false, reason: "time" } }, a.now);
      if (s.phase === "result") return reduceGrade(s, { type: "next", now: a.now }, rng);
      return s;
    case "next":
      assertRule(s.phase === "result", "phase", "A grade ainda não acabou.");
      if (s.round >= s.config.rounds) return { ...s, phase: "end", deadline: null };
      // Quem começa alterna a cada grade.
      return newGrid(s, rng, a.now, s.round % 2);
  }
}

export type GradeView = GradeState & { me: string };
export const viewGradeFor = (s: GradeState, viewer: string): GradeView => ({ ...s, me: viewer });
