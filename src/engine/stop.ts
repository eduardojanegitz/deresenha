import { assertRule, shuffle, type Player, type Rng, zeroScores } from "./core";

/**
 * Stop (Adedonha): sai uma letra e cada um preenche as categorias no próprio celular.
 * Quem completar tudo grita STOP; os outros ainda têm alguns segundos para mandar o que
 * escreveram. Depois a turma confere: se a maioria marcar "não vale" numa resposta, ela é anulada.
 * Resposta válida e só sua vale 10; repetida com alguém vale 5; vazia ou anulada, 0.
 */
export interface StopConfig {
  rounds: number;
  /** Tempo máximo por letra, em segundos. 0 = sem tempo (só acaba no STOP). */
  seconds: number;
}
export const DEFAULT_STOP_CONFIG: StopConfig = { rounds: 5, seconds: 0 };
export const STOP_MIN = 2;
export const STOP_SECONDS = [0, 60, 90, 120];
/** Quantas categorias por partida. */
export const STOP_FIELDS = 6;
/** Segundos para os outros mandarem o que escreveram depois do STOP. */
export const STOP_GRACE_MS = 3000;
export const STOP_MAX_LEN = 40;
/** Letras boas de jogar (sem K, W, X, Y, Q, H, Z). */
export const STOP_LETTERS = "ABCDEFGIJLMNOPRSTUV";

export interface StopState {
  game: "stop";
  config: StopConfig;
  players: Player[];
  categories: string[];
  round: number;
  phase: "write" | "check" | "end";
  letter: string;
  usedLetters: string[];
  answers: Record<string, string[]>;
  stoppedBy: string | null;
  /** Quando o STOP (ou o fim do tempo) aconteceu; depois disso ainda há STOP_GRACE_MS. */
  stopAt: number | null;
  /** Fim do tempo da letra (quando há tempo). */
  deadline: number | null;
  /** "jogador:categoria" -> quem marcou "não vale". */
  marks: Record<string, string[]>;
  /** Pontos da última letra conferida, por jogador. */
  lastPoints: Record<string, number>;
  scores: Record<string, number>;
}

export type StopAction =
  | { type: "write"; playerId: string; answers: string[]; now: number }
  | { type: "stop"; playerId: string; now: number }
  | { type: "time-up"; now: number }
  | { type: "close" }
  | { type: "mark"; playerId: string; targetId: string; field: number }
  | { type: "next"; now: number };

/** Tira acentos, espaços sobrando e maiúsculas, para comparar respostas. */
export const normalizeAnswer = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, "")
    .replace(/\s+/g, " ")
    .trim();

function begin(s: StopState, rng: Rng, now: number): StopState {
  let pool = STOP_LETTERS.split("").filter((l) => !s.usedLetters.includes(l));
  if (pool.length === 0) pool = STOP_LETTERS.split("");
  const letter = shuffle(rng, pool)[0]!;
  return {
    ...s,
    round: s.round + 1,
    phase: "write",
    letter,
    usedLetters: [...s.usedLetters, letter],
    answers: {},
    stoppedBy: null,
    stopAt: null,
    deadline: s.config.seconds ? now + s.config.seconds * 1000 : null,
    marks: {},
    lastPoints: {},
  };
}

export function createStop(config: StopConfig, players: Player[], categories: readonly string[], rng: Rng, now: number): StopState {
  assertRule(players.length >= STOP_MIN, "players", `Precisa de pelo menos ${STOP_MIN} pessoas.`);
  assertRule(categories.length >= STOP_FIELDS, "no-content", "Faltam categorias.");
  const s: StopState = {
    game: "stop",
    config,
    players,
    categories: shuffle(rng, categories).slice(0, STOP_FIELDS),
    round: 0,
    phase: "write",
    letter: "A",
    usedLetters: [],
    answers: {},
    stoppedBy: null,
    stopAt: null,
    deadline: null,
    marks: {},
    lastPoints: {},
    scores: zeroScores(players.map((p) => p.id)),
  };
  return begin(s, rng, now);
}

const markKey = (playerId: string, field: number) => `${playerId}:${field}`;

/** Quantos "não vale" anulam uma resposta: a maioria dos outros jogadores. */
export const marksNeeded = (players: number) => Math.floor(Math.max(1, players - 1) / 2) + 1;

/** Ainda dá para mandar resposta? (antes do STOP, ou nos segundos de tolerância). */
export const stopOpen = (s: StopState, now: number) => s.phase === "write" && (s.stopAt === null || now <= s.stopAt + STOP_GRACE_MS);

/** Pontos de cada um em cada categoria, com a conferência atual. */
export function stopPoints(s: Pick<StopState, "players" | "answers" | "marks" | "letter" | "categories">): Record<string, number[]> {
  const needed = marksNeeded(s.players.length);
  const valid = (id: string, f: number) => {
    const t = normalizeAnswer(s.answers[id]?.[f] ?? "");
    if (!t || t[0] !== s.letter.toLowerCase()) return null;
    if ((s.marks[markKey(id, f)]?.length ?? 0) >= needed) return null;
    return t;
  };
  const out: Record<string, number[]> = {};
  s.players.forEach((p) => (out[p.id] = s.categories.map(() => 0)));
  s.categories.forEach((_, f) => {
    const vals = s.players.map((p) => [p.id, valid(p.id, f)] as const);
    vals.forEach(([id, v]) => {
      if (!v) return;
      const same = vals.filter(([, w]) => w === v).length;
      out[id]![f] = same > 1 ? 5 : 10;
    });
  });
  return out;
}

/** Uma resposta foi anulada pela turma? */
export const stopCancelled = (s: Pick<StopState, "players" | "marks">, playerId: string, field: number) => (s.marks[markKey(playerId, field)]?.length ?? 0) >= marksNeeded(s.players.length);

export function reduceStop(s: StopState, a: StopAction, rng: Rng): StopState {
  switch (a.type) {
    case "write": {
      assertRule(stopOpen(s, a.now), "phase", "O tempo de escrever acabou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      const answers = s.categories.map((_, i) => (a.answers[i] ?? "").replace(/\s+/g, " ").trim().slice(0, STOP_MAX_LEN));
      return { ...s, answers: { ...s.answers, [a.playerId]: answers } };
    }
    case "stop": {
      assertRule(s.phase === "write" && s.stopAt === null, "phase", "Alguém já pediu STOP.");
      const mine = s.answers[a.playerId] ?? [];
      assertRule(
        s.categories.every((_, i) => (mine[i] ?? "").trim().length > 0),
        "incomplete",
        "Preencha todas as categorias antes de pedir STOP.",
      );
      return { ...s, stoppedBy: a.playerId, stopAt: a.now };
    }
    case "time-up":
      // O tempo da letra acabou: abre a tolerância como se alguém tivesse pedido STOP.
      if (s.phase !== "write") return s;
      if (s.stopAt === null) return { ...s, stopAt: a.now };
      return { ...s, phase: "check" };
    case "close":
      assertRule(s.phase === "write", "phase", "A conferência já começou.");
      return { ...s, phase: "check", stopAt: s.stopAt ?? 0 };
    case "mark": {
      assertRule(s.phase === "check", "phase", "Só dá para anular na conferência.");
      assertRule(a.playerId !== a.targetId, "self", "Não dá para anular a própria resposta.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      assertRule(a.field >= 0 && a.field < s.categories.length, "field", "Categoria desconhecida.");
      assertRule((s.answers[a.targetId]?.[a.field] ?? "").length > 0, "empty", "Essa resposta está em branco.");
      const key = markKey(a.targetId, a.field);
      const list = s.marks[key] ?? [];
      const next = list.includes(a.playerId) ? list.filter((id) => id !== a.playerId) : [...list, a.playerId];
      return { ...s, marks: { ...s.marks, [key]: next } };
    }
    case "next": {
      assertRule(s.phase === "check", "phase", "Confira as respostas antes de seguir.");
      const pts = stopPoints(s);
      const lastPoints = Object.fromEntries(Object.entries(pts).map(([id, list]) => [id, list.reduce((x, y) => x + y, 0)]));
      const scores = { ...s.scores };
      Object.entries(lastPoints).forEach(([id, v]) => (scores[id] = (scores[id] ?? 0) + v));
      const done = { ...s, scores, lastPoints };
      if (s.round >= s.config.rounds) return { ...done, phase: "end" };
      return { ...begin(done, rng, a.now), lastPoints };
    }
  }
}

export function viewStopFor(s: StopState, viewerId: string) {
  const open = s.phase !== "write";
  return {
    game: "stop" as const,
    phase: s.phase,
    round: s.round,
    config: s.config,
    players: s.players,
    categories: s.categories,
    letter: s.letter,
    stoppedBy: s.stoppedBy,
    stopAt: s.stopAt,
    deadline: s.deadline,
    graceMs: STOP_GRACE_MS,
    myAnswers: s.answers[viewerId] ?? null,
    /** Quantas categorias cada um já preencheu (sem mostrar o quê). */
    filled: Object.fromEntries(s.players.map((p) => [p.id, (s.answers[p.id] ?? []).filter((x) => x).length])),
    answers: open ? s.answers : {},
    marks: open ? s.marks : {},
    points: open ? stopPoints(s) : {},
    lastPoints: s.lastPoints,
    scores: s.scores,
  };
}
export type StopView = ReturnType<typeof viewStopFor>;
