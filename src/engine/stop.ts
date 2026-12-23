import { assertRule, shuffle, type Player, type Rng, zeroScores } from "./core";

/**
 * Stop (Adedonha): sai uma letra e cada um preenche as categorias no próprio celular.
 * Quem completar tudo grita STOP; os outros ainda têm alguns segundos para mandar o que
 * escreveram. Depois a turma confere uma categoria de cada vez: se a maioria marcar "não vale" numa
 * resposta, ela é anulada. Quando todo mundo confirma (ou o tempo acaba), vem a próxima categoria e,
 * no fim da letra, o placar.
 * Resposta válida e só sua vale 10; repetida com alguém vale 5; vazia ou anulada, 0.
 * Cada um pode dobrar uma categoria por partida (em segredo até a conferência) e aplaudir as respostas
 * dos outros; aplauso não vale ponto, vira a lista das melhores no fim.
 */
export interface StopConfig {
  rounds: number;
  /** Tempo máximo por letra, em segundos. 0 = sem tempo (só acaba no STOP). */
  seconds: number;
  /** "todas" inclui as difíceis (H, K, Q, W, X, Y, Z). */
  letters: "comuns" | "todas";
  /** Cada um pode dobrar os pontos de uma categoria, uma vez por partida. */
  double: boolean;
}
export const DEFAULT_STOP_CONFIG: StopConfig = { rounds: 5, seconds: 90, letters: "comuns", double: true };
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
/** Pouca resposta, pouca espera: de 15 s (uma) a 30 s (seis ou mais). */
export const stopCheckMs = (answers: number) => Math.min(STOP_CHECK_MS, 12_000 + answers * 3000);
/** Quando alguém contesta uma resposta, sobra pelo menos isto para a turma discutir. */
export const STOP_DISPUTE_MS = 12_000;
/** Quantas respostas aplaudidas ficam guardadas para o fim. */
export const STOP_TOP = 5;
export const STOP_SCORE_MS = 15_000;

export interface StopTop {
  by: string;
  text: string;
  category: string;
  letter: string;
  claps: number;
}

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
  /** "jogador:categoria" -> quem aplaudiu. */
  likes: Record<string, string[]>;
  /** Onde cada um usou o dobro. Vale uma vez por partida. */
  doubles: Record<string, { round: number; field: number }>;
  /** Aplausos de cada um na partida e as respostas mais aplaudidas. */
  claps: Record<string, number>;
  top: StopTop[];
  /** Pontos da última letra conferida, por jogador. */
  lastPoints: Record<string, number>;
  scores: Record<string, number>;
}

export type StopAction =
  | { type: "write"; playerId: string; answers: string[]; now: number }
  | { type: "stop"; playerId: string; answers?: string[]; now: number }
  | { type: "double"; playerId: string; field: number | null; now: number }
  | { type: "swap"; now: number }
  | { type: "time-up"; now: number }
  | { type: "close"; now: number }
  | { type: "ready"; playerId: string; field: number; now: number }
  | { type: "mark"; playerId: string; targetId: string; field: number; now: number }
  | { type: "like"; playerId: string; targetId: string; field: number }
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

/** Para saber se duas respostas são a mesma: "guarda-chuva" e "guarda chuva" são. */
export const sameKey = (t: string) => normalizeAnswer(t).replaceAll(" ", "");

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
    likes: {},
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
    likes: {},
    doubles: {},
    claps: {},
    top: [],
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

/** A pessoa dobrou esta categoria nesta letra? */
export const stopDoubled = (s: Pick<StopState, "doubles" | "round">, id: string, field: number) => s.doubles?.[id]?.round === s.round && s.doubles[id]!.field === field;

/** Pontos de cada um em cada categoria, com a conferência atual. */
export function stopPoints(s: Pick<StopState, "players" | "answers" | "marks" | "letter" | "categories" | "doubles" | "round">): Record<string, number[]> {
  const needed = marksNeeded(s.players.length);
  const valid = (id: string, f: number) => {
    const t = sameKey(s.answers[id]?.[f] ?? "");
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
      out[id]![f] = (same > 1 ? 5 : 10) * (stopDoubled(s, id, f) ? 2 : 1);
    });
  });
  return out;
}

/** Uma resposta foi anulada pela turma? */
export const stopCancelled = (s: Pick<StopState, "players" | "marks">, playerId: string, field: number) => (s.marks[markKey(playerId, field)]?.length ?? 0) >= marksNeeded(s.players.length);

/** Quem respondeu a categoria, com as respostas iguais lado a lado. */
export function answered(s: { players: Player[]; answers: Record<string, string[]> }, field: number): Player[] {
  const groups = new Map<string, Player[]>();
  for (const p of s.players) {
    const t = s.answers[p.id]?.[field];
    if (t) groups.set(sameKey(t), [...(groups.get(sameKey(t)) ?? []), p]);
  }
  return [...groups.values()].flat();
}

/** Quantas pessoas escreveram alguma coisa nesta categoria. */
const wrote = (s: Pick<StopState, "players" | "answers">, f: number) => s.players.filter((p) => s.answers[p.id]?.[f]).length;

/** Abre a conferência na próxima categoria com alguma resposta; sem nenhuma, fecha a letra. */
function checkFrom(s: StopState, from: number, now: number): StopState {
  let field = from;
  while (field < s.categories.length && wrote(s, field) === 0) field++;
  if (field < s.categories.length) return { ...s, phase: "check", field, ready: [], until: now + stopCheckMs(wrote(s, field)) };
  const pts = stopPoints(s);
  const lastPoints = Object.fromEntries(Object.entries(pts).map(([id, list]) => [id, list.reduce((x, y) => x + y, 0)]));
  const scores = { ...s.scores };
  const uniques = { ...s.uniques };
  Object.entries(pts).forEach(([id, list]) => {
    scores[id] = (scores[id] ?? 0) + lastPoints[id]!;
    uniques[id] = (uniques[id] ?? 0) + list.filter((x, f) => x === (stopDoubled(s, id, f) ? 20 : 10)).length;
  });
  const claps = { ...s.claps };
  const top = [...(s.top ?? [])];
  s.players.forEach((p) =>
    s.categories.forEach((category, f) => {
      const n = s.likes?.[markKey(p.id, f)]?.length ?? 0;
      if (n === 0) return;
      claps[p.id] = (claps[p.id] ?? 0) + n;
      top.push({ by: p.id, text: s.answers[p.id]![f]!, category, letter: s.letter, claps: n });
    }),
  );
  top.sort((a, b) => b.claps - a.claps);
  const stops = s.stoppedBy ? { ...s.stops, [s.stoppedBy]: (s.stops?.[s.stoppedBy] ?? 0) + 1 } : s.stops;
  return { ...s, phase: "score", scores, lastPoints, uniques, stops, claps, top: top.slice(0, STOP_TOP), ready: [], until: now + STOP_SCORE_MS };
}

const clean = (s: StopState, answers: string[]) => s.categories.map((_, i) => (answers[i] ?? "").replace(/\s+/g, " ").trim().slice(0, STOP_MAX_LEN));
const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** Marcar "não vale" e aplaudir seguem as mesmas regras: resposta de outra pessoa, na categoria da vez. */
function assertCanJudge(s: StopState, a: { playerId: string; targetId: string; field: number }) {
  assertRule(s.phase === "check", "phase", "Só dá para fazer isso na conferência.");
  assertRule(a.playerId !== a.targetId, "self", "Essa resposta é sua.");
  assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
  assertRule(a.field === s.field, "field", "Essa categoria não está em conferência.");
  assertRule((s.answers[a.targetId]?.[a.field] ?? "").length > 0, "empty", "Essa resposta está em branco.");
}

export function reduceStop(s: StopState, a: StopAction, rng: Rng): StopState {
  switch (a.type) {
    case "write": {
      assertRule(stopOpen(s, a.now), "phase", "O tempo de escrever acabou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      // Envio atrasado da letra anterior (ou da que foi trocada) não pode cair nesta.
      assertRule(a.now >= (s.startsAt ?? 0), "phase", "Espere a letra sair.");
      return { ...s, answers: { ...s.answers, [a.playerId]: clean(s, a.answers) } };
    }
    case "stop": {
      assertRule(s.phase === "write" && s.stopAt === null, "phase", "Alguém já pediu STOP.");
      assertRule(a.now >= (s.startsAt ?? 0), "phase", "Espere a letra sair.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      // As respostas vêm junto com o pedido: assim o STOP nunca vale sobre um texto antigo.
      const mine = a.answers ? clean(s, a.answers) : (s.answers[a.playerId] ?? []);
      assertRule(
        s.categories.every((_, i) => startsWith(mine[i] ?? "", s.letter)),
        "incomplete",
        `Para pedir STOP, preencha tudo com palavras que começam com ${s.letter}.`,
      );
      return { ...s, answers: { ...s.answers, [a.playerId]: mine }, stoppedBy: a.playerId, stopAt: a.now };
    }
    case "double": {
      assertRule(s.config.double, "off", "Nesta partida não tem dobro.");
      assertRule(s.phase === "write" && s.stopAt === null, "phase", "Agora não dá mais para dobrar.");
      assertRule(s.players.some((p) => p.id === a.playerId), "forbidden", "Você não está nesta partida.");
      const { [a.playerId]: used, ...rest } = s.doubles ?? {};
      assertRule(!used || used.round === s.round, "used", "Você já usou o seu dobro nesta partida.");
      if (a.field === null) return { ...s, doubles: rest };
      assertRule(a.field >= 0 && a.field < s.categories.length, "field", "Categoria inválida.");
      return { ...s, doubles: { ...rest, [a.playerId]: { round: s.round, field: a.field } } };
    }
    case "swap": {
      assertRule(s.phase === "write" && s.stopAt === null, "phase", "Agora não dá mais para trocar a letra.");
      // A letra trocada não conta: a rodada é a mesma e quem tinha dobrado nela recebe o dobro de volta.
      const doubles = Object.fromEntries(Object.entries(s.doubles ?? {}).filter(([, d]) => d.round !== s.round));
      return begin({ ...s, round: s.round - 1, doubles }, rng, a.now);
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
      assertCanJudge(s, a);
      const key = markKey(a.targetId, a.field);
      // Só a primeira contestação de cada resposta segura o relógio; ligar e desligar não estica de novo.
      const until = s.marks[key] === undefined && s.until !== null ? Math.max(s.until, a.now + STOP_DISPUTE_MS) : s.until;
      return { ...s, until, marks: { ...s.marks, [key]: toggle(s.marks[key] ?? [], a.playerId) } };
    }
    case "like": {
      assertCanJudge(s, a);
      const key = markKey(a.targetId, a.field);
      return { ...s, likes: { ...s.likes, [key]: toggle(s.likes?.[key] ?? [], a.playerId) } };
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
    likes: open ? (s.likes ?? {}) : {},
    /** Letras que já saíram antes desta. */
    pastLetters: s.usedLetters.slice(0, -1),
    /** Tempo total da categoria em conferência, para a barra. */
    checkMs: stopCheckMs(wrote(s, s.field)),
    myDouble: s.doubles?.[viewerId] ?? null,
    // Só as desta letra e das categorias já abertas: antes disso, o dobro é segredo.
    doubles: open ? Object.fromEntries(Object.entries(s.doubles ?? {}).filter(([, d]) => d.round === s.round && d.field < shown).map(([id, d]) => [id, d.field])) : {},
    claps: s.claps ?? {},
    top: s.top ?? [],
    points: open ? cut(stopPoints(s)) : {},
    lastPoints: s.lastPoints,
    scores: s.scores,
  };
}
export type StopView = ReturnType<typeof viewStopFor>;
