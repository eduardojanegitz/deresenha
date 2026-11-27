import { z } from "zod";
import { COMPLETE_PROMPTS, EU_NUNCA_PROMPTS, PROVAVEL_PROMPTS } from "@/content/sala";
import { assertRule, type Player, type Rng } from "@/engine/core";
import { COMPLETE_MIN, completeVoters, createComplete, DEFAULT_COMPLETE_CONFIG, reduceComplete, viewCompleteFor, type CompleteState } from "@/engine/complete";
import { createEuNunca, DEFAULT_EU_NUNCA_CONFIG, EU_NUNCA_MIN, reduceEuNunca, viewEuNuncaFor, type EuNuncaState } from "@/engine/eununca";
import { createProvavel, DEFAULT_PROVAVEL_CONFIG, PROVAVEL_MIN, reduceProvavel, viewProvavelFor, type PromptItem, type ProvavelState } from "@/engine/provavel";

/**
 * Jogos que só existem no Modo Sala e entram por este registro: cada um diz como começa,
 * como reage às ações, o que cada celular pode ver e quando acaba. A sala (./room.ts) cuida
 * de quem comanda, de quem saiu, do prazo e de mandar a projeção certa para cada um.
 */
export type ExtraGame = "provavel" | "eu-nunca" | "complete";
export const EXTRA_GAMES: ExtraGame[] = ["provavel", "eu-nunca", "complete"];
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
}

export interface ExtraDef<S extends ExtraState = ExtraState> {
  min: number;
  defaults: ExtraConfig;
  /** Confere e completa a configuração; lança RuleError com mensagem amigável. */
  config(c: ExtraConfig): ExtraConfig;
  themes: string[];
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
  const inThemes = all.filter((p) => ctx.themes.includes(p.theme));
  return [...(inThemes.length > 0 ? inThemes : all), ...ctx.custom];
};
const themesOf = (all: PromptItem[]) => [...new Set(all.map((p) => p.theme))];
const nameOf = (s: ExtraState, id: string) => s.players.find((p) => p.id === id)?.name ?? "?";
const topOf = (scores: Record<string, number>) => {
  const max = Math.max(0, ...Object.values(scores));
  return max > 0 ? Object.keys(scores).filter((id) => scores[id] === max) : [];
};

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
    return top.length ? `${top.map((id) => nameOf(s, id)).join(" e ")} ${top.length === 1 ? "foi" : "foram"} a pessoa mais vivida no Eu Nunca.` : null;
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
    return top.length ? `${top.map((id) => nameOf(s, id)).join(" e ")} ${top.length === 1 ? "escreveu" : "escreveram"} as respostas mais votadas no Complete a frase.` : null;
  },
};

export const EXTRA: Record<ExtraGame, ExtraDef> = {
  provavel: provavel as unknown as ExtraDef,
  "eu-nunca": euNunca as unknown as ExtraDef,
  complete: complete as unknown as ExtraDef,
};

export const EXTRA_DEFAULT_CONFIG = Object.fromEntries(EXTRA_GAMES.map((g) => [g, { ...EXTRA[g].defaults }])) as Record<ExtraGame, ExtraConfig>;
export const EXTRA_THEMES = Object.fromEntries(EXTRA_GAMES.map((g) => [g, EXTRA[g].themes])) as Record<ExtraGame, string[]>;

/** Ações de jogo dos jogos extras: o formato fino é conferido por cada jogo. */
export const extraActionSchema = z.object({ type: z.string().min(1).max(30) }).passthrough();
