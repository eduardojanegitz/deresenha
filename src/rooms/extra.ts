import { joinNames } from "@/engine/core";
import { z } from "zod";
import { COMPLETE_PROMPTS, DESENHA_WORDS, EU_NUNCA_PROMPTS, PROVAVEL_PROMPTS } from "@/content/sala";
import { assertRule, shuffle, type Player, type Rng } from "@/engine/core";
import { checkMs, closeCheck, openCheck, reduceCheck, type Checked, type CheckItem } from "@/engine/conferencia";
import { COMPLETE_MIN, completeVoters, createComplete, DEFAULT_COMPLETE_CONFIG, reduceComplete, viewCompleteFor, type CompleteState } from "@/engine/complete";
import { createEuNunca, DEFAULT_EU_NUNCA_CONFIG, EU_NUNCA_MIN, reduceEuNunca, viewEuNuncaFor, type EuNuncaState } from "@/engine/eununca";
import { createDesenha, DEFAULT_DESENHA_CONFIG, DESENHA_MIN, DESENHA_SECONDS, desenhaReveal, everyoneSolved, reduceDesenha, viewDesenhaFor, type DesenhaState } from "@/engine/desenha";
import { strokesSchema } from "@/engine/draw";
import { DICIONARIO_WORDS, QUEM_DISSE_PROMPTS, STOP_CATEGORIES, STOP_CLASSICS, STOP_FUNNY, TERMOMETRO_ITEMS } from "@/content/sala-mais";
import { BOMBA_TOPICS, CONCORDO_PROMPTS, EMOJI_PUZZLES, FACTS } from "@/content/sala-festa";
import { PENSA_PROMPTS, TABU_CARDS, VD_CARDS } from "@/content/sala-jogos";
import { SEXO_ITEMS } from "@/content/sexo";
import { RACE_TEXTS, SONG_NAMES } from "@/content/sala-ritmo";
import { BINGO_SECONDS, createBingo, DEFAULT_BINGO_CONFIG, reduceBingo, viewBingoFor, type BingoState } from "@/engine/bingo";
import { createGrade, DEFAULT_GRADE_CONFIG, GRADE_SECONDS, reduceGrade, viewGradeFor, type GradeState } from "@/engine/grade";
import { FOOTBALLER_BY_ID } from "@/content/futebol";
import { bestDjSet, createDjBattle, DEFAULT_DJ_BATTLE_CONFIG, djBattleDeadline, DJ_BATTLE_MIN, reduceDjBattle, viewDjBattleFor, type DjBattleState } from "@/engine/batalha-dj";
import { createDigita, DEFAULT_DIGITA_CONFIG, digitaDeadline, DIGITA_MIN, reduceDigita, viewDigitaFor, type DigitaState } from "@/engine/digita";
import { createGuitarra, DEFAULT_GUITARRA_CONFIG, GUITARRA_MIN, guitarraDeadline, reduceGuitarra, viewGuitarraFor, type GuitarraState } from "@/engine/guitarra";
import { createTruco, DEFAULT_TRUCO_CONFIG, reduceTruco, TRUCO_MIN, TRUCO_SAYS, TRUCO_SECONDS, TRUCO_SIGNALS, viewTrucoFor, type TrucoState } from "@/engine/truco";
import { createPensa, DEFAULT_PENSA_CONFIG, PENSA_MIN, pensaGroups, reducePensa, viewPensaFor, type PensaState } from "@/engine/pensa";
import { createTabu, DEFAULT_TABU_CONFIG, reduceTabu, TABU_MIN, TABU_SECONDS, viewTabuFor, type TabuState } from "@/engine/tabu";
import { closeVerdade, createVerdade, DEFAULT_VERDADE_CONFIG, reduceVerdade, VERDADE_MIN, verdadeAllVoted, viewVerdadeFor, type VerdadeState } from "@/engine/verdade";
import { BOMBA_MIN, createBomba, DEFAULT_BOMBA_CONFIG, reduceBomba, viewBombaFor, type BombaState } from "@/engine/bomba";
import { CONCORDO_MIN, createConcordo, DEFAULT_CONCORDO_CONFIG, reduceConcordo, viewConcordoFor, type ConcordoState } from "@/engine/concordo";
import { createEmoji, DEFAULT_EMOJI_CONFIG, EMOJI_MIN, EMOJI_SECONDS, reduceEmoji, viewEmojiFor, type EmojiState } from "@/engine/emoji";
import { createFakeFato, DEFAULT_FAKEFATO_CONFIG, FAKEFATO_MIN, reduceFakeFato, viewFakeFatoFor, type FakeFatoState } from "@/engine/fakefato";
import { createDicionario, DEFAULT_DICIONARIO_CONFIG, DICIONARIO_MIN, reduceDicionario, viewDicionarioFor, type DicionarioState } from "@/engine/dicionario";
import { createQuemDisse, DEFAULT_QUEM_DISSE_CONFIG, guessedAll, QUEM_DISSE_MIN, reduceQuemDisse, viewQuemDisseFor, type QuemDisseState } from "@/engine/quemdisse";
import { createStop, DEFAULT_STOP_CONFIG, parseFields, reduceStop, STOP_FIELDS_MAX, STOP_FIELDS_MIN, STOP_GRACE_MS, STOP_MIN, STOP_SECONDS, viewStopFor, type StopState } from "@/engine/stop";
import { createTermometro, DEFAULT_TERMOMETRO_CONFIG, reduceTermometro, TERMOMETRO_MIN, viewTermometroFor, type TermometroState } from "@/engine/termometro";
import { createSexo, DEFAULT_SEXO_CONFIG, reduceSexo, SEXO_MIN, viewSexoFor, type SexoState } from "@/engine/sexo";
import { createTelefone, reduceTelefone, TELEFONE_MIN, telefonePending, viewTelefoneFor, type TelefoneState } from "@/engine/telefone";
import { createProvavel, DEFAULT_PROVAVEL_CONFIG, PROVAVEL_MIN, reduceProvavel, viewProvavelFor, type PromptItem, type ProvavelState } from "@/engine/provavel";
import { createRsp, DEFAULT_RSP_CONFIG, reduceRsp, RSP_LEVELS, RSP_MIN, RSP_MODES, RSP_SECONDS, rspDeck, viewRspFor, type RspEnv, type RspLevel, type RspMode, type RspState } from "@/engine/respostas";
import { RSP_CARDS, RSP_THEMES } from "@/content/respostas";
import { ACESSORIO_IDS, PODER_IDS, TIMINHO } from "@/content/timinho";
import { CONV_MIN, createConvocacao, DEFAULT_CONV_CONFIG, EPOCAS_MAX, EPOCAS_MIN, lerEpocas, reduceConvocacao, RODADAS_MAX, viewConvocacaoFor, type ConvState } from "@/engine/timinho-convocacao";
import type { Baralho } from "@/engine/timinho-baralho";
import { VAGAS } from "@/engine/timinho";
import { campeaoDe, createCopa, inventado, JOGADAS_MAX, reduceCopa, viewCopaFor, type CopaState } from "@/engine/timinho-copa";

/**
 * Jogos que só existem no Modo Sala e entram por este registro: cada um diz como começa,
 * como reage às ações, o que cada celular pode ver e quando acaba. A sala (./room.ts) cuida
 * de quem comanda, de quem saiu, do prazo e de mandar a projeção certa para cada um.
 */
export type ExtraGame = "provavel" | "eu-nunca" | "complete" | "desenha" | "telefone" | "sexo" | "stop" | "quem-disse" | "dicionario" | "termometro" | "emoji" | "bomba" | "fakefato" | "concordo" | "pensa" | "tabu" | "verdade" | "truco" | "guitarra" | "dj" | "digita" | "bingo-bola" | "grade-bola" | "respostas" | "timinho";
export const EXTRA_GAMES: ExtraGame[] = ["respostas", "provavel", "eu-nunca", "complete", "desenha", "telefone", "sexo", "stop", "quem-disse", "dicionario", "termometro", "emoji", "bomba", "fakefato", "concordo", "pensa", "tabu", "verdade", "truco", "guitarra", "dj", "digita", "bingo-bola", "grade-bola", "timinho"];
export const isExtraGame = (g: string): g is ExtraGame => (EXTRA_GAMES as string[]).includes(g);

export type ExtraState = { game: string; players: Player[]; scores?: Record<string, number>; phase: string };
export type ExtraConfig = Record<string, number | boolean | string>;
export type ExtraAction = { type: string } & Record<string, unknown>;

export interface ExtraCtx {
  rng: Rng;
  now: number;
  actorId: string;
  isHost: boolean;
  /** Quem saiu da sala no meio da partida. */
  absent: Set<string>;
  themes: string[];
  /** Conteúdo extra da turma para este jogo, já convertido (ver Pacotes da turma). */
  custom: PromptItem[];
  /** Quem deu sinal nos últimos segundos (quem age agora conta sempre como conectado). */
  online: Set<string>;
  /** Conteúdo que esta sala já viu em partidas anteriores deste jogo. */
  seen: string[];
  /** Figurinhas do Timinho que esta sala já criou. */
  baralho?: Baralho | null;
}

export interface ExtraDef<S extends ExtraState = ExtraState> {
  min: number;
  defaults: ExtraConfig;
  /** Confere e completa a configuração; lança RuleError com mensagem amigável. */
  config(c: ExtraConfig): ExtraConfig;
  themes: string[];
  /** Temas que já vêm marcados numa sala nova (padrão: todos). */
  defaultThemes?: string[];
  create(config: ExtraConfig, players: Player[], ctx: ExtraCtx): S;
  act(s: S, a: ExtraAction, ctx: ExtraCtx): S;
  /** Avanços automáticos (todo mundo respondeu, alguém saiu...). */
  auto(s: S, ctx: ExtraCtx): S;
  view(s: S, viewerId: string): unknown;
  ended(s: S): boolean;
  deadline?(s: S): number | null;
  timeUp?(s: S, ctx: ExtraCtx): S;
  /** Uma frase para a retrospectiva da noite, quando a partida acaba. */
  highlight?(s: S): string | null;
}

/* ---------- utilidades ---------- */

const parse = <T>(schema: z.ZodType<T>, a: unknown): T => {
  const r = schema.safeParse(a);
  assertRule(r.success, "bad-action", "Ação inválida para este jogo.");
  return r.data;
};
const hostOnly = (ctx: ExtraCtx) => assertRule(ctx.isHost, "host-only", "Só quem comanda a sala pode fazer isso.");
const roundsConfig = (min: number, max: number, label: string) => (c: ExtraConfig) => {
  const rounds = c.rounds;
  assertRule(typeof rounds === "number" && Number.isInteger(rounds) && rounds >= min && rounds <= max, "rounds", `Escolha de ${min} a ${max} ${label}.`);
  return { rounds };
};
const promptsFor = (all: PromptItem[], ctx: ExtraCtx) => {
  // Temas oficiais e pacotes da turma passam pelo mesmo filtro de temas escolhidos.
  const chosen = [...all, ...ctx.custom].filter((p) => ctx.themes.includes(p.theme));
  return chosen.length > 0 ? chosen : all;
};
const themesOf = (all: PromptItem[]) => [...new Set(all.map((p) => p.theme))];
const nameOf = (s: ExtraState, id: string) => s.players.find((p) => p.id === id)?.name ?? "?";
const topOf = (scores: Record<string, number>) => {
  const max = Math.max(0, ...Object.values(scores));
  return max > 0 ? Object.keys(scores).filter((id) => scores[id] === max) : [];
};

/* ---------- conferência com aplausos ---------- */

type Revealing = ExtraState & { round: number };
interface CheckOptions<S> {
  /** O que dá para aplaudir na revelação. */
  items(s: S): CheckItem[];
  /** A pergunta da rodada, para lembrar no fim de onde veio a resposta. */
  prompt(s: S): string;
  /** Tempo da revelação em segundos: `base` mais `each` por cartão na tela, até `max`. */
  time: { base: number; each: number; max: number };
  /** Cartões para ler, quando são mais do que os aplaudíveis. */
  cards?(s: S): number;
}
const checkAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("check-clap"), id: z.string().max(80), on: z.boolean(), round: z.number().int() }),
  z.object({ type: z.literal("check-ok"), round: z.number().int() }),
  z.object({ type: z.literal("check-hold"), on: z.boolean(), round: z.number().int() }),
]);

/**
 * Põe a conferência (src/engine/conferencia.ts) na fase "reveal" de um jogo que passa de rodada com
 * a ação "next". O motor do jogo não precisa saber de nada.
 */
function withCheck<S extends Revealing>(def: ExtraDef<S>, o: CheckOptions<S>): ExtraDef<S & Checked> {
  type C = S & Checked;
  // Abre quando a revelação aparece e fecha quando ela passa; `prev` ainda tem as respostas da rodada.
  const settle = (prev: C, next: C, now: number): C => {
    if (next.phase === "reveal") return next.check ? next : { ...next, check: openCheck(checkMs(o.cards?.(next) ?? o.items(next).length, o.time), now) };
    if (!next.check) return next;
    return { ...next, check: null, top: closeCheck(next.top ?? [], next.check, o.items(prev), o.prompt(prev), prev.round) };
  };
  const pass = (s: C, ctx: ExtraCtx) => settle(s, def.act(s, { type: "next" }, { ...ctx, isHost: true }) as C, ctx.now);
  return {
    ...def,
    create: (c, players, ctx) => def.create(c, players, ctx),
    act(s, raw, ctx) {
      if (!raw.type.startsWith("check-")) return settle(s, def.act(s, raw, ctx) as C, ctx.now);
      const a = parse(checkAction, raw);
      // Toque atrasado, de uma revelação que já passou: não vale para a seguinte.
      if (s.phase !== "reveal" || !s.check || a.round !== s.round) return s;
      return { ...s, check: reduceCheck(s.check, a, ctx.actorId, s.players, o.items(s), ctx.now) };
    },
    auto(s, ctx) {
      const next = settle(s, def.auto(s, ctx) as C, ctx.now);
      const c = next.check;
      if (next.phase !== "reveal" || !c?.ready.length || c.held) return next;
      // Todo mundo que está por perto já viu: segue sem esperar o relógio.
      const waiting = next.players.some((p) => !c.ready.includes(p.id) && !ctx.absent.has(p.id) && ctx.online.has(p.id));
      return waiting ? next : pass(next, ctx);
    },
    view: (s, viewer) => ({ ...(def.view(s, viewer) as object), check: s.phase === "reveal" ? (s.check ?? null) : null, top: s.top ?? [] }),
    deadline: (s) => (s.phase === "reveal" ? (s.check?.until ?? null) : (def.deadline?.(s) ?? null)),
    timeUp: (s, ctx) => (s.phase === "reveal" ? pass(s, ctx) : ((def.timeUp?.(s, ctx) as C | undefined) ?? s)),
    highlight(s) {
      const line = def.highlight?.(s) ?? null;
      const best = s.top?.[0];
      return line && best && best.claps > 1 ? `${line} A resposta mais aplaudida foi "${best.text}", de ${joinNames(best.by.map((id) => nameOf(s, id)))}.` : line;
    },
  };
}

/* ---------- Quem é mais provável? ---------- */

const provavelPool = (ctx: ExtraCtx) => promptsFor(PROVAVEL_PROMPTS, ctx);
const provavel: ExtraDef<ProvavelState> = {
  min: PROVAVEL_MIN,
  defaults: { ...DEFAULT_PROVAVEL_CONFIG },
  config: roundsConfig(3, 20, "perguntas"),
  themes: themesOf(PROVAVEL_PROMPTS),
  create: (c, players, ctx) => createProvavel({ rounds: Number(c.rounds) }, players, provavelPool(ctx), ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["vote", "swap", "reveal", "next"]), targetId: z.string().max(64).optional() }), raw);
    if (a.type === "vote") return reduceProvavel(s, { type: "vote", playerId: ctx.actorId, targetId: a.targetId ?? "" }, provavelPool(ctx), ctx.rng);
    hostOnly(ctx);
    return reduceProvavel(s, { type: a.type }, provavelPool(ctx), ctx.rng);
  },
  auto(s, ctx) {
    if (s.phase !== "vote" || Object.keys(s.votes).length === 0) return s;
    const pending = s.players.filter((p) => !s.votes[p.id] && !ctx.absent.has(p.id));
    return pending.length === 0 ? reduceProvavel(s, { type: "reveal" }, provavelPool(ctx), ctx.rng) : s;
  },
  view: (s, viewer) => viewProvavelFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const most = Object.entries(s.titles).sort((a, b) => b[1].length - a[1].length)[0];
    return most && most[1].length > 0 ? `${nameOf(s, most[0])} levou ${most[1].length} ${most[1].length === 1 ? "título" : "títulos"} no Quem é mais provável?` : null;
  },
};

/* ---------- Eu Nunca ---------- */

const euNuncaPool = (ctx: ExtraCtx) => promptsFor(EU_NUNCA_PROMPTS, ctx);
const euNunca: ExtraDef<EuNuncaState> = {
  min: EU_NUNCA_MIN,
  defaults: { ...DEFAULT_EU_NUNCA_CONFIG },
  config: roundsConfig(3, 30, "frases"),
  themes: themesOf(EU_NUNCA_PROMPTS),
  create: (c, players, ctx) => createEuNunca({ rounds: Number(c.rounds) }, players, euNuncaPool(ctx), ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["answer", "swap", "reveal", "next"]), did: z.boolean().optional() }), raw);
    if (a.type === "answer") return reduceEuNunca(s, { type: "answer", playerId: ctx.actorId, did: !!a.did }, euNuncaPool(ctx), ctx.rng);
    hostOnly(ctx);
    return reduceEuNunca(s, { type: a.type }, euNuncaPool(ctx), ctx.rng);
  },
  auto(s, ctx) {
    if (s.phase !== "answer" || Object.keys(s.answers).length === 0) return s;
    const pending = s.players.filter((p) => s.answers[p.id] === undefined && !ctx.absent.has(p.id));
    return pending.length === 0 ? reduceEuNunca(s, { type: "reveal" }, euNuncaPool(ctx), ctx.rng) : s;
  },
  view: (s, viewer) => viewEuNuncaFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "foi a pessoa mais vivida" : "foram as pessoas mais vividas"} no Eu Nunca.` : null;
  },
};

/* ---------- Complete a frase ---------- */

const completePool = (ctx: ExtraCtx) => promptsFor(COMPLETE_PROMPTS, ctx);
const complete: ExtraDef<CompleteState> = {
  min: COMPLETE_MIN,
  defaults: { ...DEFAULT_COMPLETE_CONFIG },
  config: roundsConfig(2, 15, "frases"),
  themes: themesOf(COMPLETE_PROMPTS),
  create: (c, players, ctx) => createComplete({ rounds: Number(c.rounds) }, players, completePool(ctx), ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["write", "vote", "open-vote", "reveal", "swap", "next"]), text: z.string().max(200).optional(), ballotId: z.string().max(40).optional() }), raw);
    if (a.type === "write") return reduceComplete(s, { type: "write", playerId: ctx.actorId, text: a.text ?? "" }, completePool(ctx), ctx.rng);
    if (a.type === "vote") return reduceComplete(s, { type: "vote", playerId: ctx.actorId, ballotId: a.ballotId ?? "" }, completePool(ctx), ctx.rng);
    hostOnly(ctx);
    return reduceComplete(s, { type: a.type }, completePool(ctx), ctx.rng);
  },
  auto(s, ctx) {
    let next = s;
    if (next.phase === "write") {
      const pending = next.players.filter((p) => !next.answers[p.id] && !ctx.absent.has(p.id));
      if (pending.length === 0 && Object.keys(next.answers).length >= 2) next = reduceComplete(next, { type: "open-vote" }, completePool(ctx), ctx.rng);
    }
    if (next.phase === "vote" && Object.keys(next.votes).length > 0) {
      const pending = completeVoters(next).filter((id) => !next.votes[id] && !ctx.absent.has(id));
      if (pending.length === 0) next = reduceComplete(next, { type: "reveal" }, completePool(ctx), ctx.rng);
    }
    return next;
  },
  view: (s, viewer) => viewCompleteFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "escreveu" : "escreveram"} as respostas mais votadas no Complete a frase.` : null;
  },
};

/* ---------- Desenha Aí ---------- */

const desenhaPool = (ctx: ExtraCtx) => promptsFor(DESENHA_WORDS, ctx);
const desenha: ExtraDef<DesenhaState> = {
  min: DESENHA_MIN,
  defaults: { ...DEFAULT_DESENHA_CONFIG },
  config(c) {
    const rounds = c.rounds;
    const seconds = c.seconds;
    assertRule(typeof rounds === "number" && Number.isInteger(rounds) && rounds >= 1 && rounds <= 3, "rounds", "Cada um desenha de 1 a 3 vezes.");
    assertRule(typeof seconds === "number" && DESENHA_SECONDS.includes(seconds), "seconds", "Tempo por desenho inválido.");
    return { rounds, seconds };
  },
  themes: themesOf(DESENHA_WORDS),
  create: (c, players, ctx) => createDesenha({ rounds: Number(c.rounds), seconds: Number(c.seconds) }, players, desenhaPool(ctx), ctx.rng),
  act(s, raw, ctx) {
    const a = parse(
      z.object({
        type: z.enum(["choose", "draw", "undo", "clear", "guess", "end-turn", "next"]),
        index: z.number().int().min(0).max(2).optional(),
        strokes: strokesSchema.optional(),
        text: z.string().max(80).optional(),
      }),
      raw,
    );
    const pool = desenhaPool(ctx);
    const me = ctx.actorId;
    switch (a.type) {
      case "choose":
        return reduceDesenha(s, { type: "choose", playerId: me, index: a.index ?? -1, now: ctx.now }, pool, ctx.rng);
      case "draw":
        return reduceDesenha(s, { type: "draw", playerId: me, strokes: a.strokes ?? [] }, pool, ctx.rng);
      case "undo":
      case "clear":
        return reduceDesenha(s, { type: a.type, playerId: me }, pool, ctx.rng);
      case "guess":
        return reduceDesenha(s, { type: "guess", playerId: me, text: a.text ?? "" }, pool, ctx.rng);
      case "end-turn":
      case "next":
        // Quem desenha encerra a própria vez; quem comanda pode destravar qualquer uma.
        assertRule(ctx.isHost || me === s.drawerId, "host-only", "Só quem desenha ou quem comanda pode fazer isso.");
        return reduceDesenha(s, { type: a.type }, pool, ctx.rng);
    }
  },
  auto(s, ctx) {
    let next = s;
    // Quem ia desenhar saiu: a vez passa.
    for (let i = 0; i < next.order.length && (next.phase === "choose" || next.phase === "draw") && ctx.absent.has(next.drawerId); i++) {
      next = next.phase === "draw" ? desenhaReveal(next) : reduceDesenha(next, { type: "end-turn" }, desenhaPool(ctx), ctx.rng);
    }
    if (next.phase === "draw" && next.solved.length > 0 && everyoneSolved(next, ctx.absent)) next = desenhaReveal(next);
    return next;
  },
  view: (s, viewer) => viewDesenhaFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: (s) => (s.phase === "draw" ? s.deadline : null),
  timeUp: (s) => (s.phase === "draw" ? desenhaReveal(s) : s),
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "mandou" : "mandaram"} melhor no Desenha Aí.` : null;
  },
};

/* ---------- Telefone sem fio desenhado ---------- */

const telefone: ExtraDef<TelefoneState> = {
  min: TELEFONE_MIN,
  defaults: {},
  config: () => ({}),
  themes: [],
  create: (_c, players, ctx) => createTelefone(players, ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["submit", "skip-missing", "show-next"]), text: z.string().max(200).optional(), strokes: strokesSchema.optional() }), raw);
    if (a.type === "submit") return reduceTelefone(s, { type: "submit", playerId: ctx.actorId, text: a.text, strokes: a.strokes });
    hostOnly(ctx);
    return reduceTelefone(s, { type: a.type });
  },
  auto(s, ctx) {
    // Se só falta quem saiu da sala, a etapa segue sem essa pessoa.
    if (s.phase === "play" && s.submitted.length > 0 && telefonePending(s, ctx.absent).length === 0) return reduceTelefone(s, { type: "skip-missing" });
    return s;
  },
  view: (s, viewer) => viewTelefoneFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight: (s) => `${s.chains.length} ${s.chains.length === 1 ? "sequência" : "sequências"} no Telefone sem fio desenhado.`,
};

/* ---------- É sexo ou não é? ---------- */

const sexoPool = (ctx: ExtraCtx) => promptsFor(SEXO_ITEMS, ctx);
const sexo: ExtraDef<SexoState> = {
  min: SEXO_MIN,
  defaults: { ...DEFAULT_SEXO_CONFIG },
  config: roundsConfig(3, 30, "coisas para julgar"),
  themes: themesOf(SEXO_ITEMS),
  create: (c, players, ctx) => createSexo({ rounds: Number(c.rounds) }, players, sexoPool(ctx), ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["vote", "swap", "reveal", "next"]), yes: z.boolean().optional() }), raw);
    if (a.type === "vote") return reduceSexo(s, { type: "vote", playerId: ctx.actorId, yes: !!a.yes }, sexoPool(ctx), ctx.rng);
    hostOnly(ctx);
    return reduceSexo(s, { type: a.type }, sexoPool(ctx), ctx.rng);
  },
  auto(s, ctx) {
    if (s.phase !== "vote" || Object.keys(s.votes).length === 0) return s;
    const pending = s.players.filter((p) => s.votes[p.id] === undefined && !ctx.absent.has(p.id));
    return pending.length === 0 ? reduceSexo(s, { type: "reveal" }, sexoPool(ctx), ctx.rng) : s;
  },
  view: (s, viewer) => viewSexoFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const best = [...s.judged].sort((a, b) => b.pct - a.pct)[0];
    return best && best.pct > 0 ? `"${best.text}" foi o mais sexo da noite (${best.pct}%).` : null;
  },
};

/* ---------- Stop ---------- */

const stop: ExtraDef<StopState> = {
  min: STOP_MIN,
  // `fields`: categorias escolhidas pela turma, separadas por "|". Vazio = o app sorteia.
  defaults: { ...DEFAULT_STOP_CONFIG, fields: "" },
  config(c) {
    const rounds = c.rounds;
    const seconds = c.seconds;
    assertRule(typeof rounds === "number" && Number.isInteger(rounds) && rounds >= 2 && rounds <= 12, "rounds", "Escolha de 2 a 12 letras.");
    assertRule(typeof seconds === "number" && STOP_SECONDS.includes(seconds), "seconds", "Tempo por letra inválido.");
    const fields = parseFields(String(c.fields ?? ""));
    assertRule(fields.length === 0 || (fields.length >= STOP_FIELDS_MIN && fields.length <= STOP_FIELDS_MAX), "fields", `Escolha de ${STOP_FIELDS_MIN} a ${STOP_FIELDS_MAX} categorias.`);
    return { rounds, seconds, letters: c.letters === "todas" ? "todas" : "comuns", double: String(c.double) !== "false", fields: fields.join("|") };
  },
  themes: [],
  create(c, players, ctx) {
    const own = parseFields(String(c.fields ?? ""));
    // Sorteadas: quatro de sempre e duas engraçadas, nesta ordem, para esquentar antes da zoeira.
    const fields = own.length ? own : [...shuffle(ctx.rng, STOP_CLASSICS).slice(0, 4), ...shuffle(ctx.rng, STOP_FUNNY).slice(0, 2)];
    return createStop({ rounds: Number(c.rounds), seconds: Number(c.seconds), letters: c.letters === "todas" ? "todas" : "comuns", double: String(c.double) !== "false" }, players, STOP_CATEGORIES, ctx.rng, ctx.now, fields);
  },
  act(s, raw, ctx) {
    const a = parse(
      z.object({ type: z.enum(["write", "stop", "double", "swap", "mark", "like", "ready", "close", "next"]), answers: z.array(z.string().max(80)).max(12).optional(), targetId: z.string().max(64).optional(), field: z.number().int().min(0).max(11).nullish() }),
      raw,
    );
    switch (a.type) {
      case "write":
        return reduceStop(s, { type: "write", playerId: ctx.actorId, answers: a.answers ?? [], now: ctx.now }, ctx.rng);
      case "stop":
        return reduceStop(s, { type: "stop", playerId: ctx.actorId, answers: a.answers, now: ctx.now }, ctx.rng);
      case "double":
        return reduceStop(s, { type: "double", playerId: ctx.actorId, field: a.field ?? null, now: ctx.now }, ctx.rng);
      case "swap":
        hostOnly(ctx);
        return reduceStop(s, { type: "swap", now: ctx.now }, ctx.rng);
      case "like":
        return reduceStop(s, { type: "like", playerId: ctx.actorId, targetId: a.targetId ?? "", field: a.field ?? -1 }, ctx.rng);
      case "mark":
        return reduceStop(s, { type: "mark", playerId: ctx.actorId, targetId: a.targetId ?? "", field: a.field ?? -1, now: ctx.now }, ctx.rng);
      case "ready":
        return reduceStop(s, { type: "ready", playerId: ctx.actorId, field: a.field ?? -1, now: ctx.now }, ctx.rng);
      case "close":
        hostOnly(ctx);
        return reduceStop(s, { type: "close", now: ctx.now }, ctx.rng);
      case "next":
        hostOnly(ctx);
        return reduceStop(s, { type: "next", now: ctx.now }, ctx.rng);
    }
  },
  auto(s, ctx) {
    // Todo mundo que está por perto confirmou: próxima categoria sem esperar o relógio.
    if (s.phase !== "check" || !s.ready?.length) return s;
    const waiting = s.players.some((p) => !s.ready.includes(p.id) && !ctx.absent.has(p.id) && ctx.online.has(p.id));
    return waiting ? s : reduceStop(s, { type: "next", now: ctx.now }, ctx.rng);
  },
  view: (s, viewer) => viewStopFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: (s) => (s.phase !== "write" ? (s.until ?? null) : s.stopAt !== null ? s.stopAt + STOP_GRACE_MS : s.deadline),
  timeUp: (s, ctx) => reduceStop(s, { type: "time-up", now: ctx.now }, ctx.rng),
  highlight(s) {
    const top = topOf(s.scores);
    const best = s.top?.[0];
    const clap = best && best.claps > 1 ? ` A resposta mais aplaudida foi "${best.text}", de ${nameOf(s, best.by)}.` : "";
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "venceu" : "venceram"} o Stop.${clap}` : null;
  },
};

/* ---------- Quem disse isso? ---------- */

const quemDissePool = (ctx: ExtraCtx) => promptsFor(QUEM_DISSE_PROMPTS, ctx);
const quemDisse: ExtraDef<QuemDisseState> = {
  min: QUEM_DISSE_MIN,
  defaults: { ...DEFAULT_QUEM_DISSE_CONFIG },
  config: roundsConfig(2, 12, "perguntas"),
  themes: themesOf(QUEM_DISSE_PROMPTS),
  create: (c, players, ctx) => createQuemDisse({ rounds: Number(c.rounds) }, players, quemDissePool(ctx), ctx.rng),
  act(s, raw, ctx) {
    const a = parse(
      z.object({ type: z.enum(["write", "guess", "open-guess", "reveal", "swap", "next"]), text: z.string().max(200).optional(), ballotId: z.string().max(40).optional(), targetId: z.string().max(64).optional() }),
      raw,
    );
    if (a.type === "write") return reduceQuemDisse(s, { type: "write", playerId: ctx.actorId, text: a.text ?? "" }, quemDissePool(ctx), ctx.rng);
    if (a.type === "guess") return reduceQuemDisse(s, { type: "guess", playerId: ctx.actorId, ballotId: a.ballotId ?? "", targetId: a.targetId ?? "" }, quemDissePool(ctx), ctx.rng);
    hostOnly(ctx);
    return reduceQuemDisse(s, { type: a.type }, quemDissePool(ctx), ctx.rng);
  },
  auto(s, ctx) {
    let next = s;
    if (next.phase === "write") {
      const pending = next.players.filter((p) => !next.answers[p.id] && !ctx.absent.has(p.id));
      if (pending.length === 0 && Object.keys(next.answers).length >= 2) next = reduceQuemDisse(next, { type: "open-guess" }, quemDissePool(ctx), ctx.rng);
    }
    if (next.phase === "guess" && Object.keys(next.guesses).length > 0) {
      const pending = next.players.filter((p) => !guessedAll(next, p.id) && !ctx.absent.has(p.id));
      if (pending.length === 0) next = reduceQuemDisse(next, { type: "reveal" }, quemDissePool(ctx), ctx.rng);
    }
    return next;
  },
  view: (s, viewer) => viewQuemDisseFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "desvendou" : "desvendaram"} a turma no Quem disse isso?.` : null;
  },
};

/* ---------- Dicionário maluco ---------- */

const dicionario: ExtraDef<DicionarioState> = {
  min: DICIONARIO_MIN,
  defaults: { ...DEFAULT_DICIONARIO_CONFIG },
  config: roundsConfig(2, 15, "palavras"),
  themes: [],
  create: (c, players, ctx) => createDicionario({ rounds: Number(c.rounds) }, players, DICIONARIO_WORDS, ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["write", "vote", "open-vote", "reveal", "swap", "next"]), text: z.string().max(240).optional(), optionId: z.string().max(40).optional() }), raw);
    if (a.type === "write") return reduceDicionario(s, { type: "write", playerId: ctx.actorId, text: a.text ?? "" }, DICIONARIO_WORDS, ctx.rng);
    if (a.type === "vote") return reduceDicionario(s, { type: "vote", playerId: ctx.actorId, optionId: a.optionId ?? "" }, DICIONARIO_WORDS, ctx.rng);
    hostOnly(ctx);
    return reduceDicionario(s, { type: a.type }, DICIONARIO_WORDS, ctx.rng);
  },
  auto(s, ctx) {
    let next = s;
    if (next.phase === "write") {
      const pending = next.players.filter((p) => !next.answers[p.id] && !ctx.absent.has(p.id));
      if (pending.length === 0 && Object.keys(next.answers).length >= 1) {
        try {
          next = reduceDicionario(next, { type: "open-vote" }, DICIONARIO_WORDS, ctx.rng);
        } catch {
          // Todo mundo sabia a palavra: quem comanda decide (trocar a palavra).
        }
      }
    }
    if (next.phase === "vote" && Object.keys(next.votes).length > 0) {
      const pending = next.players.filter((p) => !next.votes[p.id] && !ctx.absent.has(p.id) && next.options.some((o) => o.author !== p.id));
      if (pending.length === 0) next = reduceDicionario(next, { type: "reveal" }, DICIONARIO_WORDS, ctx.rng);
    }
    return next;
  },
  view: (s, viewer) => viewDicionarioFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "enganou" : "enganaram"} geral no Dicionário maluco.` : null;
  },
};

/* ---------- Termômetro ---------- */

const termometroPool = (ctx: ExtraCtx) => promptsFor(TERMOMETRO_ITEMS, ctx);
const termometro: ExtraDef<TermometroState> = {
  min: TERMOMETRO_MIN,
  defaults: { ...DEFAULT_TERMOMETRO_CONFIG },
  config: roundsConfig(3, 20, "assuntos"),
  themes: themesOf(TERMOMETRO_ITEMS),
  create: (c, players, ctx) => createTermometro({ rounds: Number(c.rounds) }, players, termometroPool(ctx), ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["set", "reveal", "swap", "skip-target", "next"]), value: z.number().int().min(0).max(10).optional() }), raw);
    if (a.type === "set") return reduceTermometro(s, { type: "set", playerId: ctx.actorId, value: a.value ?? -1 }, termometroPool(ctx), ctx.rng);
    hostOnly(ctx);
    if (a.type === "skip-target") return reduceTermometro(s, { type: "skip-target", absent: [...ctx.absent] }, termometroPool(ctx), ctx.rng);
    return reduceTermometro(s, { type: a.type }, termometroPool(ctx), ctx.rng);
  },
  auto(s, ctx) {
    let next = s;
    if (next.phase === "guess" && ctx.absent.has(next.targetId)) next = reduceTermometro(next, { type: "skip-target", absent: [...ctx.absent] }, termometroPool(ctx), ctx.rng);
    if (next.phase === "guess" && next.values[next.targetId] !== undefined) {
      const pending = next.players.filter((p) => next.values[p.id] === undefined && !ctx.absent.has(p.id));
      if (pending.length === 0) next = reduceTermometro(next, { type: "reveal" }, termometroPool(ctx), ctx.rng);
    }
    return next;
  },
  view: (s, viewer) => viewTermometroFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "leu" : "leram"} melhor a turma no Termômetro.` : null;
  },
};

/* ---------- Emoji Charada ---------- */

const emoji: ExtraDef<EmojiState> = {
  min: EMOJI_MIN,
  defaults: { ...DEFAULT_EMOJI_CONFIG },
  config(c) {
    const rounds = c.rounds;
    const seconds = c.seconds;
    assertRule(typeof rounds === "number" && Number.isInteger(rounds) && rounds >= 3 && rounds <= 20, "rounds", "Escolha de 3 a 20 charadas.");
    assertRule(typeof seconds === "number" && EMOJI_SECONDS.includes(seconds), "seconds", "Tempo por charada inválido.");
    return { rounds, seconds };
  },
  themes: [],
  create: (c, players, ctx) => createEmoji({ rounds: Number(c.rounds), seconds: Number(c.seconds) }, players, EMOJI_PUZZLES, ctx.rng, ctx.now),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["guess", "reveal", "swap", "next"]), text: z.string().max(120).optional() }), raw);
    if (a.type === "guess") return reduceEmoji(s, { type: "guess", playerId: ctx.actorId, text: a.text ?? "", now: ctx.now }, EMOJI_PUZZLES, ctx.rng);
    hostOnly(ctx);
    if (a.type === "reveal") return reduceEmoji(s, { type: "reveal" }, EMOJI_PUZZLES, ctx.rng);
    return reduceEmoji(s, { type: a.type, now: ctx.now }, EMOJI_PUZZLES, ctx.rng);
  },
  auto(s, ctx) {
    if (s.phase !== "guess" || s.solved.length === 0) return s;
    const pending = s.players.filter((p) => !s.solved.includes(p.id) && !ctx.absent.has(p.id));
    return pending.length === 0 ? reduceEmoji(s, { type: "reveal" }, EMOJI_PUZZLES, ctx.rng) : s;
  },
  view: (s, viewer) => viewEmojiFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: (s) => (s.phase === "guess" ? s.deadline : null),
  timeUp: (s) => (s.phase === "guess" ? { ...s, phase: "reveal" } : s),
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "decifrou" : "decifraram"} mais emojis na Emoji Charada.` : null;
  },
};

/* ---------- Bomba-relógio ---------- */

const bomba: ExtraDef<BombaState> = {
  min: BOMBA_MIN,
  defaults: { ...DEFAULT_BOMBA_CONFIG },
  config: roundsConfig(3, 10, "bombas"),
  themes: [],
  create: (c, players, ctx) => createBomba({ rounds: Number(c.rounds) }, players, BOMBA_TOPICS, ctx.rng, ctx.now),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["pass", "next"]) }), raw);
    if (a.type === "pass") return reduceBomba(s, { type: "pass", playerId: ctx.actorId, now: ctx.now, absent: [...ctx.absent] }, BOMBA_TOPICS, ctx.rng);
    hostOnly(ctx);
    return reduceBomba(s, { type: "next", now: ctx.now, absent: [...ctx.absent] }, BOMBA_TOPICS, ctx.rng);
  },
  auto(s, ctx) {
    if (s.phase === "play" && ctx.absent.has(s.holderId)) return reduceBomba(s, { type: "skip-holder", now: ctx.now, absent: [...ctx.absent] }, BOMBA_TOPICS, ctx.rng);
    return s;
  },
  view: (s) => viewBombaFor(s),
  ended: (s) => s.phase === "end",
  deadline: (s) => (s.phase === "play" ? s.explodesAt : null),
  timeUp: (s) => reduceBomba(s, { type: "explode" }, BOMBA_TOPICS, () => 0),
  highlight(s) {
    const max = Math.max(0, ...Object.values(s.losses));
    const worst = Object.keys(s.losses).filter((id) => s.losses[id] === max);
    return max > 0 ? `${joinNames(worst.map((id) => nameOf(s, id)))} ${worst.length === 1 ? "explodiu" : "explodiram"} ${max} ${max === 1 ? "vez" : "vezes"} na Bomba-relógio.` : null;
  },
};

/* ---------- Fake ou fato ---------- */

const fakefato: ExtraDef<FakeFatoState> = {
  min: FAKEFATO_MIN,
  defaults: { ...DEFAULT_FAKEFATO_CONFIG },
  config: roundsConfig(5, 25, "curiosidades"),
  themes: [],
  create: (c, players, ctx) => createFakeFato({ rounds: Number(c.rounds) }, players, FACTS, ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["vote", "reveal", "swap", "next"]), fact: z.boolean().optional() }), raw);
    if (a.type === "vote") return reduceFakeFato(s, { type: "vote", playerId: ctx.actorId, fact: !!a.fact }, FACTS, ctx.rng);
    hostOnly(ctx);
    return reduceFakeFato(s, { type: a.type }, FACTS, ctx.rng);
  },
  auto(s, ctx) {
    if (s.phase !== "vote" || Object.keys(s.votes).length === 0) return s;
    const pending = s.players.filter((p) => s.votes[p.id] === undefined && !ctx.absent.has(p.id));
    return pending.length === 0 ? reduceFakeFato(s, { type: "reveal" }, FACTS, ctx.rng) : s;
  },
  view: (s, viewer) => viewFakeFatoFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} não ${top.length === 1 ? "caiu" : "caíram"} em fake nenhum no Fake ou fato.` : null;
  },
};

/* ---------- Concordo ou discordo ---------- */

const concordoPool = (ctx: ExtraCtx) => promptsFor(CONCORDO_PROMPTS, ctx);
const concordo: ExtraDef<ConcordoState> = {
  min: CONCORDO_MIN,
  defaults: { ...DEFAULT_CONCORDO_CONFIG },
  config: roundsConfig(3, 20, "frases"),
  themes: themesOf(CONCORDO_PROMPTS),
  create: (c, players, ctx) => createConcordo({ rounds: Number(c.rounds) }, players, concordoPool(ctx), ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["answer", "reveal", "swap", "next"]), agree: z.boolean().optional(), guess: z.number().int().min(0).max(50).optional() }), raw);
    if (a.type === "answer") return reduceConcordo(s, { type: "answer", playerId: ctx.actorId, agree: !!a.agree, guess: a.guess ?? -1 }, concordoPool(ctx), ctx.rng);
    hostOnly(ctx);
    return reduceConcordo(s, { type: a.type }, concordoPool(ctx), ctx.rng);
  },
  auto(s, ctx) {
    if (s.phase !== "vote" || Object.keys(s.opinions).length === 0) return s;
    const pending = s.players.filter((p) => s.opinions[p.id] === undefined && !ctx.absent.has(p.id));
    return pending.length === 0 ? reduceConcordo(s, { type: "reveal" }, concordoPool(ctx), ctx.rng) : s;
  },
  view: (s, viewer) => viewConcordoFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "leu" : "leram"} a turma como ninguém no Concordo ou discordo.` : null;
  },
};

/* ---------- Pensou igual ---------- */

const pensaPool = (ctx: ExtraCtx) => promptsFor(PENSA_PROMPTS, ctx);
const pensa: ExtraDef<PensaState> = {
  min: PENSA_MIN,
  defaults: { ...DEFAULT_PENSA_CONFIG },
  config: roundsConfig(3, 20, "pedidos"),
  themes: themesOf(PENSA_PROMPTS),
  create: (c, players, ctx) => createPensa({ rounds: Number(c.rounds) }, players, pensaPool(ctx), ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["write", "reveal", "swap", "next"]), text: z.string().max(80).optional() }), raw);
    if (a.type === "write") return reducePensa(s, { type: "write", playerId: ctx.actorId, text: a.text ?? "" }, pensaPool(ctx), ctx.rng);
    hostOnly(ctx);
    return reducePensa(s, { type: a.type }, pensaPool(ctx), ctx.rng);
  },
  auto(s, ctx) {
    if (s.phase !== "write" || Object.keys(s.answers).length < 2) return s;
    const pending = s.players.filter((p) => s.answers[p.id] === undefined && !ctx.absent.has(p.id));
    return pending.length === 0 ? reducePensa(s, { type: "reveal" }, pensaPool(ctx), ctx.rng) : s;
  },
  view: (s, viewer) => viewPensaFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "pensou" : "pensaram"} igual à turma no Pensou igual.` : null;
  },
};

/* ---------- Palavra proibida ---------- */

const tabu: ExtraDef<TabuState> = {
  min: TABU_MIN,
  defaults: { ...DEFAULT_TABU_CONFIG },
  config(c) {
    const rounds = c.rounds;
    const seconds = c.seconds;
    assertRule(typeof rounds === "number" && Number.isInteger(rounds) && rounds >= 1 && rounds <= 3, "rounds", "Cada um descreve de 1 a 3 vezes.");
    assertRule(typeof seconds === "number" && TABU_SECONDS.includes(seconds), "seconds", "Tempo por vez inválido.");
    return { rounds, seconds };
  },
  themes: [],
  create: (c, players, ctx) => createTabu({ rounds: Number(c.rounds), seconds: Number(c.seconds) }, players, TABU_CARDS, ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["start", "hit", "skip", "buzz", "next", "pass-turn"]), guesserId: z.string().max(64).optional() }), raw);
    const absent = [...ctx.absent];
    if (a.type === "buzz") {
      assertRule(s.deadline !== null && ctx.now <= s.deadline + 1000, "phase", "O tempo acabou.");
      return reduceTabu(s, { type: "buzz", playerId: ctx.actorId }, TABU_CARDS, ctx.rng);
    }
    if (a.type === "start") {
      assertRule(ctx.actorId === s.describerId || ctx.isHost, "forbidden", "Só quem vai descrever começa.");
      return reduceTabu(s, { type: "start", now: ctx.now }, TABU_CARDS, ctx.rng);
    }
    if (a.type === "hit" || a.type === "skip") {
      assertRule(ctx.actorId === s.describerId, "forbidden", "Só quem está descrevendo marca.");
      assertRule(s.deadline !== null && ctx.now <= s.deadline + 1000, "phase", "O tempo acabou.");
      return reduceTabu(s, a.type === "hit" ? { type: "hit", guesserId: a.guesserId ?? "" } : { type: "skip" }, TABU_CARDS, ctx.rng);
    }
    hostOnly(ctx);
    if (a.type === "pass-turn") return reduceTabu(s, { type: "pass-turn", absent }, TABU_CARDS, ctx.rng);
    return reduceTabu(s, { type: "next", absent }, TABU_CARDS, ctx.rng);
  },
  auto(s, ctx) {
    // Quem ia descrever saiu antes de começar: passa a vez.
    if (s.phase === "ready" && ctx.absent.has(s.describerId)) return reduceTabu(s, { type: "pass-turn", absent: [...ctx.absent] }, TABU_CARDS, ctx.rng);
    return s;
  },
  view: (s, viewer) => viewTabuFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: (s) => (s.phase === "play" ? s.deadline : null),
  timeUp: (s) => reduceTabu(s, { type: "time-up" }, TABU_CARDS, () => 0),
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "mandou" : "mandaram"} bem na Palavra proibida.` : null;
  },
};

/* ---------- Verdade ou desafio ---------- */

const verdadePool = (ctx: ExtraCtx) => {
  const chosen = VD_CARDS.filter((c) => ctx.themes.includes(c.theme));
  return chosen.some((c) => c.kind === "verdade") && chosen.some((c) => c.kind === "desafio") ? chosen : VD_CARDS.filter((c) => c.theme === "vd-leve");
};
const verdade: ExtraDef<VerdadeState> = {
  min: VERDADE_MIN,
  defaults: { ...DEFAULT_VERDADE_CONFIG },
  config: roundsConfig(1, 5, "vezes"),
  themes: ["vd-leve", "vd-junto", "vd-palco", "vd-ousado"],
  defaultThemes: ["vd-leve", "vd-junto", "vd-palco"],
  create: (c, players, ctx) => createVerdade({ rounds: Number(c.rounds) }, players, ctx.rng),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["choose", "swap", "vote", "close", "next", "pass-turn"]), kind: z.enum(["verdade", "desafio"]).optional(), ok: z.boolean().optional() }), raw);
    const absent = [...ctx.absent];
    if (a.type === "vote") return reduceVerdade(s, { type: "vote", playerId: ctx.actorId, ok: !!a.ok }, verdadePool(ctx), ctx.rng);
    if (a.type === "choose" || a.type === "swap") {
      assertRule(ctx.actorId === s.playerId || ctx.isHost, "forbidden", "Só quem está na vez escolhe.");
      return reduceVerdade(s, a.type === "choose" ? { type: "choose", kind: a.kind ?? "verdade" } : { type: "swap" }, verdadePool(ctx), ctx.rng);
    }
    hostOnly(ctx);
    if (a.type === "close") return reduceVerdade(s, { type: "close" }, verdadePool(ctx), ctx.rng);
    if (a.type === "pass-turn") return reduceVerdade(s, { type: "pass-turn", absent }, verdadePool(ctx), ctx.rng);
    return reduceVerdade(s, { type: "next", absent }, verdadePool(ctx), ctx.rng);
  },
  auto(s, ctx) {
    if (verdadeAllVoted(s, ctx.absent)) return closeVerdade(s);
    if (s.phase === "choose" && ctx.absent.has(s.playerId)) return reduceVerdade(s, { type: "pass-turn", absent: [...ctx.absent] }, verdadePool(ctx), ctx.rng);
    return s;
  },
  view: (s, viewer) => viewVerdadeFor(s, viewer),
  ended: (s) => s.phase === "end",
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} não ${top.length === 1 ? "amarelou" : "amarelaram"} no Verdade ou desafio.` : null;
  },
};

/* ---------- Truco ---------- */

const truco: ExtraDef<TrucoState> = {
  min: TRUCO_MIN,
  defaults: { ...DEFAULT_TRUCO_CONFIG },
  config(c) {
    const variant = c.variant;
    const seconds = c.seconds;
    assertRule(variant === "paulista" || variant === "mineiro", "variant", "Escolha Paulista ou Mineiro.");
    assertRule(typeof seconds === "number" && TRUCO_SECONDS.includes(seconds), "seconds", "Tempo por jogada inválido.");
    return { variant, seconds };
  },
  themes: [],
  create: (c, players, ctx) => createTruco({ variant: c.variant === "mineiro" ? "mineiro" : "paulista", seconds: Number(c.seconds) }, players, ctx.rng, ctx.now),
  act(s, raw, ctx) {
    const a = parse(
      z.object({
        type: z.enum(["play", "truco", "answer", "eleven", "signal", "say"]),
        index: z.number().int().min(0).max(2).optional(),
        covered: z.boolean().optional(),
        choice: z.enum(["accept", "run", "raise"]).optional(),
        play: z.boolean().optional(),
        idx: z.number().int().min(0).max(Math.max(TRUCO_SAYS.length, TRUCO_SIGNALS.length)).optional(),
      }),
      raw,
    );
    const base = { playerId: ctx.actorId, now: ctx.now };
    switch (a.type) {
      case "play":
        return reduceTruco(s, { type: "play", ...base, index: a.index ?? 0, covered: !!a.covered }, ctx.rng);
      case "truco":
        return reduceTruco(s, { type: "truco", ...base }, ctx.rng);
      case "answer":
        return reduceTruco(s, { type: "answer", ...base, choice: a.choice ?? "accept" }, ctx.rng);
      case "eleven":
        return reduceTruco(s, { type: "eleven", ...base, play: !!a.play }, ctx.rng);
      case "signal":
        return reduceTruco(s, { type: "signal", ...base, idx: a.idx ?? 0 }, ctx.rng);
      case "say":
        return reduceTruco(s, { type: "say", ...base, idx: a.idx ?? 0 }, ctx.rng);
    }
  },
  auto: (s, ctx) => reduceTruco(s, { type: "auto", now: ctx.now, absent: [...ctx.absent] }, ctx.rng),
  view: (s, viewer) => viewTrucoFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: (s) => (s.phase === "end" ? null : s.deadline),
  timeUp: (s, ctx) => reduceTruco(s, { type: "time-up", now: ctx.now }, ctx.rng),
  highlight(s) {
    const win = s.teamScores[0] >= s.teamScores[1] ? 0 : 1;
    const names = s.seats.filter((_, i) => i % 2 === win).map((id) => nameOf(s, id));
    const maxRun = Math.max(0, ...Object.values(s.stats.runs));
    const chicken = maxRun > 0 ? Object.keys(s.stats.runs).find((id) => s.stats.runs[id] === maxRun) : null;
    return `${joinNames(names)} ${names.length === 1 ? "ganhou" : "ganharam"} o truco por ${s.teamScores[win]} a ${s.teamScores[win === 0 ? 1 : 0]}.${chicken ? ` ${nameOf(s, chicken)} correu ${maxRun} ${maxRun === 1 ? "vez" : "vezes"} 🐔` : ""}`;
  },
};

/* ---------- Duelo de guitarra ---------- */

const guitarra: ExtraDef<GuitarraState> = {
  min: GUITARRA_MIN,
  defaults: { ...DEFAULT_GUITARRA_CONFIG },
  config(c) {
    const { rounds, level, mode } = c;
    const playlist = c.playlist ?? "riffs";
    assertRule(typeof rounds === "number" && Number.isInteger(rounds) && rounds >= 1 && rounds <= 15, "rounds", "Escolha de 1 a 15 músicas.");
    assertRule(level === "facil" || level === "medio" || level === "dificil", "level", "Dificuldade inválida.");
    assertRule(mode === "x1" || mode === "todos", "mode", "Modo inválido.");
    assertRule(playlist === "riffs" || playlist === "classicos" || playlist === "minha", "playlist", "Escolha de onde vêm as músicas.");
    return { rounds, level, mode, playlist };
  },
  themes: [],
  create: (c, players, ctx) =>
    createGuitarra(
      { rounds: Number(c.rounds), level: c.level as GuitarraState["config"]["level"], mode: c.mode === "todos" ? "todos" : "x1", playlist: c.playlist === "classicos" || c.playlist === "minha" ? c.playlist : "riffs" },
      players,
      SONG_NAMES,
      ctx.rng,
      ctx.now,
    ),
  act(s, raw, ctx) {
    const n = z.number().int().min(0).max(1_000_000);
    if ((raw as { type?: unknown } | null)?.type === "song") {
      // Só quem comanda escolhe a música; vêm só as notas (o áudio fica no aparelho dele).
      hostOnly(ctx);
      const song = parse(
        z.object({
          type: z.literal("song"),
          name: z.string().max(200),
          key: z.string().max(40),
          notes: z.string().max(40_000),
          durationMs: z.number().int().min(0).max(10 * 60_000),
          bpm: z.number().min(0).max(300),
          beatOffset: z.number().min(0).max(10_000),
        }),
        raw,
      );
      return reduceGuitarra(s, { type: "song", now: ctx.now, name: song.name, custom: { key: song.key, notes: song.notes, durationMs: song.durationMs, bpm: song.bpm, beatOffset: song.beatOffset } }, SONG_NAMES, ctx.rng);
    }
    const a = parse(
      z.object({
        type: z.enum(["progress", "cheer", "next"]),
        score: n.optional(),
        combo: n.optional(),
        best: n.optional(),
        hits: n.optional(),
        perfect: n.optional(),
        misses: n.optional(),
        done: z.boolean().optional(),
        target: z.string().max(64).optional(),
        kind: z.enum(["fire", "tomato"]).optional(),
        n: z.number().int().min(1).max(20).optional(),
      }),
      raw,
    );
    if (a.type === "progress") {
      const live = { score: a.score ?? 0, combo: a.combo ?? 0, best: a.best ?? 0, hits: a.hits ?? 0, perfect: a.perfect ?? 0, misses: a.misses ?? 0, done: a.done };
      return reduceGuitarra(s, { type: "progress", playerId: ctx.actorId, now: ctx.now, live }, SONG_NAMES, ctx.rng);
    }
    if (a.type === "cheer") return reduceGuitarra(s, { type: "cheer", playerId: ctx.actorId, target: a.target ?? "", kind: a.kind ?? "fire", n: a.n ?? 1 }, SONG_NAMES, ctx.rng);
    hostOnly(ctx);
    return reduceGuitarra(s, { type: "next", now: ctx.now, absent: [...ctx.absent] }, SONG_NAMES, ctx.rng);
  },
  auto: (s, ctx) => reduceGuitarra(s, { type: "auto", now: ctx.now, absent: [...ctx.absent] }, SONG_NAMES, ctx.rng),
  view: (s, viewer) => viewGuitarraFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: guitarraDeadline,
  timeUp: (s, ctx) => reduceGuitarra(s, { type: "time-up", now: ctx.now, absent: [...ctx.absent] }, SONG_NAMES, ctx.rng),
  highlight(s) {
    if (s.config.mode === "x1") {
      const king = Object.keys(s.wins).sort((a, b) => (s.wins[b] ?? 0) - (s.wins[a] ?? 0) || (s.bestStreak[b] ?? 0) - (s.bestStreak[a] ?? 0))[0];
      if (!king || !s.wins[king]) return null;
      const st = s.bestStreak[king] ?? 0;
      return `${nameOf(s, king)} foi o rei da guitarra com ${s.wins[king]} ${s.wins[king] === 1 ? "duelo vencido" : "duelos vencidos"}${st >= 3 ? ` (${st} seguidos 🔥)` : ""}.`;
    }
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "detonou" : "detonaram"} no Duelo de guitarra.` : null;
  },
};

/* ---------- Batalha de DJ ---------- */

const djBattle: ExtraDef<DjBattleState> = {
  min: DJ_BATTLE_MIN,
  defaults: { ...DEFAULT_DJ_BATTLE_CONFIG },
  config(c) {
    const { rounds, seconds, mode } = c;
    assertRule(typeof rounds === "number" && Number.isInteger(rounds) && rounds >= 1 && rounds <= 3, "rounds", "Cada um pode ser DJ de 1 a 3 vezes.");
    assertRule(seconds === 60 || seconds === 90 || seconds === 120, "seconds", "Escolha 60, 90 ou 120 segundos por set.");
    assertRule(mode === "batalha" || mode === "festa", "mode", "Modo inválido.");
    return { rounds, seconds, mode };
  },
  themes: [],
  create: (c, players, ctx) => createDjBattle({ rounds: Number(c.rounds), seconds: Number(c.seconds), mode: c.mode === "festa" ? "festa" : "batalha" }, players, ctx.actorId, ctx.now),
  act(s, raw, ctx) {
    const a = parse(
      z.object({
        type: z.enum(["start", "progress", "cheer", "request", "answer", "end-set", "vote", "next"]),
        points: z.number().min(0).max(10_000_000).optional(),
        peak: z.number().min(0).max(1000).optional(),
        drops: z.number().min(0).max(10_000).optional(),
        mixes: z.number().min(0).max(10_000).optional(),
        onBeat: z.number().min(0).max(1000).optional(),
        fire: z.number().int().min(0).max(20).optional(),
        tomato: z.number().int().min(0).max(20).optional(),
        drop: z.number().int().min(0).max(20).optional(),
        text: z.string().max(200).optional(),
        id: z.number().int().min(0).max(1_000_000).optional(),
        ok: z.boolean().optional(),
        stars: z.number().int().min(1).max(5).optional(),
      }),
      raw,
    );
    const absent = [...ctx.absent];
    switch (a.type) {
      case "start":
        return reduceDjBattle(s, { type: "start", playerId: ctx.actorId, now: ctx.now });
      case "progress":
        return reduceDjBattle(s, { type: "progress", playerId: ctx.actorId, now: ctx.now, live: { points: a.points ?? 0, peak: a.peak ?? 0, drops: a.drops ?? 0, mixes: a.mixes ?? 0, onBeat: a.onBeat ?? 0 } });
      case "cheer":
        return reduceDjBattle(s, { type: "cheer", playerId: ctx.actorId, counts: { fire: a.fire, tomato: a.tomato, drop: a.drop } });
      case "request":
        return reduceDjBattle(s, { type: "request", playerId: ctx.actorId, text: a.text ?? "" });
      case "answer":
        return reduceDjBattle(s, { type: "answer", playerId: ctx.actorId, id: a.id ?? -1, ok: a.ok ?? false });
      case "end-set":
        return reduceDjBattle(s, { type: "end-set", playerId: ctx.actorId, isHost: ctx.isHost, now: ctx.now, absent });
      case "vote":
        return reduceDjBattle(s, { type: "vote", playerId: ctx.actorId, stars: a.stars ?? 0, now: ctx.now, absent });
      default:
        hostOnly(ctx);
        return reduceDjBattle(s, { type: "next", now: ctx.now });
    }
  },
  auto: (s, ctx) => reduceDjBattle(s, { type: "auto", now: ctx.now, absent: [...ctx.absent] }),
  view: (s, viewer) => viewDjBattleFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: djBattleDeadline,
  timeUp: (s, ctx) => reduceDjBattle(s, { type: "time-up", now: ctx.now, absent: [...ctx.absent] }),
  highlight(s) {
    const best = bestDjSet(s);
    if (!best || best.stars <= 0) return null;
    return `${nameOf(s, best.dj)} fez o set da noite: nota ${best.stars.toLocaleString("pt-BR")} ⭐ e ${best.crowd.fire} 🔥 da galera.`;
  },
};

/* ---------- Corrida de digitação ---------- */

const digita: ExtraDef<DigitaState> = {
  min: DIGITA_MIN,
  defaults: { ...DEFAULT_DIGITA_CONFIG },
  config: roundsConfig(1, 10, "corridas"),
  themes: [],
  create: (c, players, ctx) => createDigita({ rounds: Number(c.rounds) }, players, RACE_TEXTS, ctx.rng, ctx.now),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["progress", "next"]), words: z.number().int().min(0).max(500).optional(), errors: z.number().int().min(0).max(9999).optional() }), raw);
    if (a.type === "progress") return reduceDigita(s, { type: "progress", playerId: ctx.actorId, now: ctx.now, words: a.words ?? 0, errors: a.errors ?? 0 }, RACE_TEXTS, ctx.rng);
    hostOnly(ctx);
    return reduceDigita(s, { type: "next", now: ctx.now }, RACE_TEXTS, ctx.rng);
  },
  auto: (s, ctx) => reduceDigita(s, { type: "auto", now: ctx.now, absent: [...ctx.absent] }, RACE_TEXTS, ctx.rng),
  view: (s, viewer) => viewDigitaFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: digitaDeadline,
  timeUp: (s, ctx) => reduceDigita(s, { type: "time-up", now: ctx.now }, RACE_TEXTS, ctx.rng),
  highlight(s) {
    const fast = Object.keys(s.best).sort((a, b) => (s.best[b] ?? 0) - (s.best[a] ?? 0))[0];
    return fast && s.best[fast] ? `${nameOf(s, fast)} foi o dedo mais rápido da Corrida de digitação: ${s.best[fast]} palavras por minuto.` : null;
  },
};

/* ---------- Bingo da Bola ---------- */

const bingoBola: ExtraDef<BingoState> = {
  min: 2,
  defaults: { seconds: DEFAULT_BINGO_CONFIG.seconds },
  config(c) {
    const seconds = Number(c.seconds);
    assertRule(BINGO_SECONDS.includes(seconds), "seconds", "Escolha o tempo para cada jogador.");
    return { seconds };
  },
  themes: [],
  create: (c, players, ctx) => createBingo({ ...DEFAULT_BINGO_CONFIG, seconds: Number(c.seconds) }, players, ctx.rng, ctx.now),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["pick", "next"]), cell: z.number().int().min(0).max(15).nullable().optional() }), raw);
    if (a.type === "pick") {
      const next = reduceBingo(s, { type: "pick", playerId: ctx.actorId, cell: a.cell ?? null, now: ctx.now });
      return reduceBingo(next, { type: "auto", now: ctx.now, absent: [...ctx.absent] });
    }
    hostOnly(ctx);
    return reduceBingo(s, { type: "next", now: ctx.now });
  },
  auto: (s, ctx) => reduceBingo(s, { type: "auto", now: ctx.now, absent: [...ctx.absent] }),
  view: (s, viewer) => viewBingoFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: (s) => s.deadline,
  timeUp: (s, ctx) => reduceBingo(s, { type: "time-up", now: ctx.now }),
  highlight(s) {
    if (s.firstLine) return `${nameOf(s, s.firstLine)} gritou BINGO primeiro no Bingo da Bola.`;
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "montou" : "montaram"} a melhor cartela do Bingo da Bola.` : null;
  },
};

/* ---------- Grade da Bola ---------- */

const gradeBola: ExtraDef<GradeState> = {
  min: 2,
  defaults: { ...DEFAULT_GRADE_CONFIG },
  config(c) {
    const rounds = Number(c.rounds);
    const seconds = Number(c.seconds);
    assertRule(Number.isInteger(rounds) && rounds >= 1 && rounds <= 5, "rounds", "Escolha de 1 a 5 grades.");
    assertRule(GRADE_SECONDS.includes(seconds), "seconds", "Escolha o tempo de cada jogada.");
    return { rounds, seconds };
  },
  themes: [],
  create: (c, players, ctx) => createGrade({ rounds: Number(c.rounds), seconds: Number(c.seconds) }, players, ctx.rng, ctx.now),
  act(s, raw, ctx) {
    const a = parse(z.object({ type: z.enum(["answer", "pass", "next"]), cell: z.number().int().min(0).max(8).optional(), fid: z.string().max(64).optional() }), raw);
    if (a.type === "answer") {
      assertRule(a.cell !== undefined && !!a.fid && FOOTBALLER_BY_ID.has(a.fid), "bad-action", "Escolha um quadrado e um jogador da lista.");
      return reduceGrade(s, { type: "answer", playerId: ctx.actorId, cell: a.cell, fid: a.fid, now: ctx.now }, ctx.rng);
    }
    if (a.type === "pass") return reduceGrade(s, { type: "pass", playerId: ctx.actorId, now: ctx.now }, ctx.rng);
    hostOnly(ctx);
    return reduceGrade(s, { type: "next", now: ctx.now }, ctx.rng);
  },
  auto(s, ctx) {
    // Time da vez sem ninguém na sala: passa a vez sozinho.
    const team = s.teams[s.turn as 0 | 1];
    if (s.phase === "play" && !s.solo && team.length > 0 && team.every((id) => ctx.absent.has(id))) return reduceGrade(s, { type: "pass", playerId: team[0]!, now: ctx.now }, ctx.rng);
    return s;
  },
  view: (s, viewer) => viewGradeFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: (s) => s.deadline,
  timeUp: (s, ctx) => reduceGrade(s, { type: "time-up", now: ctx.now }, ctx.rng),
  highlight(s) {
    const [a, b] = s.wins;
    if (a === b) return `A Grade da Bola terminou empatada: ${a} a ${b}.`;
    const w = a > b ? 0 : 1;
    return `O Time ${w === 0 ? "Amarelo" : "Azul"} venceu a Grade da Bola por ${Math.max(a, b)} a ${Math.min(a, b)}.`;
  },
};

/* ---------- Respostas Sem Perguntas ---------- */

const rspEnv = (ctx: ExtraCtx): RspEnv => ({ now: ctx.now, absent: ctx.absent, online: ctx.online });
const rspPool = (s: RspState | null, c: ExtraConfig, ctx: ExtraCtx) => rspDeck(RSP_CARDS, ctx.themes, (s?.config.level ?? c.level) as RspLevel, Number(s?.config.rounds ?? c.rounds));
const rspHigh = (s: RspState) => {
  const best = s.players
    .map((p) => ({ p, st: s.stats[p.id] }))
    .filter((x) => x.st?.best)
    .sort((a, b) => a.st!.bestFrac! - b.st!.bestFrac!)[0];
  return best ? ` ${best.p.name} matou uma com só ${best.st!.best!.revealed} de ${best.st!.best!.total} palavras à mostra.` : "";
};
const respostas: ExtraDef<RspState> = {
  min: RSP_MIN,
  defaults: { ...DEFAULT_RSP_CONFIG, maxPlayers: 12 },
  config(c) {
    const rounds = Number(c.rounds);
    const seconds = Number(c.seconds);
    const maxPlayers = Number(c.maxPlayers ?? 12);
    assertRule(Number.isInteger(rounds) && rounds >= 3 && rounds <= 15, "rounds", "Escolha de 3 a 15 rodadas.");
    assertRule(RSP_SECONDS.includes(seconds), "seconds", "Tempo por vez inválido.");
    assertRule(RSP_MODES.includes(c.mode as RspMode), "mode", "Modo de jogo inválido.");
    assertRule(RSP_LEVELS.includes(c.level as RspLevel), "level", "Dificuldade inválida.");
    assertRule([2, 4, 6, 8, 10, 12].includes(maxPlayers), "maxPlayers", "Escolha o máximo de jogadores.");
    return { rounds, seconds, mode: c.mode as RspMode, level: c.level as RspLevel, offTurn: c.offTurn === true || c.offTurn === "true", maxPlayers };
  },
  themes: RSP_THEMES.map((t) => t.id),
  create: (c, players, ctx) =>
    createRsp(
      { rounds: Number(c.rounds), seconds: Number(c.seconds), mode: c.mode as RspMode, level: c.level as RspLevel, offTurn: c.offTurn === true || c.offTurn === "true" },
      players,
      rspPool(null, c, ctx),
      ctx.rng,
      rspEnv(ctx),
      ctx.seen,
    ),
  act(s, raw, ctx) {
    const a = parse(
      z.object({
        type: z.enum(["pick", "guess", "skip", "skip-idle", "ping"]),
        index: z.number().int().min(0).max(60).optional(),
        turn: z.number().int().min(0).max(1_000_000).optional(),
        text: z.string().max(200).optional(),
      }),
      raw,
    );
    const pool = rspPool(s, {}, ctx);
    const env = rspEnv(ctx);
    switch (a.type) {
      case "pick":
        return reduceRsp(s, { type: "pick", playerId: ctx.actorId, index: a.index ?? -1, turn: a.turn ?? -1 }, pool, ctx.rng, env);
      case "guess":
        return reduceRsp(s, { type: "guess", playerId: ctx.actorId, text: a.text ?? "" }, pool, ctx.rng, env);
      case "skip":
        // "skip", e não "pass": o esquema de ações da sala já tem um "pass" (de outro jogo) que descartaria o `turn`.
        return reduceRsp(s, { type: "pass", playerId: ctx.actorId, turn: a.turn ?? -1 }, pool, ctx.rng, env);
      case "skip-idle":
        return reduceRsp(s, { type: "skip-idle", turn: a.turn ?? -1 }, pool, ctx.rng, env);
      case "ping":
        // Só acorda a partida (ver `auto`): usado na tela de espera por reconexão.
        return s;
    }
  },
  auto: (s, ctx) => reduceRsp(s, { type: "auto" }, rspPool(s, {}, ctx), ctx.rng, rspEnv(ctx)),
  view: (s, viewer) => viewRspFor(s, viewer),
  ended: (s) => s.phase === "end",
  deadline: (s) => (s.phase === "end" ? null : s.deadline),
  timeUp: (s, ctx) => reduceRsp(s, { type: "time-up" }, rspPool(s, {}, ctx), ctx.rng, rspEnv(ctx)),
  highlight(s) {
    const top = topOf(s.scores);
    return top.length ? `${joinNames(top.map((id) => nameOf(s, id)))} ${top.length === 1 ? "foi o Mestre" : "foram os Mestres"} das Perguntas.${rspHigh(s)}` : null;
  },
};

/* ---------- Timinho: Hora da Convocação ---------- */

const nota10 = z.number().int().min(0).max(10);
const timinhoAction = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("criar"),
    apelido: z.string().max(200),
    frase: z.string().max(400),
    poder: z.enum(PODER_IDS).nullable(),
    acessorios: z.array(z.enum(ACESSORIO_IDS)).max(4),
    parcial: z.boolean().optional(),
  }),
  z.object({ type: z.literal("avaliar"), voto: z.object({ nota: nota10, chute: nota10, marcacao: nota10, folego: nota10 }) }),
  z.object({
    type: z.literal("time"),
    jogadas: z.array(z.discriminatedUnion("type", [z.object({ type: z.literal("dado") }), z.object({ type: z.literal("trocar") }), z.object({ type: z.literal("escalar"), carta: z.string().max(40), vaga: z.enum(VAGAS) })])).max(JOGADAS_MAX),
    parcial: z.boolean().optional(),
  }),
  z.object({ type: z.literal("seguir") }),
]);
const convEnv = (ctx: ExtraCtx) => ({ now: ctx.now, absent: ctx.absent });
/** Um jogo só, dois momentos: criar as figurinhas (Hora da Convocação) e o mata-mata dos times. */
export type TiminhoState = ConvState | CopaState;
export const ehCopa = (s: TiminhoState): s is CopaState => "modo" in s;
const timinho: ExtraDef<TiminhoState> = {
  min: CONV_MIN,
  defaults: { ...DEFAULT_CONV_CONFIG, modo: "convocar" },
  config(c) {
    const { rounds } = roundsConfig(1, RODADAS_MAX, "rodadas")(c);
    const epocas = lerEpocas(String(c.epocas ?? ""));
    assertRule(epocas.length >= EPOCAS_MIN && epocas.length <= EPOCAS_MAX, "epocas", `Escolha de ${EPOCAS_MIN} a ${EPOCAS_MAX} épocas.`);
    const modo = c.modo ?? "convocar";
    assertRule(modo === "convocar" || modo === "copa", "modo", "Escolha entre a convocação e o mata-mata.");
    return { rounds: rounds!, epocas: epocas.join("|"), modo };
  },
  themes: [],
  create: (c, players, ctx) =>
    c.modo === "copa" ? createCopa(players, ctx.baralho ?? null, convEnv(ctx), ctx.rng) : createConvocacao({ rounds: Number(c.rounds), epocas: lerEpocas(String(c.epocas)) }, players, ctx.baralho ?? null, ctx.rng),
  act(s, raw, ctx) {
    const a = parse(timinhoAction, raw);
    if (a.type === "seguir") {
      hostOnly(ctx);
      return ehCopa(s) ? reduceCopa(s, a, convEnv(ctx)) : reduceConvocacao(s, a, convEnv(ctx), ctx.rng);
    }
    if (a.type === "time") {
      assertRule(ehCopa(s), "phase", "O mata-mata não está valendo agora.");
      return reduceCopa(s, { ...a, playerId: ctx.actorId }, convEnv(ctx));
    }
    assertRule(!ehCopa(s), "phase", "A convocação não está valendo agora.");
    return reduceConvocacao(s, { ...a, playerId: ctx.actorId }, convEnv(ctx), ctx.rng);
  },
  auto: (s, ctx) => (ehCopa(s) ? reduceCopa(s, { type: "auto" }, convEnv(ctx)) : reduceConvocacao(s, { type: "auto" }, convEnv(ctx), ctx.rng)),
  timeUp: (s, ctx) => (ehCopa(s) ? reduceCopa(s, { type: "time-up" }, convEnv(ctx)) : reduceConvocacao(s, { type: "time-up" }, convEnv(ctx), ctx.rng)),
  deadline: (s) => s.deadline,
  view: (s, viewer) => (ehCopa(s) ? viewCopaFor(s, viewer) : viewConvocacaoFor(s, viewer)),
  ended: (s) => s.phase === "end",
  // Sem citar figurinha: a retrospectiva guarda a frase, e um veto não alcançaria a cópia.
  highlight(s) {
    if (!ehCopa(s)) return s.baralho.figurinhas.length > 0 ? `A turma já convocou ${s.baralho.figurinhas.length} figurinhas no ${TIMINHO.name}.` : null;
    const c = campeaoDe(s);
    return !c ? null : inventado(c) ? `Um time inventado ganhou o mata-mata do ${TIMINHO.name}.` : `O time de ${nameOf(s, c)} ganhou o mata-mata do ${TIMINHO.name}.`;
  },
};
/** O veto não respeita fase nem vez: vale a qualquer hora, nos dois momentos do jogo. */
export function vetarNoTiminho(s: TiminhoState, a: { playerId: string; id: string; porAusente?: boolean }, ctx: Pick<ExtraCtx, "now" | "absent" | "rng">): TiminhoState {
  const env = { now: ctx.now, absent: ctx.absent };
  return ehCopa(s) ? reduceCopa(s, { type: "vetar", ...a }, env) : reduceConvocacao(s, { type: "vetar", ...a }, env, ctx.rng);
}

export const EXTRA: Record<ExtraGame, ExtraDef> = {
  respostas: respostas as unknown as ExtraDef,
  provavel: provavel as unknown as ExtraDef,
  "eu-nunca": euNunca as unknown as ExtraDef,
  complete: withCheck(complete, {
    items: (s) => s.ballot.map((b) => ({ id: b.id, by: [b.author], text: b.text })),
    prompt: (s) => s.prompt.text,
    time: { base: 12, each: 3, max: 40 },
  }) as unknown as ExtraDef,
  desenha: desenha as unknown as ExtraDef,
  telefone: telefone as unknown as ExtraDef,
  sexo: sexo as unknown as ExtraDef,
  stop: stop as unknown as ExtraDef,
  // Aqui cada resposta puxa uma história: mais tempo por cartão.
  "quem-disse": withCheck(quemDisse, {
    items: (s) => s.ballot.map((b) => ({ id: b.id, by: [b.author], text: b.text })),
    prompt: (s) => s.prompt.text,
    time: { base: 15, each: 5, max: 60 },
  }) as unknown as ExtraDef,
  dicionario: withCheck(dicionario, {
    items: (s) => s.options.flatMap((o) => (o.author ? [{ id: o.id, by: [o.author], text: o.text }] : [])),
    cards: (s) => s.options.length,
    prompt: (s) => `O que é ${s.word.word}?`,
    time: { base: 12, each: 4, max: 45 },
  }) as unknown as ExtraDef,
  termometro: termometro as unknown as ExtraDef,
  emoji: emoji as unknown as ExtraDef,
  bomba: bomba as unknown as ExtraDef,
  fakefato: fakefato as unknown as ExtraDef,
  concordo: concordo as unknown as ExtraDef,
  pensa: withCheck(pensa, {
    items: (s) => pensaGroups(s.answers).map((g) => ({ id: g.key, by: g.ids, text: g.label })),
    prompt: (s) => s.item.text,
    time: { base: 10, each: 2, max: 30 },
  }) as unknown as ExtraDef,
  tabu: tabu as unknown as ExtraDef,
  verdade: verdade as unknown as ExtraDef,
  truco: truco as unknown as ExtraDef,
  guitarra: guitarra as unknown as ExtraDef,
  dj: djBattle as unknown as ExtraDef,
  digita: digita as unknown as ExtraDef,
  "bingo-bola": bingoBola as unknown as ExtraDef,
  "grade-bola": gradeBola as unknown as ExtraDef,
  timinho: timinho as unknown as ExtraDef,
};

export const EXTRA_DEFAULT_CONFIG = Object.fromEntries(EXTRA_GAMES.map((g) => [g, { ...EXTRA[g].defaults }])) as Record<ExtraGame, ExtraConfig>;
export const EXTRA_THEMES = Object.fromEntries(EXTRA_GAMES.map((g) => [g, EXTRA[g].themes])) as Record<ExtraGame, string[]>;
/** Temas marcados quando a sala é criada (o "Ousado" do Verdade ou desafio começa desligado). */
export const EXTRA_DEFAULT_THEMES = Object.fromEntries(EXTRA_GAMES.map((g) => [g, EXTRA[g].defaultThemes ?? EXTRA[g].themes])) as Record<ExtraGame, string[]>;

/** Ações de jogo dos jogos extras: o formato fino é conferido por cada jogo. */
export const extraActionSchema = z.object({ type: z.string().min(1).max(30) }).passthrough();
