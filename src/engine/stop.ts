import { assertRule, shuffle, type Player, type Rng, zeroScores } from "./core";

/**
 * Stop (Adedonha): sai uma letra e cada um preenche as categorias no próprio celular.
 * Quem completar tudo grita STOP; os outros ainda têm alguns segundos para mandar o que
 * escreveram. Depois a turma confere uma categoria de cada vez: se a maioria marcar "não vale" numa
 * resposta, ela é anulada. Quando todo mundo confirma (ou o tempo acaba), vem a próxima categoria e,
 * no fim da letra, o placar.
 * Resposta válida e só sua vale 10; repetida com alguém vale 5; vazia ou anulada, 0.
 */
export interface StopConfig {
  rounds: number;
  /** Tempo máximo por letra, em segundos. 0 = sem tempo (só acaba no STOP). */
  seconds: number;
  /** "todas" inclui as difíceis (H, K, Q, W, X, Y, Z). */
  letters: "comuns" | "todas";
}
export const DEFAULT_STOP_CONFIG: StopConfig = { rounds: 5, seconds: 90, letters: "comuns" };
export const STOP_MIN = 2;
export const STOP_SECONDS = [0, 60, 90, 120];
/** Quantas categorias por partida. */
export const STOP_FIELDS = 6;
export const STOP_FIELDS_MIN = 4;
export const STOP_FIELDS_MAX = 12;
export const STOP_FIELD_LEN = 30;
/** Segundos para os outros mandarem o que escreveram depois do STOP. */
export const STOP_GRACE_MS = 3000;
export const STOP_MAX_LEN = 40;
/** Letras boas de jogar (sem K, W, X, Y, Q, H, Z). */
export const STOP_LETTERS = "ABCDEFGIJLMNOPRSTUV";
export const STOP_ALL_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** Sorteio da letra na tela, antes de poder escrever. */
export const STOP_DRAW_MS = 3500;
/** Tempo para conferir cada categoria e para olhar o placar da letra. */
export const STOP_CHECK_MS = 30_000;
export const STOP_SCORE_MS = 15_000;

export interface StopState {
  game: "stop";
  config: StopConfig;
  players: Player[];
  categories: string[];
  round: number;
  phase: "write" | "check" | "score" | "end";
  letter: string;
  usedLetters: string[];
  /** Quando a letra aparece e o tempo começa a contar. */
  startsAt: number;
  /** Categoria em conferência, até quando, e quem já confirmou. */
  field: number;
  until: number | null;
  ready: string[];
  /** Para as medalhas do fim: STOPs pedidos e respostas que só a pessoa teve. */
  stops: Record<string, number>;
  uniques: Record<string, number>;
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
  | { type: "close"; now: number }
  | { type: "ready"; playerId: string; field: number; now: number }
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

/** A resposta começa com a letra da vez? */
export const startsWith = (answer: string, letter: string) => normalizeAnswer(answer)[0] === letter.toLowerCase();

/** "Nome|Animal|..." -> lista limpa, sem repetidas. Vazio = sorteadas. */
export function parseFields(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split("|")
    .map((x) => x.replace(/\s+/g, " ").trim().slice(0, STOP_FIELD_LEN))
    .filter((x) => {
      const k = normalizeAnswer(x);
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

function begin(s: StopState, rng: Rng, now: number): StopState {
  const all = (s.config.letters === "todas" ? STOP_ALL_LETTERS : STOP_LETTERS).split("");
  let pool = all.filter((l) => !s.usedLetters.includes(l));
  if (pool.length === 0) pool = all;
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
    startsAt: now + STOP_DRAW_MS,
    field: 0,
    until: null,
    ready: [],
    deadline: s.config.seconds ? now + STOP_DRAW_MS + s.config.seconds * 1000 : null,
    marks: {},
    lastPoints: {},
  };
}

/** `chosen`: categorias escolhidas pela turma, na ordem dela. Sem isso, sorteia entre `categories`. */
export function createStop(config: StopConfig, players: Player[], categories: readonly string[], rng: Rng, now: number, chosen: readonly string[] = []): StopState {
  assertRule(players.length >= STOP_MIN, "players", `Precisa de pelo menos ${STOP_MIN} pessoas.`);
  assertRule(categories.length >= STOP_FIELDS, "no-content", "Faltam categorias.");
  const s: StopState = {
    game: "stop",
    config,
    players,
    categories: chosen.length ? [...chosen] : shuffle(rng, categories).slice(0, STOP_FIELDS),
    round: 0,
    phase: "write",
    letter: "A",
    usedLetters: [],
    startsAt: now,
    field: 0,
    until: null,
    ready: [],
    stops: {},
    uniques: {},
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

const blank = (s: StopState, f: number) => s.players.every((p) => !(s.answers[p.id]?.[f] ?? ""));

/** Abre a conferência na próxima categoria com alguma resposta; sem nenhuma, fecha a letra. */
function checkFrom(s: StopState, from: number, now: number): StopState {
  let field = from;
  while (field < s.categories.length && blank(s, field)) field++;
  if (field < s.categories.length) return { ...s, phase: "check", field, ready: [], until: now + STOP_CHECK_MS };
  const pts = stopPoints(s);
  const lastPoints = Object.fromEntries(Object.entries(pts).map(([id, list]) => [id, list.reduce((x, y) => x + y, 0)]));
  const scores = { ...s.scores };
  const uniques = { ...s.uniques };
  Object.entries(pts).forEach(([id, list]) => {
    scores[id] = (scores[id] ?? 0) + lastPoints[id]!;
    uniques[id] = (uniques[id] ?? 0) + list.filter((x) => x === 10).length;
  });
  const stops = s.stoppedBy ? { ...s.stops, [s.stoppedBy]: (s.stops?.[s.stoppedBy] ?? 0) + 1 } : s.stops;
  return { ...s, phase: "score", scores, lastPoints, uniques, stops, ready: [], until: now + STOP_SCORE_MS };
}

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
      assertRule(a.now >= (s.startsAt ?? 0), "phase", "Espere a letra sair.");
      const mine = s.answers[a.playerId] ?? [];
      assertRule(
        s.categories.every((_, i) => startsWith(mine[i] ?? "", s.letter)),
        "incomplete",
        `Para pedir STOP, preencha tudo com palavras que começam com ${s.letter}.`,
      );
      return { ...s, stoppedBy: a.playerId, stopAt: a.now };
    }
    case "time-up":
      if (s.phase === "check") return checkFrom(s, s.field + 1, a.now);
      if (s.phase === "score") return s.round >= s.config.rounds ? { ...s, phase: "end", until: null } : begin(s, rng, a.now);
      // O tempo da letra acabou: abre a tolerância como se alguém tivesse pedido STOP.
      if (s.phase !== "write") return s;
      if (s.stopAt === null) return { ...s, stopAt: a.now };
      return checkFrom(s, 0, a.now);
    case "close":
      assertRule(s.phase === "write", "phase", "A conferência já começou.");
      return checkFrom({ ...s, stopAt: s.stopAt ?? a.now }, 0, a.now);
    case "ready":
      // Confirmação atrasada, de uma categoria que já passou: não vale para a seguinte.
      if (s.phase !== "check" || a.field !== s.field) return s;
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      return { ...s, ready: s.ready.includes(a.playerId) ? s.ready : [...s.ready, a.playerId] };
    case "mark": {
      assertRule(s.phase === "check", "phase", "Só dá para anular na conferência.");
      assertRule(a.playerId !== a.targetId, "self", "Não dá para anular a própria resposta.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      assertRule(a.field === s.field, "field", "Essa categoria não está em conferência.");
      assertRule((s.answers[a.targetId]?.[a.field] ?? "").length > 0, "empty", "Essa resposta está em branco.");
      const key = markKey(a.targetId, a.field);
      const list = s.marks[key] ?? [];
      const next = list.includes(a.playerId) ? list.filter((id) => id !== a.playerId) : [...list, a.playerId];
      return { ...s, marks: { ...s.marks, [key]: next } };
    }
    case "next":
      assertRule(s.phase === "check" || s.phase === "score", "phase", "Confira as respostas antes de seguir.");
      return reduceStop(s, { type: "time-up", now: a.now }, rng);
  }
}

export function viewStopFor(s: StopState, viewerId: string) {
  const open = s.phase !== "write";
  // Na conferência, as categorias que ainda vêm continuam em segredo.
  const shown = s.phase === "check" ? s.field + 1 : s.categories.length;
  const cut = <T>(all: Record<string, T[]>) => Object.fromEntries(Object.entries(all).map(([id, list]) => [id, list.slice(0, shown)]));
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
    startsAt: s.startsAt,
    field: s.field,
    until: s.until,
    ready: s.ready,
    stops: s.stops,
    uniques: s.uniques,
    answers: open ? cut(s.answers) : {},
    marks: open ? s.marks : {},
    points: open ? cut(stopPoints(s)) : {},
    lastPoints: s.lastPoints,
    scores: s.scores,
  };
}
export type StopView = ReturnType<typeof viewStopFor>;
