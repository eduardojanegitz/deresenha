import { assertRule, type Accessory, type PieceKind, type Rng } from "./core";
import { BOLSA_MIN, BOLSA_START, createBolsa, finishBolsa, nextTick, openConta, payAll, payOne, reduceBolsa, removeConta, syncBolsa, TURMA, viewBolsa, type BolsaAction, type BolsaCtx, type BolsaResult, type BolsaState, type BolsaView } from "./bolsa";

/**
 * Bolsa da Turma: a mesma Bolsa da Resenha, entre os encontros. Uma turma que não acaba, em
 * temporadas de um mês. As apostas são as de ./bolsa; aqui ficam o calendário, a mesada, quem é
 * da turma e a galeria de campeões.
 *
 * Não há relógio no servidor: `syncTurma` acerta tudo que venceu sempre que alguém abre a turma.
 */
export const TURMA_MAX = 30;
export const MESADA = 200;
const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
/** Turma que nasce a menos disto do fim do mês já emenda o mês seguinte. */
const SHORT_SEASON = 10 * DAY;
const LOG_MAX = 20;
const GALLERY_MAX = 60;
/** Quem saiu e apagou os dados continua na galeria, sem nome nem peça. */
export const GONE = "Quem saiu";

/* ---------- calendário, no horário de Brasília (UTC-3, sem horário de verão desde 2019) ---------- */

const OFFSET = -3 * HOUR;
/** Meia-noite de Brasília daquele dia. Mês e dia podem passar da conta: Date.UTC acerta. */
const midnight = (year: number, month: number, day: number) => Date.UTC(year, month, day) - OFFSET;
const local = (at: number) => new Date(at + OFFSET);

export interface Season {
  /** "2026-12". */
  key: string;
  start: number;
  /** Começo do último dia do mês: daqui em diante só se confirma o que falta. */
  betsEnd: number;
  end: number;
}

function monthSeason(year: number, month: number, start: number): Season {
  const end = midnight(year, month + 1, 1);
  const d = local(end - 1);
  return { key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, start, betsEnd: end - DAY, end };
}
/** Temporada em que `now` cai. A primeira da turma começa na hora em que ela nasce. */
export function seasonAt(now: number, first = false): Season {
  const d = local(now);
  const [y, m] = [d.getUTCFullYear(), d.getUTCMonth()];
  const s = monthSeason(y, m, first ? now : midnight(y, m, 1));
  return first && s.end - now < SHORT_SEASON ? monthSeason(y, m + 1, now) : s;
}

/** Primeira segunda-feira, à meia-noite, depois de `at`. */
export function nextMonday(at: number): number {
  const d = local(at);
  return midnight(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + ((8 - d.getUTCDay()) % 7 || 7));
}
/** Quantas segundas-feiras já passaram depois de `start`. */
const mondaysUntil = (start: number, now: number) => {
  const first = nextMonday(start);
  return now < first ? 0 : Math.floor((now - first) / (7 * DAY)) + 1;
};

/* ---------- estado ---------- */

export interface TurmaPerson {
  id: string;
  nickname: string;
  piece: PieceKind;
  accessory: Accessory | null;
  joinedAt: number;
}
type Face = Pick<TurmaPerson, "piece" | "accessory">;

export interface SeasonResult extends BolsaResult {
  key: string;
  /** Como cada um era no dia: quem sair depois não some do pódio antigo. */
  people: Record<string, Face>;
}
export interface Champion {
  key: string;
  /** Mais de um quando empata no primeiro lugar. */
  winners: (Face & { conta: string; name: string })[];
  balance: number;
  zebra: { conta: string; name: string; text: string; chance: number } | null;
}
export type TurmaEventKind = "entrou" | "saiu" | "dono" | "nome" | "link" | "convite" | "temporada";
/** Vida da turma, para todo mundo ver. O jogo em si fica no `feed` da Bolsa. */
export interface TurmaEvent {
  n: number;
  at: number;
  kind: TurmaEventKind;
  person?: string;
}

export interface TurmaState {
  name: string;
  owner: string;
  createdAt: number;
  people: TurmaPerson[];
  season: Season;
  /** Mesadas já pagas nesta temporada. */
  mesadas: number;
  bolsa: BolsaState;
  last: SeasonResult | null;
  gallery: Champion[];
  seq: number;
  log: TurmaEvent[];
}

export interface TurmaCtx {
  now: number;
  rng: Rng;
  micos: readonly string[];
}

export type TurmaAction =
  | { type: "bolsa"; action: Exclude<BolsaAction, { type: "create" }> | { type: "create"; text: string; closesAt: number; target: { conta: string } | null } }
  | { type: "rename"; name: string }
  | { type: "profile"; nickname: string; piece: PieceKind; accessory: Accessory | null }
  | { type: "remove"; person: string }
  /** Avisos do que o servidor fez com os links: aqui só vira notícia para a turma. */
  | { type: "link-made"; person: string }
  | { type: "invite-made" }
  | { type: "leave" };

const bolsaCtx = (s: TurmaState, ctx: TurmaCtx): BolsaCtx => ({ ...ctx, present: s.people.map((p) => p.id), rules: TURMA });
const say = (s: TurmaState, at: number, kind: TurmaEventKind, person?: string): TurmaState => ({ ...s, seq: s.seq + 1, log: [...s.log, { n: s.seq + 1, at, kind, ...(person ? { person } : {}) }].slice(-LOG_MAX) });
const clean = (text: string) => text.trim().replace(/\s+/g, " ");

function turmaName(text: string) {
  const name = clean(text);
  assertRule(name.length >= 2 && name.length <= 30, "name", "O nome da turma precisa ter de 2 a 30 letras.");
  return name;
}
function nickname(s: Pick<TurmaState, "people">, text: string, me: string | null) {
  const nick = clean(text);
  assertRule(nick.length >= 1 && nick.length <= 24, "nickname", "O apelido precisa ter de 1 a 24 letras.");
  const same = s.people.find((p) => p.id !== me && p.nickname.toLowerCase() === nick.toLowerCase());
  assertRule(!same, "nickname-taken", `Já tem alguém chamado ${same?.nickname} na turma. Escolha outro apelido.`);
  return nick;
}

/* ---------- entrar e sair ---------- */

export type NewPerson = Omit<TurmaPerson, "joinedAt">;

export function createTurma(name: string, p: NewPerson, now: number): TurmaState {
  const season = seasonAt(now, true);
  const base: TurmaState = { name: turmaName(name), owner: p.id, createdAt: now, people: [], season, mesadas: 0, bolsa: createBolsa(), last: null, gallery: [], seq: 0, log: [] };
  return addPerson(base, p, now);
}

function addPerson(s: TurmaState, p: NewPerson, now: number): TurmaState {
  const nick = nickname(s, p.nickname, null);
  // Quem chega no meio recebe as mesadas que já saíram, para começar igual a quem não apostou.
  const bolsa = payOne(openConta(s.bolsa, p.id, nick, now), p.id, s.mesadas * MESADA, now);
  return { ...s, bolsa, people: [...s.people, { ...p, nickname: nick, joinedAt: now }] };
}

export function joinTurma(s: TurmaState, p: NewPerson, now: number): TurmaState {
  assertRule(s.people.length < TURMA_MAX, "full", `A turma está cheia (máximo de ${TURMA_MAX}).`);
  return say(addPerson(s, p, now), now, "entrou", p.id);
}

/** A pessoa sai e leva tudo junto: conta, apostas, palpites sobre ela e o nome na galeria. */
function drop(s: TurmaState, id: string, now: number): TurmaState {
  const person = s.people.find((p) => p.id === id);
  assertRule(person, "person", "Essa pessoa não está na turma.");
  const people = s.people.filter((p) => p.id !== id);
  const bolsa = removeConta(s.bolsa, id, now);
  const cites = (text: string) => person.nickname.length >= 3 && text.toLowerCase().includes(person.nickname.toLowerCase());
  const anon = <T extends { conta: string; name: string }>(x: T): T => (x.conta === id ? { ...x, conta: "", name: GONE } : x);
  /** Menção (zebra, tombo): some se é dela ou se a frase fala dela. */
  const mention = <T extends { conta: string; text: string }>(x: T | null) => (x && x.conta !== id && !cites(x.text) ? x : null);
  const { [id]: _, ...faces } = s.last?.people ?? {};
  const last = s.last && { ...s.last, people: faces, rows: s.last.rows.map(anon), zebra: mention(s.last.zebra), blunder: mention(s.last.blunder) };
  const gallery = s.gallery.map((c) => ({ ...c, zebra: mention(c.zebra), winners: c.winners.map((w) => (w.conta === id ? { ...anon(w), piece: "bolota" as const, accessory: null } : w)) }));
  const next = say({ ...s, people, bolsa, last, gallery, log: s.log.filter((e) => e.person !== id) }, now, "saiu");
  if (s.owner !== id || people.length === 0) return next;
  // Quem cuidava saiu: fica com quem está há mais tempo.
  const heir = people.reduce((a, b) => (b.joinedAt < a.joinedAt ? b : a));
  return say({ ...next, owner: heir.id }, now, "dono", heir.id);
}

/* ---------- relógio ---------- */

const payMesada = (s: TurmaState, now: number): TurmaState => {
  const due = mondaysUntil(s.season.start, now);
  if (due <= s.mesadas) return s;
  let { bolsa } = s;
  for (let i = s.mesadas; i < due; i++) bolsa = payAll(bolsa, MESADA, nextMonday(s.season.start) + i * 7 * DAY);
  return { ...s, bolsa, mesadas: due };
};
function runBolsa(s: TurmaState, ctx: TurmaCtx): TurmaState {
  const bolsa = syncBolsa(s.bolsa, bolsaCtx(s, ctx));
  return bolsa === s.bolsa ? s : { ...s, bolsa };
}

/** Fim do mês: devolve o que ficou sem resposta, guarda o pódio e zera todo mundo. */
function closeSeason(s: TurmaState, now: number): TurmaState {
  const { season } = s;
  const result = finishBolsa(s.bolsa, season.end);
  const face = (id: string): Face => {
    const p = s.people.find((x) => x.id === id);
    return { piece: p?.piece ?? "bolota", accessory: p?.accessory ?? null };
  };
  const top = result.rows[0]?.balance ?? 0;
  const winners = result.rows.filter((r) => r.balance === top).map((r) => ({ conta: r.conta, name: r.name, ...face(r.conta) }));
  // Mês em que ninguém saiu do lugar não tem campeão.
  const played = result.rows.some((r) => r.balance !== top);
  const z = result.zebra;
  const champion: Champion = { key: season.key, winners, balance: top, zebra: z && { conta: z.conta, name: z.name, text: z.text, chance: z.chance } };
  const next = seasonAt(now);
  const bolsa = s.people.reduce((b, p) => openConta(b, p.id, p.nickname, next.start), createBolsa());
  return say(
    {
      ...s,
      season: next,
      mesadas: 0,
      bolsa,
      last: played ? { ...result, key: season.key, people: Object.fromEntries(s.people.map((p) => [p.id, face(p.id)])) } : null,
      gallery: played ? [...s.gallery, champion].slice(-GALLERY_MAX) : s.gallery,
    },
    now,
    "temporada",
  );
}

/** Tudo que o tempo já resolveu. Roda antes de mostrar e antes de qualquer ação. */
export function syncTurma(s: TurmaState, ctx: TurmaCtx): TurmaState {
  let next = s;
  if (ctx.now >= next.season.end) {
    // O último instante da temporada velha: votação e confirmação que venceram antes ainda contam.
    const eve = { ...ctx, now: next.season.end - 1 };
    next = closeSeason(runBolsa(payMesada(next, eve.now), eve), ctx.now);
  }
  return runBolsa(payMesada(next, ctx.now), ctx);
}

/** Quando algo muda sozinho: até lá, abrir a turma não precisa gravar nada. */
export function turmaDueAt(s: TurmaState): number {
  return Math.min(s.season.end, nextMonday(s.season.start) + s.mesadas * 7 * DAY, nextTick(s.bolsa) ?? Infinity);
}

/* ---------- ações ---------- */

export function reduceTurma(before: TurmaState, me: string, a: TurmaAction, ctx: TurmaCtx): TurmaState {
  const s = syncTurma(before, ctx);
  const { now } = ctx;
  assertRule(s.people.some((p) => p.id === me), "person", "Você não está mais nesta turma.");
  const ownerOnly = () => assertRule(s.owner === me, "forbidden", "Só quem cuida da turma pode fazer isso.");
  switch (a.type) {
    case "bolsa": {
      const b = a.action;
      if (b.type === "create") {
        assertRule(s.people.length >= BOLSA_MIN, "players", `Precisa de pelo menos ${BOLSA_MIN} pessoas na turma. Chame mais gente!`);
        assertRule(now + TURMA.deadlineMinMs <= s.season.betsEnd, "last-day", "A temporada está fechando as contas. Palpite novo, só no mês que vem.");
        assertRule(b.closesAt <= s.season.betsEnd, "deadline", `O prazo vai de ${TURMA.deadlineText}.`);
      }
      return { ...s, bolsa: reduceBolsa(s.bolsa, me, b, bolsaCtx(s, ctx)) };
    }
    case "rename":
      ownerOnly();
      return say({ ...s, name: turmaName(a.name) }, now, "nome");
    case "profile": {
      const nick = nickname(s, a.nickname, me);
      return { ...s, bolsa: openConta(s.bolsa, me, nick, now), people: s.people.map((p) => (p.id === me ? { ...p, nickname: nick, piece: a.piece, accessory: a.accessory } : p)) };
    }
    case "remove":
      ownerOnly();
      assertRule(a.person !== me, "self", "Para sair, use o botão de sair da turma.");
      return drop(s, a.person, now);
    case "link-made":
      if (a.person === me) return s;
      ownerOnly();
      assertRule(s.people.some((p) => p.id === a.person), "person", "Essa pessoa não está na turma.");
      return say(s, now, "link", a.person);
    case "invite-made":
      ownerOnly();
      return say(s, now, "convite");
    case "leave":
      return drop(s, me, now);
  }
}

/* ---------- projeção ---------- */

export interface TurmaView {
  name: string;
  me: string;
  owner: string;
  people: TurmaPerson[];
  season: Season;
  /** Já dá para confirmar, mas não para criar nem apostar. */
  closing: boolean;
  start: number;
  bolsa: BolsaView;
  last: SeasonResult | null;
  gallery: Champion[];
  /** Quem usa a coroa nesta temporada: ganhou a passada. */
  crowned: string[];
  /** A primeira temporada da turma: ainda não houve virada. */
  first: boolean;
  log: TurmaEvent[];
}

/** Mês em branco não coroa ninguém, e o campeão de antes devolve a coroa. */
const crownedNow = (s: TurmaState) => {
  const c = s.gallery.at(-1);
  return c && c.key === s.last?.key ? c.winners.map((w) => w.conta).filter(Boolean) : [];
};

/** O que esta pessoa pode ver. As apostas dos outros seguem a mesma regra da sala: só no resultado. */
export function viewTurma(s: TurmaState, me: string, now: number): TurmaView {
  return {
    name: s.name,
    me,
    owner: s.owner,
    people: s.people,
    season: s.season,
    closing: now >= s.season.betsEnd,
    // Quanto tem hoje quem ainda não apostou: a régua para saber se a pessoa está ganhando.
    start: BOLSA_START + s.mesadas * MESADA,
    bolsa: viewBolsa(s.bolsa, me),
    last: s.last,
    gallery: s.gallery,
    crowned: crownedNow(s),
    first: s.season.start === s.createdAt,
    log: s.log,
  };
}
