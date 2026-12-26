/**
 * Camada pura do Modo Sala. Recebe o estado da sala, QUEM está agindo e a ação, e devolve o
 * novo estado. Decide permissões (anfitrião, jogador da vez), transições automáticas
 * (todo mundo respondeu, tempo acabou) e o que cada participante pode ver.
 * O servidor só carrega/salva este estado; nenhuma regra mora no cliente ou no banco.
 *
 * Cada jogo jogável em sala tem um bloco próprio aqui (Jogo da Nota, Infiltrado, Quiz, Você Prefere?, Limite, Mentira Sincera, Quem Sou Eu?).
 */
import type { Accessory } from "@/engine/core";
import { toChallenges, toPrompts, validateSet, type CustomGame } from "@/custom/customSets";
import type { InfiltradoChallenge, LimiteChallenge, MentiraChallenge, NotaChallenge, PrefereChallenge, QuemChallenge, QuizChallenge } from "@/content/types";
import { assertRule, PIECE_KINDS, RuleError, type PieceKind, type Player, type Rng } from "@/engine/core";
import {
  createInfiltrado,
  INFILTRADO_MODES,
  modeOf,
  DEFAULT_INFILTRADO_CONFIG,
  INFILTRADO_MIN,
  reduceInfiltrado,
  viewInfiltradoFor,
  type InfiltradoConfig,
  type InfiltradoState,
  type InfiltradoView,
} from "@/engine/infiltrado";
import { createLimite, DEFAULT_LIMITE_CONFIG, LIMITE_MIN, reduceLimite, viewLimiteFor, type LimiteConfig, type LimiteState, type LimiteView } from "@/engine/limite";
import {
  createQuemSala,
  DEFAULT_QUEM_SALA_CONFIG,
  QUEM_SALA_MIN,
  reduceQuemSala,
  viewQuemSalaFor,
  type QuemSalaConfig,
  type QuemSalaState,
  type QuemSalaView,
} from "@/engine/quem-sala";
import { createMissions, finishMissions, reduceMissions, syncMissions, viewMissions, type MissionAction, type MissionsResult, type MissionsState, type MissionsView } from "@/engine/missoes";
import { BOLSA_MIN, BOLSA_START, createBolsa, finishBolsa, lockNext, nextIsOpen, openConta, openNext, reduceBolsa, settleNext, syncBolsa, viewBolsa, type BolsaAction, type BolsaCtx, type BolsaResult, type BolsaState, type BolsaView } from "@/engine/bolsa";
import { PENALTIES } from "@/content/sala";
import { AUTO_CATALOG, INTRO_MS, PENALTY_MS, pickGame, planNight, refit, RESULT_MS, roundsPatch, STALE_MS, themesForMood, type AutoAction, type AutoNight, type AutoStep } from "./auto";
import { addMoments, missionMoments, momentsBetween, type FilmMoment } from "@/film/moments";
import { apagar, verBaralho, type BaralhoVista } from "@/engine/timinho-convocacao";
import type { Baralho } from "@/engine/timinho-baralho";
import { EXTRA, EXTRA_DEFAULT_CONFIG, EXTRA_DEFAULT_THEMES, EXTRA_GAMES, isExtraGame, type ExtraAction, type ExtraConfig, type ExtraCtx, type ExtraGame, type ExtraState, type TiminhoState, vetarNoTiminho } from "./extra";
import { createMentira, DEFAULT_MENTIRA_CONFIG, MENTIRA_MIN, reduceMentira, viewMentiraFor, votersOf, type MentiraConfig, type MentiraState, type MentiraView, type MentiraVote } from "@/engine/mentira";
import { createNota, DEFAULT_NOTA_CONFIG, guessersOf, MIN_PLAYERS, reduceNota, viewNotaFor, type NotaConfig, type NotaState } from "@/engine/nota";
import { createPrefere, DEFAULT_PREFERE_CONFIG, PREFERE_MIN, reducePrefere, viewPrefereFor, type PrefereConfig, type PrefereState, type PrefereView } from "@/engine/prefere";
import { createQuiz, DEFAULT_QUIZ_CONFIG, QUIZ_GRACE_MS, QUIZ_MIN, QUIZ_SECONDS_OPTIONS, quizLimitMs, reduceQuiz, viewQuizFor, type QuizConfig, type QuizState, type QuizView } from "@/engine/quiz";

export const MAX_ROOM_PLAYERS = 12;
/** Sem sinal por mais que isso, o participante aparece como desconectado. */
export const ONLINE_WINDOW_MS = 20_000;
/** Anfitrião sem sinal por mais que isso pode ter o comando assumido por outra pessoa. */
export const HOST_STALE_MS = 45_000;

export type RoomGame = "nota" | "infiltrado" | "quiz" | "voce-prefere" | "limite" | "mentira" | "quem-sou-eu" | ExtraGame;
export const ROOM_GAMES: RoomGame[] = ["nota", "infiltrado", "quiz", "voce-prefere", "limite", "mentira", "quem-sou-eu", ...EXTRA_GAMES];

export interface RoomPlayer {
  id: string;
  nickname: string;
  piece: PieceKind;
  accessory?: Accessory | null;
  joinedAt: number;
  ready: boolean;
  left: boolean;
}

export type RoomStatus = "lobby" | "playing" | "ended" | "closed";

export type RoomMatch = { game: "nota"; state: NotaState } | { game: "infiltrado"; state: InfiltradoState } | { game: "quiz"; state: QuizState } | { game: "voce-prefere"; state: PrefereState }
  | { game: "limite"; state: LimiteState }
  | { game: "mentira"; state: MentiraState }
  | { game: "quem-sou-eu"; state: QuemSalaState }
  | { game: ExtraGame; state: ExtraState };

export interface RoomState {
  code: string;
  game: RoomGame;
  status: RoomStatus;
  hostId: string;
  players: RoomPlayer[];
  config: { nota: NotaConfig; infiltrado: InfiltradoConfig; quiz: QuizConfig; prefere: PrefereConfig; limite: LimiteConfig; mentira: MentiraConfig; quem: QuemSalaConfig; extra?: Partial<Record<ExtraGame, ExtraConfig>> };
  themes: Record<RoomGame, string[]>;
  match: RoomMatch | null;
  /** Prazo da fase atual (epoch ms), controlado pelo servidor. */
  deadline: number | null;
  /** Perguntas que já saíram nas partidas desta sala, para a revanche não repetir. */
  seen?: Partial<Record<RoomGame | "impostores", string[]>>;
  /** Reações ao vivo (emojis que sobem na tela de todo mundo). Só as dos últimos segundos. */
  reactions?: RoomReaction[];
  /** Placar da noite: medalhas somadas partida a partida, e o que aconteceu em cada uma. */
  night?: RoomNight;
  /** Prenda sorteada para quem ficou em último na partida que acabou. */
  penalty?: { playerId: string; text: string; n: number } | null;
  /** Quem comanda pode desligar as prendas. Ausente = ligadas. */
  penaltiesOff?: boolean;
  /** Pacotes da turma que quem comanda trouxe do celular dele (tema "meu-..."). */
  custom?: Record<string, RoomCustomSet>;
  /** Melhores momentos para o Filme da noite. Não vão na visão da sala: só quem abre o filme busca. */
  moments?: FilmMoment[];
  /** Missões secretas em andamento: valem por baixo de qualquer jogo, até alguém encerrar. */
  missions?: MissionsState | null;
  /** Resultado das últimas missões, até começarem outras. */
  missionsResult?: MissionsResult | null;
  /** Bolsa da Resenha: também corre por baixo de qualquer jogo, até fecharem o pregão. */
  bolsa?: RoomBolsa | null;
  /** Pódio da última Bolsa, até abrirem outra. */
  bolsaResult?: RoomBolsaResult | null;
  /** Noite no automático: a sequência de jogos e em que ponto dela a sala está. */
  auto?: AutoNight | null;
  /** Figurinhas do Timinho criadas nesta sala. Durante a convocação elas ficam só na partida: uma cópia escaparia do veto. */
  baralho?: Baralho | null;
  /** Turma permanente em que o baralho está guardado (src/server/timinho.ts). */
  turma?: SalaTurma | null;
  /** Nome que quem comanda deu à sala (opcional). */
  name?: string;
}

/** A Bolsa fala de contas; a sala guarda qual participante é qual conta. */
export interface RoomBolsa {
  state: BolsaState;
  seats: Record<string, string>;
}
export interface RoomBolsaResult extends BolsaResult {
  /** Participante de cada conta (nulo: saiu da sala). */
  people: Record<string, string | null>;
}
/** No palpite, o alvo chega como participante da sala ou como o nome de quem ainda não veio. */
export type BolsaRoomAction = { type: "start" } | { type: "stop" } | { type: "tick" } | { type: "next" } | (Exclude<BolsaAction, { type: "create" }>) | { type: "create"; text: string; closesAt: number; target: { playerId?: string; name?: string } | null };

export interface RoomCustomSet {
  game: CustomGame;
  name: string;
  lines: string[];
}
const MAX_ROOM_CUSTOM = 10;

/** Que tipo de pacote da turma serve para cada jogo da sala (nada = o jogo não aceita). */
export function customGameFor(game: RoomGame, notaMode: NotaConfig["mode"]): CustomGame | null {
  if (game === "nota") return notaMode === "secreta" ? "nota-secreta" : "nota-avaliacao";
  const map: Partial<Record<RoomGame, CustomGame>> = { infiltrado: "infiltrado", "voce-prefere": "prefere", "quem-sou-eu": "quem", provavel: "provavel", "eu-nunca": "eu-nunca", complete: "complete", desenha: "mimica", sexo: "sexo" };
  return map[game] ?? null;
}

/** Junta os pacotes da turma ao conteúdo oficial. O filtro por tema escolhe o que entra. */
function withCustomPools(s: RoomState, pools: RoomPools): RoomPools {
  const sets = Object.entries(s.custom ?? {});
  if (sets.length === 0) return pools;
  const extra = sets.flatMap(([id, c]) => toChallenges({ id: id.replace(/^meu-/, ""), name: c.name, game: c.game, lines: c.lines, updatedAt: 0 }));
  const of = <G extends string>(g: G) => extra.filter((c) => c.game === g) as never[];
  return {
    ...pools,
    nota: [...pools.nota, ...of("nota")],
    infiltrado: [...pools.infiltrado, ...of("infiltrado")],
    prefere: [...pools.prefere, ...of("voce-prefere")],
    quem: [...pools.quem, ...of("quem-sou-eu")],
  };
}

export interface RoomReaction {
  n: number;
  by: string;
  e: string;
  at: number;
}
export interface RoomNight {
  scores: Record<string, number>;
  matches: { game: RoomGame; at: number; winners: string[]; last: string | null; line: string | null }[];
}
export const REACTIONS = ["😂", "🔥", "😱", "👏", "💀", "😍", "🤡", "🎉"] as const;
const REACTION_TTL_MS = 8_000;
/** Medalhas da noite por colocação na partida: 1º, 2º e 3º. */
export const NIGHT_MEDALS = [3, 2, 1];

export type NotaRoomAction =
  | { type: "begin-round" }
  | { type: "swap-prompt" }
  | { type: "answered" }
  | { type: "guess"; value: number }
  | { type: "close-guesses" }
  | { type: "show-score" }
  | { type: "next" };

export type InfiltradoRoomAction =
  | { type: "seen" }
  | { type: "next-hint-round" }
  | { type: "open-vote" }
  | { type: "vote"; targetId: string }
  | { type: "close-vote" }
  | { type: "last-guess"; guess: string }
  | { type: "skip-guess" }
  | { type: "next" };

export type QuizRoomAction = { type: "answer"; choice: number } | { type: "close" } | { type: "next" };
export type PrefereRoomAction = { type: "choose"; choice: "a" | "b" } | { type: "swap" } | { type: "reveal" } | { type: "next" };
export type LimiteRoomAction = { type: "guess"; value: number } | { type: "swap" } | { type: "reveal" } | { type: "next" };
export type QuemRoomAction =
  | { type: "write"; name: string }
  | { type: "fill-missing" }
  | { type: "pass" }
  | { type: "guess"; guess: string }
  | { type: "judge"; ok: boolean }
  | { type: "give-up" }
  | { type: "skip-turn" }
  | { type: "finish" };
export type MentiraRoomAction = { type: "seen" } | { type: "swap" } | { type: "start-telling" } | { type: "open-vote" } | { type: "choose"; choice: MentiraVote } | { type: "reveal" } | { type: "next" };

export type RoomAction =
  | { type: "set-ready"; ready: boolean }
  | { type: "set-game"; game: RoomGame }
  | {
      type: "configure";
      config?: Partial<Pick<NotaConfig, "mode" | "rounds" | "timerSec" | "tellerBonus" | "scoreAvaliacao" | "table">>;
      infiltrado?: Partial<InfiltradoConfig>;
      quiz?: Partial<QuizConfig>;
      prefere?: Partial<PrefereConfig>;
      limite?: Partial<LimiteConfig>;
      mentira?: Partial<MentiraConfig>;
      quem?: Partial<QuemSalaConfig>;
      /** Configuração do jogo extra selecionado (ver ./extra.ts). */
      extra?: ExtraConfig;
      themes?: string[];
    }
  | { type: "start" }
  | { type: "react"; emoji: string }
  | { type: "set-look"; piece?: PieceKind; accessory?: Accessory | null }
  | { type: "upload-custom"; set: { id: string; name: string; game: CustomGame; lines: string[] } }
  | { type: "reset-night" }
  | { type: "reroll-penalty" }
  | { type: "set-penalties"; on: boolean }
  | { type: "kick"; playerId: string }
  | { type: "transfer-host"; playerId: string }
  | { type: "claim-host" }
  | { type: "leave" }
  | { type: "time-up" }
  | { type: "back-to-lobby" }
  /** Revanche direta: volta ao lobby e começa de novo, com a mesma turma e a mesma configuração. */
  | { type: "rematch" }
  | { type: "rename"; name: string }
  | { type: "missions"; action: MissionAction }
  | { type: "bolsa"; action: BolsaRoomAction }
  | { type: "auto"; action: AutoAction }
  /** Figurinhas do Timinho: a pessoa retratada apaga a dela a qualquer hora; quem comanda pode recomeçar o baralho. */
  | { type: "baralho"; op: "apagar"; id: string }
  | { type: "baralho"; op: "zerar" }
  | { type: "close" }
  | { type: "game"; action: NotaRoomAction | InfiltradoRoomAction | QuizRoomAction | PrefereRoomAction | LimiteRoomAction | MentiraRoomAction | QuemRoomAction | ExtraAction };

export interface RoomPools {
  nota: readonly NotaChallenge[];
  infiltrado: readonly InfiltradoChallenge[];
  quiz: readonly QuizChallenge[];
  prefere: readonly PrefereChallenge[];
  limite: readonly LimiteChallenge[];
  mentira: readonly MentiraChallenge[];
  quem: readonly QuemChallenge[];
}

export interface RoomCtx {
  now: number;
  rng: Rng;
  pools: RoomPools;
  /** Último sinal de cada participante (epoch ms), vindo da tabela de presença. */
  presence: Readonly<Record<string, number>>;
}

/* ---------- criação e entrada ---------- */

export function createRoomState(code: string, host: { id: string; nickname: string; piece: PieceKind; accessory?: Accessory | null }, now: number, themes: Record<RoomGame, string[]>): RoomState {
  return {
    code,
    game: "nota",
    status: "lobby",
    hostId: host.id,
    players: [{ ...host, joinedAt: now, ready: true, left: false }],
    config: { nota: { ...DEFAULT_NOTA_CONFIG }, infiltrado: { ...DEFAULT_INFILTRADO_CONFIG }, quiz: { ...DEFAULT_QUIZ_CONFIG }, prefere: { ...DEFAULT_PREFERE_CONFIG }, limite: { ...DEFAULT_LIMITE_CONFIG }, mentira: { ...DEFAULT_MENTIRA_CONFIG }, quem: { ...DEFAULT_QUEM_SALA_CONFIG }, extra: structuredClone(EXTRA_DEFAULT_CONFIG) },
    themes,
    match: null,
    deadline: null,
  };
}

export const activePlayers = (s: RoomState) => s.players.filter((p) => !p.left);
export const normalizeNickname = (raw: string) => raw.trim().replace(/\s+/g, " ");
export const minPlayersFor = (s: Pick<RoomState, "game" | "config">) =>
  s.game === "nota" ? MIN_PLAYERS[s.config.nota.mode] : s.game === "quiz" ? QUIZ_MIN : s.game === "voce-prefere" ? PREFERE_MIN : s.game === "limite" ? LIMITE_MIN : s.game === "mentira" ? MENTIRA_MIN : s.game === "quem-sou-eu" ? QUEM_SALA_MIN : isExtraGame(s.game) ? EXTRA[s.game].min : INFILTRADO_MIN;

/** Salas criadas antes de um jogo existir não têm a configuração dele. */
export const withDefaults = (s: RoomState): RoomState =>
  s.config.quiz && s.config.prefere && s.config.limite && s.config.mentira && s.themes.quiz && s.themes["voce-prefere"] && s.themes.limite && s.themes.mentira && s.config.quem && s.themes["quem-sou-eu"] && EXTRA_GAMES.every((g) => s.config.extra?.[g] && s.themes[g])
    ? s
    : {
        ...s,
        config: {
          ...s.config,
          quiz: s.config.quiz ?? { ...DEFAULT_QUIZ_CONFIG },
          prefere: s.config.prefere ?? { ...DEFAULT_PREFERE_CONFIG },
          limite: s.config.limite ?? { ...DEFAULT_LIMITE_CONFIG },
          mentira: s.config.mentira ?? { ...DEFAULT_MENTIRA_CONFIG },
          quem: s.config.quem ?? { ...DEFAULT_QUEM_SALA_CONFIG },
          extra: Object.fromEntries(EXTRA_GAMES.map((g) => [g, s.config.extra?.[g] ?? { ...EXTRA_DEFAULT_CONFIG[g] }])),
        },
        themes: { ...s.themes, quiz: s.themes.quiz ?? [], "voce-prefere": s.themes["voce-prefere"] ?? [], limite: s.themes.limite ?? [], mentira: s.themes.mentira ?? [], "quem-sou-eu": s.themes["quem-sou-eu"] ?? [], ...Object.fromEntries(EXTRA_GAMES.map((g) => [g, s.themes[g] ?? [...EXTRA_DEFAULT_THEMES[g]]])) },
      };

/** Máximo de pessoas: o da sala, ou menos se o jogo escolhido tiver esse ajuste (`maxPlayers`). */
export function roomCap(s: Pick<RoomState, "game" | "config">): number {
  const max = isExtraGame(s.game) ? Number(s.config.extra?.[s.game]?.maxPlayers) : NaN;
  return Number.isInteger(max) && max >= 2 ? Math.min(MAX_ROOM_PLAYERS, max) : MAX_ROOM_PLAYERS;
}

/** Entrada de alguém novo, a qualquer hora: no meio de uma partida, assiste e joga a próxima. Reentrada (mesmo token) usa `rejoinRoom`. */
export function joinRoom(s: RoomState, p: { id: string; nickname: string; piece: PieceKind; accessory?: Accessory | null }, now: number, rng: Rng = Math.random): RoomState {
  assertRule(s.status !== "closed", "closed", "Essa sala foi encerrada.");
  const nick = normalizeNickname(p.nickname);
  assertRule(nick.length >= 1 && nick.length <= 24, "nickname", "O apelido precisa ter de 1 a 24 letras.");
  const cap = roomCap(s);
  assertRule(activePlayers(s).length < cap, "full", `A sala está cheia (máximo de ${cap}).`);
  const same = activePlayers(s).find((x) => x.nickname.toLowerCase() === nick.toLowerCase());
  assertRule(!same, "nickname-taken", `Já tem alguém chamado ${same?.nickname} na sala. Escolha outro apelido.`);
  return withSeats(withMissions({ ...s, players: [...s.players, { id: p.id, nickname: nick, piece: p.piece, accessory: p.accessory ?? null, joinedAt: now, ready: false, left: false }] }, rng), now);
}

/** Quem entrou ganha missão; quem foi removido perde a dele. */
function withMissions(s: RoomState, rng: Rng): RoomState {
  if (!s.missions) return s;
  const missions = syncMissions(s.missions, activePlayers(s).map((p) => p.id), s.players.map((p) => p.id), rng);
  return missions === s.missions ? s : { ...s, missions };
}

/**
 * Dá conta na Bolsa a quem ainda não tem. Quem saiu e entrou de novo com o mesmo apelido volta
 * para a conta antiga: sair da sala não apaga dívida nem devolve o saldo do começo.
 */
function withSeats(s: RoomState, now: number): RoomState {
  if (!s.bolsa) return s;
  let { state, seats } = s.bolsa;
  const waiting = nextIsOpen(state);
  for (const p of activePlayers(s)) {
    if (seats[p.id]) continue;
    const taken = new Set(s.players.map((x) => seats[x.id]));
    const old = Object.keys(state.contas).find((c) => !taken.has(c) && state.contas[c]!.name.toLowerCase() === p.nickname.toLowerCase());
    seats = { ...seats, [p.id]: old ?? p.id };
    state = openConta(state, old ?? p.id, p.nickname, now);
    // Chegou antes de a próxima começar: também pode ser quem ganha.
    if (waiting) state = openNext(state, old ?? p.id, [old ?? p.id], now);
  }
  return seats === s.bolsa.seats ? s : { ...s, bolsa: { state, seats } };
}

/** Quem faz parte da partida. No Truco, conta também quem sobrou da mesa: a plateia dele tem tela e falas próprias. */
const matchPlayerIds = (s: RoomState) => (s.match ? [...s.match.state.players, ...((s.match.state as { audience?: Player[] }).audience ?? [])].map((p) => p.id) : []);

/** Chegou com a partida andando: assiste, manda reações e entra na próxima. */
export const isWatching = (s: RoomState, id: string) => s.status !== "lobby" && !!s.match && !matchPlayerIds(s).includes(id);

export function rejoinRoom(s: RoomState, playerId: string): RoomState {
  const p = s.players.find((x) => x.id === playerId);
  assertRule(p, "unknown", "Participante não encontrado nesta sala.");
  assertRule(s.status !== "closed", "closed", "Essa sala foi encerrada.");
  if (!p.left) return s;
  // Quem não faz parte da partida que está rolando volta como plateia.
  return { ...s, players: s.players.map((x) => (x.id === playerId ? { ...x, left: false } : x)) };
}

export const suggestPiece = (s: RoomState): PieceKind => {
  const used = activePlayers(s).map((p) => p.piece);
  return PIECE_KINDS.find((k) => !used.includes(k)) ?? PIECE_KINDS[activePlayers(s).length % PIECE_KINDS.length]!;
};

/* ---------- utilidades ---------- */

const isHost = (s: RoomState, id: string) => s.hostId === id;
const requireHost = (s: RoomState, id: string) => assertRule(isHost(s, id), "host-only", "Só quem comanda a sala pode fazer isso.");
const member = (s: RoomState, id: string) => {
  const p = s.players.find((x) => x.id === id && !x.left);
  assertRule(p, "not-member", "Você não está mais nesta sala.");
  return p;
};
const absentIds = (s: RoomState) => new Set(s.players.filter((p) => p.left).map((p) => p.id));

function nextHost(s: RoomState, exceptId: string, presence: RoomCtx["presence"], now: number) {
  const candidates = activePlayers(s).filter((p) => p.id !== exceptId);
  const online = candidates.filter((p) => now - (presence[p.id] ?? 0) < ONLINE_WINDOW_MS);
  // As telas de comando ficam dentro do jogo: quem está jogando assume antes de quem só assiste.
  const playing = (list: RoomPlayer[]) => list.find((p) => !isWatching(s, p.id));
  return (playing(online) ?? online[0] ?? playing(candidates) ?? candidates[0])?.id ?? null;
}

const matchPlayers = (s: RoomState): Player[] => activePlayers(s).map((p) => ({ id: p.id, name: p.nickname, piece: p.piece, ...(p.accessory ? { accessory: p.accessory } : {}) }));

/* ---------- Jogo da Nota em sala ---------- */

function notaDeadline(s: RoomState, m: NotaState, ctx: RoomCtx): number | null {
  if (!m.config.timerSec || m.config.mode !== "secreta") return null;
  return m.phase === "answer" || m.phase === "guess" ? ctx.now + m.config.timerSec * 1000 : null;
}

/** Fecha os palpites sozinho quando todos os presentes já chutaram. */
function notaAuto(s: RoomState, m: NotaState, ctx: RoomCtx): RoomState {
  if (m.phase === "guess" && Object.keys(m.guesses).length > 0) {
    const absent = absentIds(s);
    const pending = guessersOf(m).filter((id) => m.guesses[id] === undefined && !absent.has(id));
    if (pending.length === 0) return { ...s, match: { game: "nota", state: reduceNota(m, { type: "close-guesses", force: true }, ctx.pools.nota, ctx.rng) }, deadline: null };
  }
  return { ...s, match: { game: "nota", state: m } };
}

function applyNota(s: RoomState, m: NotaState, actorId: string, a: NotaRoomAction, ctx: RoomCtx): RoomState {
  const pool = ctx.pools.nota;
  const put = (state: NotaState, deadline: number | null = s.deadline): RoomState => ({ ...s, match: { game: "nota", state }, deadline });
  switch (a.type) {
    case "begin-round": {
      requireHost(s, actorId);
      let next = m;
      if (m.config.mode === "secreta") {
        // Em sala, quem pensa recebe a nota no próprio celular: as etapas de "passar o
        // celular" do modo compartilhado acontecem de uma vez aqui.
        next = reduceNota(next, { type: "open-private" }, pool, ctx.rng);
        next = reduceNota(next, { type: "peek", playerId: next.tellerId! }, pool, ctx.rng);
        next = reduceNota(next, { type: "confirm-private" }, pool, ctx.rng);
      } else next = reduceNota(next, { type: "open-guesses" }, pool, ctx.rng);
      return put(next, notaDeadline(s, next, ctx));
    }
    case "swap-prompt":
      requireHost(s, actorId);
      return put(reduceNota(m, { type: "swap-prompt" }, pool, ctx.rng));
    case "answered": {
      assertRule(actorId === m.tellerId || isHost(s, actorId), "forbidden", "Só quem pensa (ou quem comanda a sala) avança daqui.");
      const next = reduceNota(m, { type: "answered" }, pool, ctx.rng);
      return put(next, notaDeadline(s, next, ctx));
    }
    case "guess":
      // O jogador só registra o PRÓPRIO palpite: o id vem da credencial, não do corpo.
      return notaAuto(s, reduceNota(m, { type: "guess", playerId: actorId, value: a.value }, pool, ctx.rng), ctx);
    case "close-guesses":
      requireHost(s, actorId);
      return put(reduceNota(m, { type: "close-guesses", force: true }, pool, ctx.rng), null);
    case "show-score":
      requireHost(s, actorId);
      return put(reduceNota(m, { type: "show-score" }, pool, ctx.rng));
    case "next": {
      requireHost(s, actorId);
      const next = reduceNota(m, { type: "next" }, pool, ctx.rng);
      return { ...put(next, null), status: next.phase === "end" ? "ended" : "playing" };
    }
  }
}

function notaTimeUp(s: RoomState, m: NotaState, ctx: RoomCtx): RoomState {
  if (m.phase === "answer") {
    const next = reduceNota(m, { type: "answered" }, ctx.pools.nota, ctx.rng);
    return { ...s, match: { game: "nota", state: next }, deadline: notaDeadline(s, next, ctx) };
  }
  if (m.phase === "guess" && Object.keys(m.guesses).length > 0) return { ...s, match: { game: "nota", state: reduceNota(m, { type: "close-guesses", force: true }, ctx.pools.nota, ctx.rng) }, deadline: null };
  return { ...s, deadline: null };
}

/* ---------- Infiltrado em sala ---------- */

/** Avança sozinho: todos os presentes viram a palavra → dicas; todos votaram → apuração. */
function infiltradoAuto(s: RoomState, m: InfiltradoState, ctx: RoomCtx): RoomState {
  const pool = ctx.pools.infiltrado;
  const absent = absentIds(s);
  let next = m;
  if (next.phase === "distribute") {
    // Quem saiu não trava a distribuição.
    for (const id of absent) if (next.players.some((p) => p.id === id) && !next.seen.includes(id)) next = reduceInfiltrado(next, { type: "seen", playerId: id }, pool, ctx.rng);
    if (next.seen.length === next.players.length) next = reduceInfiltrado(next, { type: "start-hints" }, pool, ctx.rng);
  }
  if (next.phase === "vote" && Object.keys(next.votes).length > 0) {
    const pending = next.players.filter((p) => next.votes[p.id] === undefined && !absent.has(p.id));
    if (pending.length === 0) next = reduceInfiltrado(next, { type: "close-vote", force: true }, pool, ctx.rng);
  }
  // O infiltrado pego saiu da sala: perde o chute final e a rodada segue.
  if (next.phase === "last-guess" && absent.has(next.impostorId)) next = reduceInfiltrado(next, { type: "skip-guess" }, pool, ctx.rng);
  return { ...s, match: { game: "infiltrado", state: next } };
}

function applyInfiltrado(s: RoomState, m: InfiltradoState, actorId: string, a: InfiltradoRoomAction, ctx: RoomCtx): RoomState {
  const pool = ctx.pools.infiltrado;
  switch (a.type) {
    case "seen":
      return infiltradoAuto(s, reduceInfiltrado(m, { type: "seen", playerId: actorId }, pool, ctx.rng), ctx);
    case "next-hint-round":
      requireHost(s, actorId);
      return { ...s, match: { game: "infiltrado", state: reduceInfiltrado(m, { type: "next-hint-round" }, pool, ctx.rng) } };
    case "open-vote":
      requireHost(s, actorId);
      return { ...s, match: { game: "infiltrado", state: reduceInfiltrado(m, { type: "open-vote" }, pool, ctx.rng) } };
    case "vote":
      // Cada um vota por si: o eleitor é quem está autenticado.
      return infiltradoAuto(s, reduceInfiltrado(m, { type: "vote", voterId: actorId, targetId: a.targetId }, pool, ctx.rng), ctx);
    case "close-vote":
      requireHost(s, actorId);
      return infiltradoAuto(s, reduceInfiltrado(m, { type: "close-vote", force: true }, pool, ctx.rng), ctx);
    case "last-guess":
      // Só o próprio infiltrado chuta: quem chuta é quem está autenticado.
      return infiltradoAuto(s, reduceInfiltrado(m, { type: "last-guess", playerId: actorId, guess: a.guess }, pool, ctx.rng), ctx);
    case "skip-guess":
      // Quem comanda pode destravar se o infiltrado sumir ou demorar demais.
      requireHost(s, actorId);
      return infiltradoAuto(s, reduceInfiltrado(m, { type: "skip-guess" }, pool, ctx.rng), ctx);
    case "next": {
      requireHost(s, actorId);
      const next = reduceInfiltrado(m, { type: "next" }, pool, ctx.rng);
      return infiltradoAuto({ ...s, status: next.phase === "end" ? "ended" : "playing" }, next, ctx);
    }
  }
}

/* ---------- Quiz Relâmpago em sala ---------- */

/** O prazo inclui a folga de rede: quem tocou no último segundo não perde a resposta. */
const quizDeadline = (m: QuizState) => (m.phase === "question" ? m.startedAt + quizLimitMs(m.config) + QUIZ_GRACE_MS : null);

/** Fecha a pergunta quando todos os presentes já responderam. */
function quizAuto(s: RoomState, m: QuizState, ctx: RoomCtx): RoomState {
  let next = m;
  if (next.phase === "question") {
    const absent = absentIds(s);
    const pending = next.players.filter((p) => next.answers[p.id] === undefined && !absent.has(p.id));
    if (pending.length === 0) next = reduceQuiz(next, { type: "close" }, ctx.pools.quiz, ctx.rng);
  }
  return { ...s, match: { game: "quiz", state: next }, deadline: quizDeadline(next) };
}

function applyQuiz(s: RoomState, m: QuizState, actorId: string, a: QuizRoomAction, ctx: RoomCtx): RoomState {
  const pool = ctx.pools.quiz;
  switch (a.type) {
    case "answer":
      // O instante da resposta é o do servidor; o cliente não informa tempo.
      return quizAuto(s, reduceQuiz(m, { type: "answer", playerId: actorId, choice: a.choice, at: ctx.now }, pool, ctx.rng), ctx);
    case "close":
      requireHost(s, actorId);
      return quizAuto(s, reduceQuiz(m, { type: "close" }, pool, ctx.rng), ctx);
    case "next": {
      requireHost(s, actorId);
      const next = reduceQuiz(m, { type: "next", at: ctx.now }, pool, ctx.rng);
      return quizAuto({ ...s, status: next.phase === "end" ? "ended" : "playing" }, next, ctx);
    }
  }
}

/* ---------- Você Prefere? em sala ---------- */

/** Em sala cada um escolhe no próprio celular: a votação abre junto com o dilema. */
const preferOpen = (m: PrefereState, ctx: RoomCtx) => (m.phase === "question" ? reducePrefere(m, { type: "open-vote" }, ctx.pools.prefere, ctx.rng) : m);

/** Revela sozinho quando todos os presentes já escolheram. */
function prefereAuto(s: RoomState, m: PrefereState, ctx: RoomCtx): RoomState {
  let next = preferOpen(m, ctx);
  if (next.phase === "vote" && Object.keys(next.votes).length > 0) {
    const absent = absentIds(s);
    const pending = next.players.filter((p) => next.votes[p.id] === undefined && !absent.has(p.id));
    if (pending.length === 0) next = reducePrefere(next, { type: "reveal", force: true }, ctx.pools.prefere, ctx.rng);
  }
  return { ...s, match: { game: "voce-prefere", state: next } };
}

function applyPrefere(s: RoomState, m: PrefereState, actorId: string, a: PrefereRoomAction, ctx: RoomCtx): RoomState {
  const pool = ctx.pools.prefere;
  switch (a.type) {
    case "choose":
      // Cada um escolhe por si: quem vota é quem está autenticado. Dá para mudar até revelar.
      return prefereAuto(s, reducePrefere(m, { type: "vote", playerId: actorId, choice: a.choice }, pool, ctx.rng), ctx);
    case "swap":
      requireHost(s, actorId);
      return prefereAuto(s, reducePrefere(m, { type: "swap" }, pool, ctx.rng), ctx);
    case "reveal":
      requireHost(s, actorId);
      return prefereAuto(s, reducePrefere(m, { type: "reveal", force: true }, pool, ctx.rng), ctx);
    case "next": {
      requireHost(s, actorId);
      const next = reducePrefere(m, { type: "next" }, pool, ctx.rng);
      return prefereAuto({ ...s, status: next.phase === "end" ? "ended" : "playing" }, next, ctx);
    }
  }
}

/* ---------- Jogo do Limite em sala ---------- */

/** Revela sozinho quando todos os presentes já chutaram. */
/** Guarda o que a próxima partida da sala precisa lembrar: perguntas do Limite e infiltrados recentes. */
function rememberSeen(s: RoomState): RoomState["seen"] {
  if (s.match?.game === "limite") return { ...s.seen, limite: s.match.state.used.slice(-500) };
  // Infiltrado: lembra quem já foi infiltrado, para a revanche não repetir sempre as mesmas pessoas.
  if (s.match?.game === "infiltrado") return { ...s.seen, impostores: (s.match.state.recentImpostors ?? []).slice(-24) };
  // Respostas Sem Perguntas: a revanche não repete as perguntas recentes da turma.
  if (s.match?.game === "respostas") return { ...s.seen, respostas: ((s.match.state as ExtraState & { used?: string[] }).used ?? []).slice(-300) };
  return s.seen;
}

function limiteAuto(s: RoomState, m: LimiteState, ctx: RoomCtx): RoomState {
  let next = m;
  if (next.phase === "guess" && Object.keys(next.guesses).length > 0) {
    const absent = absentIds(s);
    const pending = next.players.filter((p) => next.guesses[p.id] === undefined && !absent.has(p.id));
    if (pending.length === 0) next = reduceLimite(next, { type: "reveal", force: true }, ctx.pools.limite, ctx.rng);
  }
  return { ...s, match: { game: "limite", state: next } };
}

function applyLimite(s: RoomState, m: LimiteState, actorId: string, a: LimiteRoomAction, ctx: RoomCtx): RoomState {
  // Trocar e passar a pergunta respeitam os temas escolhidos no lobby.
  const themes = s.themes.limite;
  const inThemes = ctx.pools.limite.filter((c) => themes.includes(c.theme));
  const pool = inThemes.length > 0 ? inThemes : ctx.pools.limite;
  switch (a.type) {
    case "guess":
      // Cada um chuta por si: quem chuta é quem está autenticado. Dá para mudar até revelar.
      return limiteAuto(s, reduceLimite(m, { type: "guess", playerId: actorId, value: a.value }, pool, ctx.rng), ctx);
    case "swap":
      requireHost(s, actorId);
      return limiteAuto(s, reduceLimite(m, { type: "swap" }, pool, ctx.rng), ctx);
    case "reveal":
      requireHost(s, actorId);
      return limiteAuto(s, reduceLimite(m, { type: "reveal", force: true }, pool, ctx.rng), ctx);
    case "next": {
      requireHost(s, actorId);
      const next = reduceLimite(m, { type: "next" }, pool, ctx.rng);
      return limiteAuto({ ...s, status: next.phase === "end" ? "ended" : "playing" }, next, ctx);
    }
  }
}

/* ---------- Mentira Sincera em sala ---------- */

/** Revela sozinho quando todos os presentes (menos quem conta) já votaram. */
function mentiraAuto(s: RoomState, m: MentiraState, ctx: RoomCtx): RoomState {
  let next = m;
  const absent = absentIds(s);
  // Quem conta saiu antes de ver a missão: a vez passa para a frente, sem pontos.
  if ((next.phase === "secret" || next.phase === "tell") && absent.has(next.tellerId)) {
    next = { ...next, phase: "reveal", gained: {} };
  }
  if (next.phase === "vote" && Object.keys(next.votes).length > 0) {
    const pending = votersOf(next).filter((p) => next.votes[p.id] === undefined && !absent.has(p.id));
    if (pending.length === 0) next = reduceMentira(next, { type: "reveal", force: true }, ctx.pools.mentira, ctx.rng);
  }
  return { ...s, match: { game: "mentira", state: next } };
}

function applyMentira(s: RoomState, m: MentiraState, actorId: string, a: MentiraRoomAction, ctx: RoomCtx): RoomState {
  const pool = ctx.pools.mentira;
  const tellerOrHost = () => assertRule(actorId === m.tellerId || isHost(s, actorId), "forbidden", "Só quem conta (ou quem comanda a sala) avança daqui.");
  switch (a.type) {
    case "seen":
      return mentiraAuto(s, reduceMentira(m, { type: "seen", playerId: actorId }, pool, ctx.rng), ctx);
    case "swap":
      // Só quem conta troca: é quem sabe se tem uma história para aquela pergunta.
      assertRule(actorId === m.tellerId, "forbidden", "Só quem conta a história pode trocar a pergunta.");
      return mentiraAuto(s, reduceMentira(m, { type: "swap" }, pool, ctx.rng), ctx);
    case "start-telling":
      assertRule(actorId === m.tellerId, "forbidden", "Quem conta a história começa quando estiver pronto.");
      return mentiraAuto(s, reduceMentira(m, { type: "start-telling" }, pool, ctx.rng), ctx);
    case "open-vote":
      tellerOrHost();
      return mentiraAuto(s, reduceMentira(m, { type: "open-vote" }, pool, ctx.rng), ctx);
    case "choose":
      // Cada um vota por si: o eleitor é quem está autenticado. Dá para mudar até revelar.
      return mentiraAuto(s, reduceMentira(m, { type: "vote", playerId: actorId, choice: a.choice }, pool, ctx.rng), ctx);
    case "reveal":
      requireHost(s, actorId);
      return mentiraAuto(s, reduceMentira(m, { type: "reveal", force: true }, pool, ctx.rng), ctx);
    case "next": {
      requireHost(s, actorId);
      const next = reduceMentira(m, { type: "next" }, pool, ctx.rng);
      return mentiraAuto({ ...s, status: next.phase === "end" ? "ended" : "playing" }, next, ctx);
    }
  }
}

/* ---------- Quem Sou Eu? em sala ---------- */

/** Ninguém trava a roda: quem sumiu na vez perde a vez, e quem sumiu sem escrever ganha personagem do app. */
function quemAuto(s: RoomState, m: QuemSalaState, ctx: RoomCtx): RoomState {
  const absent = absentIds(s);
  let next = m;
  if (next.phase === "write") {
    const waiting = next.players.filter((p) => !next.identities[next.writerFor[p.id] ?? ""]).map((p) => p.id);
    if (waiting.length > 0 && waiting.every((id) => absent.has(id))) next = reduceQuemSala(next, { type: "fill-missing" }, ctx.pools.quem, ctx.rng);
  }
  for (let i = 0; i < next.order.length && next.phase === "play" && next.turnId && absent.has(next.turnId); i++) {
    const before = next.turnId;
    next = reduceQuemSala(next, { type: "skip-turn" }, ctx.pools.quem, ctx.rng);
    if (next.turnId === before) break;
  }
  return { ...s, status: next.phase === "end" ? "ended" : s.status, match: { game: "quem-sou-eu", state: next } };
}

function applyQuem(s: RoomState, m: QuemSalaState, actorId: string, a: QuemRoomAction, ctx: RoomCtx): RoomState {
  const themes = s.themes["quem-sou-eu"];
  const inThemes = ctx.pools.quem.filter((c) => themes.includes(c.theme));
  const pool = inThemes.length > 0 ? inThemes : ctx.pools.quem;
  const run = (act: Parameters<typeof reduceQuemSala>[1]) => quemAuto(s, reduceQuemSala(m, act, pool, ctx.rng), ctx);
  switch (a.type) {
    // Quem escreve, passa, chuta, julga ou desiste é sempre quem está autenticado.
    case "write":
      return run({ type: "write", playerId: actorId, name: a.name });
    case "pass":
      return run({ type: "pass", playerId: actorId });
    case "guess":
      return run({ type: "guess", playerId: actorId, guess: a.guess });
    case "judge":
      return run({ type: "judge", judgeId: actorId, ok: a.ok });
    case "give-up":
      return run({ type: "give-up", playerId: actorId });
    case "fill-missing":
    case "skip-turn":
    case "finish":
      requireHost(s, actorId);
      return run({ type: a.type });
  }
}

/* ---------- Jogos extras (./extra.ts) ---------- */

function extraCtx(s: RoomState, actorId: string, ctx: RoomCtx): ExtraCtx {
  const game = (s.match?.game ?? s.game) as RoomGame;
  const want = customGameFor(game, s.config.nota.mode);
  const custom = Object.entries(s.custom ?? {})
    .filter(([, c]) => c.game === want)
    .flatMap(([id, c]) => toPrompts({ id: id.replace(/^meu-/, ""), lines: c.lines }));
  const online = new Set(activePlayers(s).filter((p) => p.id === actorId || ctx.now - (ctx.presence[p.id] ?? 0) < ONLINE_WINDOW_MS).map((p) => p.id));
  const seen = isExtraGame(game) ? (s.seen?.[game] ?? []) : [];
  return { rng: ctx.rng, now: ctx.now, actorId, isHost: isHost(s, actorId), absent: absentIds(s), themes: s.themes[game] ?? [], custom, online, seen, baralho: s.baralho ?? null };
}

function extraAuto(s: RoomState, game: ExtraGame, m: ExtraState, c: ExtraCtx): RoomState {
  const def = EXTRA[game];
  const next = def.auto(m, c);
  const ended = def.ended(next);
  return { ...s, status: ended ? "ended" : "playing", match: { game, state: next }, deadline: ended ? null : (def.deadline?.(next) ?? null) };
}

/* ---------- regras gerais ---------- */

function afterLeave(s: RoomState, ctx: RoomCtx): RoomState {
  if (!s.match) return s;
  if (s.match.game === "nota") return notaAuto(s, s.match.state, ctx);
  if (s.match.game === "quiz") return quizAuto(s, s.match.state, ctx);
  if (s.match.game === "voce-prefere") return prefereAuto(s, s.match.state, ctx);
  if (s.match.game === "limite") return limiteAuto(s, s.match.state, ctx);
  if (s.match.game === "mentira") return mentiraAuto(s, s.match.state, ctx);
  if (s.match.game === "quem-sou-eu") return quemAuto(s, s.match.state, ctx);
  if (isExtraGame(s.match.game)) return extraAuto(s, s.match.game, s.match.state as ExtraState, extraCtx(s, s.hostId, ctx));
  return infiltradoAuto(s, s.match.state as InfiltradoState, ctx);
}

/* ---------- figurinhas do Timinho ---------- */

const timinhoDe = (s: RoomState) => (s.match?.game === "timinho" ? (s.match.state as TiminhoState) : null);

/** Ligação da sala com uma turma permanente: qual é, quem é quem e o que já foi guardado lá. */
export interface SalaTurma {
  id: string;
  nome: string;
  /** Participante da sala → pessoa da turma. */
  pessoas: Record<string, string>;
  guardadas: string[];
}
/** O baralho mora num lugar só: na partida do Timinho, enquanto ela roda, ou na sala. */
export const baralhoDaSala = (s: RoomState): Baralho | null => timinhoDe(s)?.baralho ?? s.baralho ?? null;
export const comBaralho = (s: RoomState, baralho: Baralho): RoomState =>
  timinhoDe(s) ? { ...s, match: { ...s.match!, state: { ...timinhoDe(s)!, baralho } } as unknown as RoomState["match"] } : { ...s, baralho };
/** Apagada na turma, some também daqui, seja qual for a fase. */
export function esquecerFigurinhas(s: RoomState, ids: readonly string[], ctx: Pick<RoomCtx, "now" | "rng">): RoomState {
  const b = baralhoDaSala(s);
  const vivas = b?.figurinhas.filter((f) => ids.includes(f.id)) ?? [];
  if (!b || vivas.length === 0) return s;
  const partida = timinhoDe(s);
  if (!partida) return { ...s, baralho: { ...b, figurinhas: b.figurinhas.filter((f) => !ids.includes(f.id)) } };
  const state = vivas.reduce((x, f) => vetarNoTiminho(x, { playerId: f.amigo, id: f.id }, { ...ctx, absent: absentIds(s) }), partida);
  return { ...s, match: { ...s.match!, state } as RoomState["match"], deadline: state.deadline ?? null };
}

function applyBaralho(s: RoomState, actorId: string, a: Extract<RoomAction, { type: "baralho" }>, ctx: RoomCtx): RoomState {
  const partida = timinhoDe(s);
  if (a.op === "zerar") {
    requireHost(s, actorId);
    assertRule(s.status === "lobby", "phase", "Dá para começar outro baralho só no lobby.");
    // Na turma, as figurinhas continuam guardadas.
    return { ...s, baralho: null, turma: null };
  }
  const baralho = partida?.baralho ?? s.baralho;
  assertRule(baralho, "gone", "Essa figurinha não está mais no baralho.");
  // Quem já saiu da sala não consegue apagar: pede para quem comanda.
  const dono = baralho.figurinhas.find((f) => f.id === a.id)?.amigo;
  // Com a turma permanente, quem nunca esteve nesta sala apaga as suas pela página da turma.
  const passouAqui = !s.turma || s.players.some((p) => p.id === dono);
  const porAusente = isHost(s, actorId) && !!dono && passouAqui && !activePlayers(s).some((p) => p.id === dono);
  if (!partida) return { ...s, baralho: apagar(baralho, { id: a.id, playerId: actorId, porAusente }) };
  const c = extraCtx(s, actorId, ctx);
  return extraAuto(s, "timinho", vetarNoTiminho(partida, { playerId: actorId, id: a.id, porAusente }, c), c);
}

/* ---------- missões secretas ---------- */

function applyMissions(s: RoomState, actorId: string, a: MissionAction, ctx: RoomCtx): RoomState {
  const active = activePlayers(s).map((p) => p.id);
  if (a.type === "start") {
    requireHost(s, actorId);
    assertRule(!s.missions, "running", "As missões já estão valendo.");
    return { ...s, missions: createMissions(active, ctx.rng), missionsResult: null };
  }
  assertRule(s.missions, "off", "As missões não estão valendo.");
  if (a.type === "stop") {
    requireHost(s, actorId);
    const missionsResult = finishMissions(s.missions, ctx.now);
    // O pódio das missões também vale medalha no placar da noite.
    const night: RoomNight = { scores: { ...(s.night?.scores ?? {}) }, matches: s.night?.matches ?? [] };
    const places = [...new Set(Object.values(missionsResult.scores))].filter((v) => v > 0).sort((x, y) => y - x);
    for (const p of s.players) {
      const medal = NIGHT_MEDALS[places.indexOf(missionsResult.scores[p.id] ?? 0)] ?? 0;
      if (medal) night.scores[p.id] = (night.scores[p.id] ?? 0) + medal;
    }
    return { ...s, missions: null, missionsResult, night, moments: addMoments(s.moments ?? [], missionsFilm(s)) };
  }
  return { ...s, missions: reduceMissions(s.missions, actorId, a, active, ctx.now, ctx.rng) };
}

const missionsFilm = (s: RoomState): FilmMoment[] =>
  missionMoments(s.missions?.feed ?? [], (id) => {
    const p = s.players.find((x) => x.id === id);
    return p ? { name: p.nickname, piece: p.piece, accessory: p.accessory ?? null } : null;
  });

/** Tudo que pode entrar no Filme da noite agora, contando as missões que ainda estão valendo. */
export const filmMoments = (s: RoomState): FilmMoment[] => addMoments(s.moments ?? [], missionsFilm(s)).sort((a, b) => a.at - b.at);

/* ---------- Bolsa da Resenha ---------- */

function bolsaCtx(s: RoomState, b: RoomBolsa, ctx: RoomCtx): BolsaCtx {
  return { now: ctx.now, rng: ctx.rng, present: activePlayers(s).flatMap((p) => b.seats[p.id] ?? []), micos: PENALTIES };
}

/** Prazos vencidos valem antes de qualquer ação, mesmo que nenhum celular tenha avisado. */
function withBolsaClock(s: RoomState, ctx: RoomCtx): RoomState {
  if (!s.bolsa || s.status === "closed") return s;
  const state = syncBolsa(s.bolsa.state, bolsaCtx(s, s.bolsa, ctx));
  return state === s.bolsa.state ? s : { ...s, bolsa: { ...s.bolsa, state } };
}

/** O jogo que vem aí, se der para apostar em quem ganha: precisa ter placar. */
function nextGame(s: RoomState): RoomGame | null {
  const a = autoRunning(s.auto) ? s.auto : null;
  const game = a ? (s.status === "lobby" && (a.stage === "review" || a.stage === "intro") ? a.steps[a.i]?.game : s.status === "ended" && a.stage === "result" ? a.steps[a.i + 1]?.game : undefined) : s.status === "lobby" ? s.game : undefined;
  return game && hasScore(s, game) ? game : null;
}
function hasScore(s: RoomState, game: RoomGame): boolean {
  if (game === "telefone") return false;
  // No automático, o Jogo da Nota é sempre o modo com pontos.
  if (game === "nota") return autoRunning(s.auto) || s.config.nota.mode === "secreta" || s.config.nota.scoreAvaliacao;
  if (game === "voce-prefere") return s.config.prefere.scoreMajority;
  if (game === "timinho") return s.config.extra?.timinho?.modo === "copa";
  if (game === "dj") return (s.config.extra?.dj as { mode?: string } | undefined)?.mode !== "festa";
  return true;
}

/** "Quem ganha a próxima?" acompanha a partida: tranca no começo, resolve no placar e devolve se ela for abandonada. */
function withNextBets(before: RoomState, s: RoomState, now: number): RoomState {
  const b = s.bolsa;
  if (!b || before.status === s.status) return s;
  const contas = (ids: readonly string[]) => ids.flatMap((id) => b.seats[id] ?? []);
  const present = contas((s.match?.state.players ?? []).map((p) => p.id).filter((id) => s.players.some((p) => p.id === id && !p.left)));
  let state = b.state;
  if (s.status === "playing") state = lockNext(state, hasScore(s, s.match!.game) ? present : [], now);
  else if (before.status === "playing") state = settleNext(state, s.status === "ended" ? contas(s.night?.matches.at(-1)?.winners ?? []) : [], present, now);
  return state === b.state ? s : { ...s, bolsa: { ...b, state } };
}

/** Participante atual de cada conta. */
const seatOwners = (s: RoomState, b: RoomBolsa): Record<string, string | null> => {
  const owner = Object.fromEntries(s.players.map((p) => [b.seats[p.id], p.id]));
  return Object.fromEntries(Object.keys(b.state.contas).map((c) => [c, owner[c] ?? null]));
};

function applyBolsa(s: RoomState, actorId: string, a: Exclude<BolsaRoomAction, { type: "tick" }>, ctx: RoomCtx): RoomState {
  if (a.type === "start") {
    requireHost(s, actorId);
    assertRule(!s.bolsa, "running", "A Bolsa já está aberta.");
    assertRule(activePlayers(s).length >= BOLSA_MIN, "players", `A Bolsa precisa de pelo menos ${BOLSA_MIN} pessoas na sala.`);
    return withSeats({ ...s, bolsa: { state: createBolsa(), seats: {} }, bolsaResult: null }, ctx.now);
  }
  const b = s.bolsa;
  assertRule(b, "off", "A Bolsa está fechada.");
  if (a.type === "stop") {
    requireHost(s, actorId);
    const result = finishBolsa(b.state, ctx.now);
    const people = seatOwners(s, b);
    // Como nas missões, o pódio vale medalha. Só para quem terminou melhor do que começou.
    const night: RoomNight = { scores: { ...(s.night?.scores ?? {}) }, matches: s.night?.matches ?? [] };
    const places = [...new Set(result.rows.map((r) => r.balance))].filter((v) => v > BOLSA_START);
    for (const r of result.rows) {
      const medal = NIGHT_MEDALS[places.indexOf(r.balance)] ?? 0;
      const id = people[r.conta];
      if (medal && id) night.scores[id] = (night.scores[id] ?? 0) + medal;
    }
    return { ...s, bolsa: null, bolsaResult: { ...result, people }, night };
  }
  if (a.type === "next") {
    assertRule(nextGame(s), "next", "Agora não dá para apostar na próxima partida.");
    const state = openNext(b.state, b.seats[actorId] ?? "", activePlayers(s).flatMap((p) => b.seats[p.id] ?? []), ctx.now);
    return state === b.state ? s : { ...s, bolsa: { ...b, state } };
  }
  let action: BolsaAction;
  if (a.type === "create") {
    const conta = a.target?.playerId ? b.seats[a.target.playerId] : undefined;
    assertRule(!a.target?.playerId || (conta && activePlayers(s).some((p) => p.id === a.target!.playerId)), "target", "Essa pessoa não está na sala.");
    action = { ...a, target: conta ? { conta } : a.target?.name ? { name: a.target.name } : null };
  } else action = a;
  const state = reduceBolsa(b.state, b.seats[actorId] ?? "", action, bolsaCtx(s, b, ctx));
  return state === b.state ? s : { ...s, bolsa: { ...b, state } };
}

/* ---------- noite no automático ---------- */

/** Noite em andamento (a que já acabou só fica guardada para o lobby mostrar o resultado). */
export const autoRunning = <A extends Pick<AutoNight, "stage">>(a: A | null | undefined): a is A => !!a && a.stage !== "over";

const toLobby = (s: RoomState): RoomState => ({ ...s, status: "lobby", match: null, deadline: null, seen: rememberSeen(s), baralho: baralhoDaSala(s), players: s.players.filter((p) => !p.left).map((p) => ({ ...p, ready: p.id === s.hostId })) });

/** Deixa a sala pronta para um jogo da sequência: jogo, rodadas e temas do clima escolhido. */
function setStep(s: RoomState, x: AutoStep, ctx: RoomCtx): RoomState {
  const g = x.game;
  const { rounds, extra } = roundsPatch(g, activePlayers(s).length, x.final);
  const config = { ...s.config };
  if (isExtraGame(g)) config.extra = { ...config.extra, [g]: EXTRA[g].config({ ...(config.extra?.[g] ?? EXTRA_DEFAULT_CONFIG[g]), ...extra }) };
  else if (rounds && g === "quiz") config.quiz = { ...config.quiz, questions: rounds };
  else if (rounds && g === "voce-prefere") config.prefere = { ...config.prefere, rounds };
  else if (rounds && g === "limite") config.limite = { ...config.limite, rounds };
  else if (rounds && g === "mentira") config.mentira = { ...config.mentira, turns: rounds };
  else if (rounds && g === "nota") config.nota = { ...config.nota, mode: "secreta", rounds };
  else if (rounds && g === "infiltrado") config.infiltrado = { ...config.infiltrado, rounds };
  const pool: readonly { theme: string }[] = g === "nota" ? ctx.pools.nota.filter((c) => c.kind === "secreta") : g === "infiltrado" ? ctx.pools.infiltrado : g === "quiz" ? ctx.pools.quiz : g === "voce-prefere" ? ctx.pools.prefere : g === "limite" ? ctx.pools.limite : g === "mentira" ? ctx.pools.mentira : [];
  const all = isExtraGame(g) ? EXTRA[g].themes : [...new Set(pool.map((c) => c.theme))];
  // Parte sempre do que a turma tinha marcado antes da noite começar.
  const chosen = (s.auto?.before?.themes[g] ?? s.themes[g]).filter((t) => all.includes(t) || t.startsWith("meu-"));
  return { ...s, game: g, config, themes: { ...s.themes, [g]: themesForMood(s.auto!.mood, chosen, all) } };
}

/** Fecha a noite: devolve as escolhas do lobby e, se chegou ao fim, guarda para mostrar o campeão. */
function endAuto(s: RoomState, finished: boolean): RoomState {
  const { before, ...a } = s.auto!;
  // Encerrar no meio de um jogo não troca o jogo que está na tela.
  const back = before && s.status !== "lobby" ? { ...before, game: s.game } : before;
  return { ...s, ...(back ?? {}), auto: finished ? { ...a, stage: "over", nextAt: null } : null };
}

/** Vai para a tela do próximo jogo (ou encerra, se o último já foi). */
function nextStep(raw: RoomState, ctx: RoomCtx, finale = false): RoomState {
  const s = raw.status === "lobby" ? raw : toLobby(raw);
  let a = s.auto!;
  if (finale && a.i + 1 < a.steps.length - 1) a = { ...a, steps: [...a.steps.slice(0, a.i + 1), a.steps.at(-1)!] };
  // Indo direto para a final de propósito, não entra jogo a mais por sobrar tempo.
  else a = { ...a, steps: refit(a, activePlayers(s).length, ctx.now, ctx.rng) };
  const x = a.steps[a.i + 1];
  if (!x) return endAuto({ ...s, auto: a }, true);
  return setStep({ ...s, auto: { ...a, i: a.i + 1, stage: "intro", nextAt: ctx.now + INTRO_MS } }, x, ctx);
}

/** Começa o jogo da vez. Se ele não servir para a turma que ficou, troca por outro que sirva. */
function beginStep(s: RoomState, base: RoomCtx): RoomState {
  let cur = s;
  for (let tries = 0; tries < 4; tries++) {
    const a = cur.auto!;
    const x = a.steps[a.i]!;
    const n = activePlayers(cur).length;
    if (n >= (AUTO_CATALOG[x.game]?.min ?? 99)) {
      try {
        // Refaz a preparação: alguém pode ter entrado ou saído durante a contagem.
        const ready = setStep(cur, x, base);
        return { ...reduceRoomInner({ ...ready, auto: { ...a, stage: "play", nextAt: null } }, s.hostId, { type: "start" }, base) };
      } catch (e) {
        if (!(e instanceof RuleError)) throw e;
      }
    }
    const other = pickGame(a.mood, n, a.steps.map((y) => y.game), base.rng, { finale: x.final });
    if (!other) break;
    cur = { ...cur, auto: { ...a, steps: a.steps.map((y, i) => (i === a.i ? other : y)) } };
  }
  throw new RuleError("players", "Não tem jogo para o número de pessoas de agora. Chame mais alguém para a sala.");
}

function applyAuto(s: RoomState, actorId: string, act: AutoAction, ctx: RoomCtx, base: RoomCtx): RoomState {
  const n = activePlayers(s).length;
  if (act.type === "plan") {
    requireHost(s, actorId);
    assertRule(s.status === "lobby" && (!autoRunning(s.auto) || s.auto.stage === "review"), "phase", "Termine o que está rolando antes de montar outra noite.");
    const steps = planNight(act.mood, act.minutes, n, ctx.rng);
    assertRule(steps.length > 1, "players", "Precisa de pelo menos 2 pessoas na sala para montar a noite.");
    const before = s.auto?.before ?? { game: s.game, config: s.config, themes: s.themes };
    return { ...s, auto: { mood: act.mood, minutes: act.minutes, steps, i: 0, stage: "review", nextAt: null, endsAt: null, before } };
  }
  const a = s.auto;
  assertRule(autoRunning(a), "off", "A noite no automático não está ligada.");
  if (act.type === "tick") {
    assertRule(a.nextAt !== null && ctx.now >= a.nextAt, "too-early", "Ainda não é hora.");
    if (ctx.now - a.nextAt > STALE_MS) return { ...s, auto: { ...a, nextAt: ctx.now + INTRO_MS } };
    if (a.stage === "result") return nextStep(s, ctx);
    try {
      return beginStep(s, base);
    } catch (e) {
      // Faltou gente: para e espera, em vez de insistir.
      if (e instanceof RuleError) return { ...s, auto: { ...a, nextAt: null } };
      throw e;
    }
  }
  requireHost(s, actorId);
  switch (act.type) {
    case "go":
      assertRule(a.stage !== "play", "phase", "O jogo já começou.");
      if (a.stage === "result") return nextStep(s, ctx);
      return beginStep(a.stage === "review" ? { ...s, auto: { ...a, endsAt: ctx.now + a.minutes * 60_000 } } : s, base);
    case "hold":
      assertRule(a.stage === "intro" || a.stage === "result", "phase", "Não tem contagem para segurar agora.");
      return { ...s, auto: { ...a, nextAt: act.on ? null : ctx.now + INTRO_MS / 2 } };
    case "skip":
      assertRule(a.stage !== "review", "phase", "A noite ainda não começou.");
      return nextStep(s, ctx);
    case "finale":
      assertRule(a.stage !== "review" && a.i < a.steps.length - 1, "phase", "A final já é agora.");
      return nextStep(s, ctx, true);
    case "swap": {
      const first = a.stage === "review" || a.stage === "intro" ? a.i : a.i + 1;
      const old = a.steps[act.index];
      assertRule(old && act.index >= first, "target", "Esse jogo já passou.");
      const other = pickGame(a.mood, n, a.steps.map((x) => x.game), ctx.rng, { finale: old.final, near: [a.steps[act.index - 1]?.game, a.steps[act.index + 1]?.game] });
      assertRule(other, "none", "Não sobrou outro jogo para essa turma.");
      const next = { ...s, auto: { ...a, steps: a.steps.map((x, i) => (i === act.index ? other : x)) } };
      if (a.stage !== "intro" || act.index !== a.i) return next;
      return setStep({ ...next, auto: { ...next.auto, nextAt: a.nextAt === null ? null : ctx.now + INTRO_MS } }, other, ctx);
    }
    case "stop":
      // No meio de um jogo ou no resultado, a turma termina o que está vendo; só não emenda mais.
      return endAuto(s, false);
  }
}

/* ---------- fim de partida: placar da noite e prenda ---------- */

/** Pontos da partida que acabou, quando o jogo tem placar (Telefone sem fio, por exemplo, não tem). */
function matchScores(s: RoomState): Record<string, number> | null {
  const sc = (s.match?.state as { scores?: Record<string, number> } | undefined)?.scores;
  if (!sc || !Object.values(sc).some((v) => v > 0)) return null;
  return sc;
}

function finishMatch(s: RoomState, ctx: RoomCtx): RoomState {
  if (!s.match) return s;
  const scores = matchScores(s);
  const present = s.match.state.players.map((p) => p.id).filter((id) => s.players.some((p) => p.id === id && !p.left));
  const night: RoomNight = { scores: { ...(s.night?.scores ?? {}) }, matches: [...(s.night?.matches ?? [])] };
  let winners: string[] = [];
  // A grande final da noite no automático vale o dobro: dá para virar o placar.
  const weight = s.auto?.stage === "play" && s.auto.steps[s.auto.i]?.final ? 2 : 1;
  let last: string | null = null;
  if (scores) {
    // Colocação com empate: quem empata divide a mesma medalha.
    const values = [...new Set(present.map((id) => scores[id] ?? 0))].sort((a, b) => b - a);
    present.forEach((id) => {
      const place = values.indexOf(scores[id] ?? 0);
      const medal = (NIGHT_MEDALS[place] ?? 0) * weight;
      if (medal > 0 && (scores[id] ?? 0) > 0) night.scores[id] = (night.scores[id] ?? 0) + medal;
    });
    winners = present.filter((id) => (scores[id] ?? 0) === values[0]);
    const min = Math.min(...present.map((id) => scores[id] ?? 0));
    const lows = present.filter((id) => (scores[id] ?? 0) === min);
    if (present.length >= 3 && lows.length < present.length) last = lows[Math.floor(ctx.rng() * lows.length)] ?? null;
  }
  const game = s.match.game as RoomGame;
  const line = isExtraGame(game) ? (EXTRA[game].highlight?.(s.match.state as ExtraState) ?? null) : null;
  night.matches = [...night.matches, { game, at: ctx.now, winners, last, line }].slice(-30);
  const penalty = !s.penaltiesOff && last ? { playerId: last, text: PENALTIES[Math.floor(ctx.rng() * PENALTIES.length)]!, n: (s.penalty?.n ?? 0) + 1 } : null;
  return { ...s, night, penalty };
}

export function reduceRoom(before: RoomState, actorId: string, a: RoomAction, ctx: RoomCtx): RoomState {
  const raw = withBolsaClock(before, ctx);
  if (a.type === "bolsa" && a.action.type === "tick") {
    member(raw, actorId);
    assertRule(raw !== before, "too-early", "Ainda não é hora.");
    return raw;
  }
  let next = withMissions(reduceRoomInner(raw, actorId, a, ctx), ctx.rng);
  const fresh = next.match === raw.match ? [] : momentsBetween(raw.match, next.match, ctx.now);
  if (fresh.length > 0) next = { ...next, moments: addMoments(next.moments ?? [], fresh) };
  // Partida acabou agora: soma as medalhas da noite e sorteia a prenda.
  if (raw.status !== "ended" && next.status === "ended") {
    const done = withNextBets(raw, finishMatch(next, ctx), ctx.now);
    return done.auto?.stage === "play" ? { ...done, auto: { ...done.auto, stage: "result", nextAt: ctx.now + (done.penalty ? PENALTY_MS : RESULT_MS) } } : done;
  }
  return withNextBets(raw, next, ctx.now);
}

function reduceRoomInner(raw: RoomState, actorId: string, a: RoomAction, base: RoomCtx): RoomState {
  const s = withDefaults(raw);
  const ctx = { ...base, pools: withCustomPools(s, base.pools) };
  assertRule(s.status !== "closed", "closed", "Essa sala foi encerrada.");
  const me = member(s, actorId);
  switch (a.type) {
    case "react": {
      assertRule((REACTIONS as readonly string[]).includes(a.emoji), "emoji", "Reação desconhecida.");
      const recent = (s.reactions ?? []).filter((r) => ctx.now - r.at < REACTION_TTL_MS);
      // Dedo nervoso: no máximo uma reação a cada 300 ms por pessoa.
      if (recent.some((r) => r.by === actorId && ctx.now - r.at < 300)) return s;
      const n = (s.reactions?.[s.reactions.length - 1]?.n ?? 0) + 1;
      return { ...s, reactions: [...recent, { n, by: actorId, e: a.emoji, at: ctx.now }].slice(-16) };
    }

    case "set-look":
      assertRule(s.status === "lobby", "phase", "Dá para trocar a peça só no lobby.");
      assertRule(a.accessory !== "coroa", "accessory", "A coroa é de quem lidera o placar da noite.");
      return { ...s, players: s.players.map((p) => (p.id === me.id ? { ...p, ...(a.piece ? { piece: a.piece } : {}), ...(a.accessory !== undefined ? { accessory: a.accessory } : {}) } : p)) };

    case "upload-custom": {
      requireHost(s, actorId);
      assertRule(s.status === "lobby", "phase", "Dá para trazer temas só no lobby.");
      const problem = validateSet({ name: a.set.name, game: a.set.game, lines: a.set.lines });
      assertRule(!problem, "custom", problem ?? "");
      const id = `meu-${a.set.id}`;
      const entries = Object.entries({ ...(s.custom ?? {}), [id]: { game: a.set.game, name: a.set.name.trim(), lines: a.set.lines.map((l) => l.trim()).filter(Boolean) } });
      return { ...s, custom: Object.fromEntries(entries.slice(-MAX_ROOM_CUSTOM)) };
    }

    case "reset-night":
      requireHost(s, actorId);
      return { ...s, night: { scores: {}, matches: [] }, moments: [], penalty: null };

    case "reroll-penalty": {
      requireHost(s, actorId);
      assertRule(s.penalty, "none", "Não tem prenda para sortear.");
      const others = PENALTIES.filter((t) => t !== s.penalty!.text);
      return { ...s, penalty: { ...s.penalty, text: others[Math.floor(ctx.rng() * others.length)]!, n: s.penalty.n + 1 } };
    }

    case "set-penalties":
      requireHost(s, actorId);
      return { ...s, penaltiesOff: !a.on, penalty: a.on ? s.penalty : null };

    case "set-ready":
      assertRule(s.status === "lobby", "phase", "A partida já começou.");
      return { ...s, players: s.players.map((p) => (p.id === me.id ? { ...p, ready: a.ready } : p)) };

    case "set-game":
      requireHost(s, actorId);
      assertRule(s.status === "lobby", "phase", "Dá para trocar de jogo só no lobby.");
      assertRule(!autoRunning(s.auto), "auto", "A noite está no automático. Encerre para escolher os jogos na mão.");
      assertRule(ROOM_GAMES.includes(a.game), "game", "Esse jogo ainda não funciona em salas.");
      return { ...s, game: a.game };

    case "configure": {
      requireHost(s, actorId);
      assertRule(s.status === "lobby", "phase", "Dá para mudar a configuração só no lobby.");
      assertRule(!autoRunning(s.auto), "auto", "A noite está no automático. Encerre para mudar a configuração.");
      const nota = { ...s.config.nota, ...a.config };
      assertRule(Number.isInteger(nota.rounds) && nota.rounds >= 1 && nota.rounds <= 12, "rounds", "Escolha entre 1 e 12 rodadas.");
      assertRule([0, 30, 45, 60, 90].includes(nota.timerSec), "timer", "Tempo inválido.");
      const t = nota.table;
      assertRule([t.exact, t.d1, t.d2, t.d3].every((v) => Number.isInteger(v) && v >= 0 && v <= 999), "table", "Os pontos vão de 0 a 999.");
      const infiltrado = { ...s.config.infiltrado, ...a.infiltrado };
      assertRule(Number.isInteger(infiltrado.rounds) && infiltrado.rounds >= 1 && infiltrado.rounds <= 10, "rounds", "Escolha entre 1 e 10 rodadas.");
      assertRule(Number.isInteger(infiltrado.hintRounds) && infiltrado.hintRounds >= 1 && infiltrado.hintRounds <= 3, "hints", "Escolha de 1 a 3 voltas de dicas.");
      assertRule(INFILTRADO_MODES.includes(modeOf(infiltrado)), "mode", "Modo de Infiltrado desconhecido.");
      const quiz = { ...s.config.quiz, ...a.quiz };
      assertRule(Number.isInteger(quiz.questions) && quiz.questions >= 3 && quiz.questions <= 20, "questions", "Escolha de 3 a 20 perguntas.");
      assertRule(QUIZ_SECONDS_OPTIONS.includes(quiz.seconds), "seconds", "Tempo por pergunta inválido.");
      const prefere = { ...s.config.prefere, ...a.prefere };
      assertRule(Number.isInteger(prefere.rounds) && prefere.rounds >= 1 && prefere.rounds <= 20, "rounds", "Escolha entre 1 e 20 rodadas.");
      const limite = { ...s.config.limite, ...a.limite };
      assertRule(Number.isInteger(limite.rounds) && limite.rounds >= 1 && limite.rounds <= 20, "rounds", "Escolha entre 1 e 20 perguntas.");
      const mentira = { ...s.config.mentira, ...a.mentira };
      assertRule(Number.isInteger(mentira.turns) && mentira.turns >= 1 && mentira.turns <= 3, "turns", "Cada pessoa conta de 1 a 3 histórias.");
      const extra = { ...s.config.extra };
      if (a.extra && isExtraGame(s.game)) extra[s.game] = EXTRA[s.game].config({ ...(extra[s.game] ?? EXTRA_DEFAULT_CONFIG[s.game]), ...a.extra });
      const quem = { ...s.config.quem, ...a.quem };
      assertRule(quem.source === "amigos" || quem.source === "app", "source", "Escolha quem decide os personagens.");
      const themes = a.themes ?? s.themes[s.game];
      // Jogos sem temas (Stop, Emoji Charada, Truco...) não precisam de tema marcado.
      const themeless = isExtraGame(s.game) && EXTRA[s.game].themes.length === 0;
      assertRule(themeless || themes.length > 0, "themes", "Escolha pelo menos um tema.");
      return { ...s, config: { nota, infiltrado, quiz, prefere, limite, mentira, quem, extra }, themes: { ...s.themes, [s.game]: themes } };
    }

    case "start": {
      requireHost(s, actorId);
      assertRule(s.status === "lobby", "phase", "A partida já começou.");
      if (s.auto?.stage === "over") return reduceRoomInner({ ...s, auto: null }, actorId, a, base);
      if (s.auto && s.auto.stage !== "play") return applyAuto(s, actorId, { type: "go" }, ctx, base);
      const players = matchPlayers(s);
      const min = minPlayersFor(s);
      assertRule(players.length >= min, "players", `Esse jogo precisa de pelo menos ${min} pessoas na sala.`);
      const themes = s.themes[s.game];
      if (s.game === "nota") {
        const match = createNota(s.config.nota, players, ctx.pools.nota.filter((c) => themes.includes(c.theme)), ctx.rng);
        return { ...s, status: "playing", match: { game: "nota", state: match }, deadline: null };
      }
      if (s.game === "voce-prefere") {
        const match = createPrefere(s.config.prefere, players, ctx.pools.prefere.filter((c) => themes.includes(c.theme)), ctx.rng);
        return prefereAuto({ ...s, status: "playing", deadline: null }, match, ctx);
      }
      if (isExtraGame(s.game)) {
        const c = extraCtx(s, actorId, ctx);
        const match = EXTRA[s.game].create(s.config.extra?.[s.game] ?? EXTRA_DEFAULT_CONFIG[s.game], players, c);
        return extraAuto({ ...s, status: "playing", deadline: null, baralho: s.game === "timinho" ? null : s.baralho }, s.game, match, c);
      }
      if (s.game === "quem-sou-eu") {
        const inThemes = ctx.pools.quem.filter((c) => themes.includes(c.theme));
        const match = createQuemSala(s.config.quem, players, inThemes.length > 0 ? inThemes : ctx.pools.quem, ctx.rng);
        return quemAuto({ ...s, status: "playing", deadline: null }, match, ctx);
      }
      if (s.game === "mentira") {
        const match = createMentira(s.config.mentira, players, ctx.pools.mentira.filter((c) => themes.includes(c.theme)), ctx.rng);
        return mentiraAuto({ ...s, status: "playing", deadline: null }, match, ctx);
      }
      if (s.game === "limite") {
        const match = createLimite(s.config.limite, players, ctx.pools.limite.filter((c) => themes.includes(c.theme)), ctx.rng, s.seen?.limite);
        return limiteAuto({ ...s, status: "playing", deadline: null }, match, ctx);
      }
      if (s.game === "quiz") {
        const match = createQuiz(s.config.quiz, players, ctx.pools.quiz.filter((c) => themes.includes(c.theme)), ctx.rng, ctx.now);
        return { ...s, status: "playing", match: { game: "quiz", state: match }, deadline: quizDeadline(match) };
      }
      const match = createInfiltrado(s.config.infiltrado, players, ctx.pools.infiltrado.filter((c) => themes.includes(c.theme)), ctx.rng, s.seen?.impostores);
      return { ...s, status: "playing", match: { game: "infiltrado", state: match }, deadline: null };
    }

    case "kick":
      requireHost(s, actorId);
      assertRule(a.playerId !== actorId, "self", "Para sair, use Sair da sala.");
      assertRule(s.status === "lobby", "phase", "Só dá para remover alguém no lobby.");
      return { ...s, players: s.players.filter((p) => p.id !== a.playerId) };

    case "transfer-host":
      requireHost(s, actorId);
      member(s, a.playerId);
      assertRule(s.status !== "playing" || !isWatching(s, a.playerId), "watching", "Essa pessoa está só assistindo. Passe o comando quando a partida acabar.");
      return { ...s, hostId: a.playerId };

    case "claim-host": {
      const host = s.players.find((p) => p.id === s.hostId);
      const hostSeen = ctx.presence[s.hostId] ?? 0;
      assertRule(!host || host.left || ctx.now - hostSeen > HOST_STALE_MS, "host-online", "Quem comanda a sala ainda está conectado.");
      const someonePlaying = activePlayers(s).some((p) => p.id !== s.hostId && !isWatching(s, p.id) && ctx.now - (ctx.presence[p.id] ?? 0) < ONLINE_WINDOW_MS);
      assertRule(s.status !== "playing" || !isWatching(s, actorId) || !someonePlaying, "watching", "Quem está jogando assume o comando primeiro.");
      return { ...s, hostId: actorId };
    }

    case "leave": {
      // No lobby, sair remove da lista. Na partida, marca como ausente (pode voltar).
      let next: RoomState =
        s.status === "lobby" ? { ...s, players: s.players.filter((p) => p.id !== actorId) } : { ...s, players: s.players.map((p) => (p.id === actorId ? { ...p, left: true } : p)) };
      if (activePlayers(next).length === 0) return { ...next, status: "closed", deadline: null };
      if (next.hostId === actorId) next = { ...next, hostId: nextHost(next, actorId, ctx.presence, ctx.now) ?? next.hostId };
      return afterLeave(next, ctx);
    }

    case "time-up": {
      assertRule(s.deadline !== null && ctx.now >= s.deadline, "too-early", "O tempo ainda não acabou.");
      if (s.match?.game === "nota") return notaTimeUp(s, s.match.state, ctx);
      if (s.match && isExtraGame(s.match.game)) {
        const def = EXTRA[s.match.game];
        const c = extraCtx(s, actorId, ctx);
        if (def.timeUp) return extraAuto(s, s.match.game, def.timeUp(s.match.state as ExtraState, c), c);
      }
      if (s.match?.game === "quiz" && s.match.state.phase === "question") return quizAuto(s, reduceQuiz(s.match.state, { type: "close" }, ctx.pools.quiz, ctx.rng), ctx);
      return { ...s, deadline: null };
    }

    case "back-to-lobby":
      requireHost(s, actorId);
      assertRule(s.status === "ended" || s.status === "playing", "phase", "Já está no lobby.");
      // No automático, sair do jogo é ir para o próximo.
      return autoRunning(s.auto) ? nextStep(s, ctx) : toLobby(s);

    case "rematch": {
      requireHost(s, actorId);
      assertRule(s.status === "ended", "phase", "A partida ainda não acabou.");
      const auto = autoRunning(s.auto) ? { ...s.auto, stage: "play" as const, nextAt: null } : s.auto;
      return reduceRoomInner({ ...toLobby(s), auto }, actorId, { type: "start" }, base);
    }

    case "missions":
      return applyMissions(s, actorId, a.action, ctx);

    case "bolsa":
      return a.action.type === "tick" ? s : applyBolsa(s, actorId, a.action, ctx);

    case "auto":
      return applyAuto(s, actorId, a.action, ctx, base);

    case "baralho":
      return applyBaralho(s, actorId, a, ctx);

    case "rename": {
      requireHost(s, actorId);
      const name = normalizeNickname(a.name).slice(0, 32);
      return { ...s, name: name || undefined };
    }

    case "close":
      requireHost(s, actorId);
      return { ...s, status: "closed", deadline: null };

    case "game": {
      assertRule(s.status === "playing" && s.match, "not-playing", "Nenhuma partida em andamento.");
      assertRule(!isWatching(s, actorId), "watching", "Você está assistindo. Na próxima partida, você joga.");
      if (s.match.game === "nota") return applyNota(s, s.match.state, actorId, a.action as NotaRoomAction, ctx);
      if (s.match.game === "quiz") return applyQuiz(s, s.match.state, actorId, a.action as QuizRoomAction, ctx);
      if (s.match.game === "voce-prefere") return applyPrefere(s, s.match.state, actorId, a.action as PrefereRoomAction, ctx);
      if (s.match.game === "limite") return applyLimite(s, s.match.state, actorId, a.action as LimiteRoomAction, ctx);
      if (s.match.game === "mentira") return applyMentira(s, s.match.state, actorId, a.action as MentiraRoomAction, ctx);
      if (isExtraGame(s.match.game)) {
        const c = extraCtx(s, actorId, ctx);
        return extraAuto(s, s.match.game, EXTRA[s.match.game].act(s.match.state as ExtraState, a.action as ExtraAction, c), c);
      }
      if (s.match.game === "quem-sou-eu") return applyQuem(s, s.match.state, actorId, a.action as QuemRoomAction, ctx);
      return applyInfiltrado(s, s.match.state as InfiltradoState, actorId, a.action as InfiltradoRoomAction, ctx);
    }
  }
}

/* ---------- projeção: o que cada participante recebe ---------- */

export type RoomMatchView = { game: "nota"; state: NotaState; answered: string[] } | { game: "infiltrado"; state: InfiltradoView } | { game: "quiz"; state: QuizView } | { game: "voce-prefere"; state: PrefereView }
  | { game: "limite"; state: LimiteView }
  | { game: "mentira"; state: MentiraView }
  | { game: "quem-sou-eu"; state: QuemSalaView }
  | { game: ExtraGame; state: unknown };

export interface RoomView {
  code: string;
  game: RoomGame;
  status: RoomStatus;
  me: string;
  hostId: string;
  players: (Omit<RoomPlayer, "joinedAt"> & { online: boolean; /** Chegou no meio da partida: assiste a esta e joga a próxima. */ watching: boolean })[];
  config: RoomState["config"];
  themes: RoomState["themes"];
  deadline: number | null;
  serverNow: number;
  /** Quem pede está assistindo: `final` traz os pontos quando a partida acaba. Nulo para quem joga. */
  watch: { final: Record<string, number> | null } | null;
  /** Partida já filtrada para este participante. Nunca contém segredos alheios. */
  match: RoomMatchView | null;
  reactions: RoomReaction[];
  night: RoomNight;
  penalty: { playerId: string; text: string; n: number } | null;
  penaltiesOn: boolean;
  customThemes: { id: string; name: string; game: CustomGame }[];
  /** Missões secretas do ponto de vista de quem pede: só a própria missão. */
  missions: MissionsView | null;
  missionsResult: MissionsResult | null;
  /** Bolsa da Resenha do ponto de vista de quem pede: apostas dos outros, só depois que o palpite acaba. */
  bolsa: (BolsaView & { me: string | null; people: Record<string, string | null>; /** Próximo jogo com placar: dá para apostar em quem ganha. */ next: RoomGame | null }) | null;
  bolsaResult: RoomBolsaResult | null;
  /** Noite no automático, sem o que ficou guardado do lobby. */
  auto: Omit<AutoNight, "before"> | null;
  name: string | null;
  /** Máximo de pessoas na sala para o jogo escolhido. */
  cap: number;
  /** Figurinhas do Timinho guardadas na sala. Só no lobby; na partida elas vêm com o jogo. */
  baralho: BaralhoVista | null;
  /** Turma em que o baralho está guardado; `eu`: este participante já foi reconhecido lá. */
  turma: { id: string; nome: string; eu: boolean; novas: number } | null;
}

export function viewRoom(raw: RoomState, viewerId: string, presence: Readonly<Record<string, number>>, now: number): RoomView {
  const s = withDefaults(raw);
  let match: RoomMatchView | null = null;
  if (s.match?.game === "quiz") {
    match = { game: "quiz", state: viewQuizFor(s.match.state, viewerId) };
  } else if (s.match?.game === "voce-prefere") {
    match = { game: "voce-prefere", state: viewPrefereFor(s.match.state, viewerId) };
  } else if (s.match?.game === "mentira") {
    match = { game: "mentira", state: viewMentiraFor(s.match.state, viewerId) };
  } else if (s.match && isExtraGame(s.match.game)) {
    match = { game: s.match.game, state: EXTRA[s.match.game].view(s.match.state as ExtraState, viewerId) };
  } else if (s.match?.game === "quem-sou-eu") {
    match = { game: "quem-sou-eu", state: viewQuemSalaFor(s.match.state, viewerId) };
  } else if (s.match?.game === "limite") {
    match = { game: "limite", state: viewLimiteFor(s.match.state, viewerId) };
  } else if (s.match?.game === "nota") {
    const m = s.match.state;
    const filtered = { ...viewNotaFor(m, viewerId), used: [] };
    match = { game: "nota", state: filtered, answered: m.phase === "guess" ? Object.keys(m.guesses) : [] };
  } else if (s.match?.game === "infiltrado") {
    match = { game: "infiltrado", state: viewInfiltradoFor(s.match.state, viewerId) };
  }
  // Quem só assiste recebe o mesmo que o telão: nos outros jogos, nada da partida sai do servidor.
  const watching = isWatching(s, viewerId);
  if (watching && match && !isTvGame(match.game)) match = null;
  return {
    code: s.code,
    game: s.game,
    status: s.status,
    me: viewerId,
    hostId: s.hostId,
    players: s.players.map(({ joinedAt: _j, ...p }) => ({ ...p, online: !p.left && now - (presence[p.id] ?? 0) < ONLINE_WINDOW_MS, watching: isWatching(s, p.id) })),
    config: s.config,
    themes: s.themes,
    // A hora em que a bomba explode é segredo, e quem assiste não precisa de prazo de jogo que não vê.
    deadline: watching && (s.match?.game === "bomba" || !match) ? null : s.deadline,
    serverNow: now,
    watch: watching ? { final: s.status === "ended" ? matchScores(s) : null } : null,
    match,
    reactions: (s.reactions ?? []).filter((r) => now - r.at < REACTION_TTL_MS),
    night: s.night ?? { scores: {}, matches: [] },
    penalty: s.status === "ended" ? (s.penalty ?? null) : null,
    penaltiesOn: !s.penaltiesOff,
    customThemes: Object.entries(s.custom ?? {}).map(([id, c]) => ({ id, name: c.name, game: c.game })),
    missions: s.missions ? viewMissions(s.missions, viewerId) : null,
    missionsResult: s.missionsResult ?? null,
    bolsa: s.bolsa ? { ...viewBolsa(s.bolsa.state, s.bolsa.seats[viewerId] ?? ""), me: s.bolsa.seats[viewerId] ?? null, people: seatOwners(s, s.bolsa), next: nextGame(s) } : null,
    bolsaResult: s.bolsaResult ?? null,
    auto: s.auto ? (({ before: _b, ...rest }) => rest)(s.auto) : null,
    name: s.name ?? null,
    cap: roomCap(s),
    turma: s.turma ? { id: s.turma.id, nome: s.turma.nome, eu: !!s.turma.pessoas[viewerId], novas: baralhoDaSala(s)?.figurinhas.filter((f) => !s.turma!.guardadas.includes(f.id)).length ?? 0 } : null,
    baralho: s.status === "lobby" && s.baralho?.figurinhas.length ? verBaralho(s.baralho, viewerId) : null,
  };
}

/* ---------- Modo TV: o telão da festa ---------- */

/** Jogos com tela própria no telão. Nos outros, a TV mostra só o nome do jogo e o pódio no fim. */
export const TV_GAMES = [
  "quiz", "provavel", "voce-prefere", "limite", "eu-nunca", "complete", "desenha", "telefone", "sexo", "quem-disse",
  "dicionario", "termometro", "emoji", "bomba", "fakefato", "concordo", "pensa", "verdade", "digita", "stop", "timinho",
] as const satisfies readonly RoomGame[];
export type TvGame = (typeof TV_GAMES)[number];
export const isTvGame = (g: string): g is TvGame => (TV_GAMES as readonly string[]).includes(g);

export interface TvView extends RoomView {
  /** Pontos finais da partida, de qualquer jogo com placar. Só depois que ela acaba. */
  final: Record<string, number> | null;
}

/**
 * O que a TV recebe. Ela não é um jogador e fica à vista de todo mundo, então a partida só
 * sai daqui para os jogos de TV_GAMES: em Infiltrado ou Quem Sou Eu?, por exemplo, a visão
 * de "alguém de fora" poderia entregar segredos.
 */
export function viewRoomForTv(raw: RoomState, presence: Readonly<Record<string, number>>, now: number): TvView {
  const v = viewRoom(raw, "", presence, now);
  return {
    ...v,
    match: v.match && isTvGame(v.match.game) ? v.match : null,
    // O prazo da bomba é a hora em que ela explode: nem na resposta do servidor ele pode aparecer.
    deadline: raw.match?.game === "bomba" ? null : v.deadline,
    customThemes: [],
    baralho: null,
    turma: null,
    final: raw.status === "ended" ? matchScores(raw) : null,
  };
}
