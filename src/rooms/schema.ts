import { EXTRA_GAMES, extraActionSchema } from "./extra";
import { z } from "zod";
import { AUTO_MINUTES, AUTO_MOODS } from "./auto";
import { PIECE_KINDS } from "@/engine/core";

/** Validação de tudo que chega do cliente. Compartilhado entre rotas e telas. */

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sem 0/O, 1/I/L
export const CODE_LENGTH = 4;
export const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((c) => c.length === CODE_LENGTH && [...c].every((ch) => CODE_ALPHABET.includes(ch)), "Código inválido. São 4 letras e números.");

export const pieceSchema = z.enum(PIECE_KINDS as unknown as [string, ...string[]]);
export const nicknameSchema = z.string().trim().min(1, "Escolha um apelido.").max(24, "Use até 24 letras.");

export const accessorySchema = z.enum(["oculos", "chapeu", "laco", "bigode"]).nullable().optional();
export const createRoomBody = z.object({ nickname: nicknameSchema, piece: pieceSchema, accessory: accessorySchema, game: z.literal("nota").default("nota") });
export const joinRoomBody = z.object({ nickname: nicknameSchema, piece: pieceSchema, accessory: accessorySchema });

const tableSchema = z.object({ exact: z.number().int().min(0).max(999), d1: z.number().int().min(0).max(999), d2: z.number().int().min(0).max(999), d3: z.number().int().min(0).max(999) });

const notaAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("begin-round") }),
  z.object({ type: z.literal("swap-prompt") }),
  z.object({ type: z.literal("answered") }),
  z.object({ type: z.literal("guess"), value: z.number().int().min(0).max(10) }),
  z.object({ type: z.literal("close-guesses") }),
  z.object({ type: z.literal("show-score") }),
  z.object({ type: z.literal("next") }),
]);

const infiltradoAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("seen") }),
  z.object({ type: z.literal("next-hint-round") }),
  z.object({ type: z.literal("open-vote") }),
  z.object({ type: z.literal("vote"), targetId: z.string().uuid() }),
  z.object({ type: z.literal("close-vote") }),
  z.object({ type: z.literal("last-guess"), guess: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal("skip-guess") }),
]);

const quizAction = z.discriminatedUnion("type", [z.object({ type: z.literal("answer"), choice: z.number().int().min(0).max(3) }), z.object({ type: z.literal("close") })]);

const prefereAction = z.discriminatedUnion("type", [z.object({ type: z.literal("choose"), choice: z.enum(["a", "b"]) }), z.object({ type: z.literal("swap") }), z.object({ type: z.literal("reveal") })]);

const limiteAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("guess"), value: z.number().finite().min(0).max(1e13) }),
  z.object({ type: z.literal("swap") }),
  z.object({ type: z.literal("reveal") }),
]);

const mentiraAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("seen") }),
  z.object({ type: z.literal("start-telling") }),
  z.object({ type: z.literal("open-vote") }),
  z.object({ type: z.literal("choose"), choice: z.enum(["verdade", "mentira"]) }),
]);

const quemAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("write"), name: z.string().trim().min(1).max(40) }),
  z.object({ type: z.literal("fill-missing") }),
  z.object({ type: z.literal("pass") }),
  z.object({ type: z.literal("guess"), guess: z.string().trim().min(1).max(60) }),
  z.object({ type: z.literal("judge"), ok: z.boolean() }),
  z.object({ type: z.literal("give-up") }),
  z.object({ type: z.literal("skip-turn") }),
  z.object({ type: z.literal("finish") }),
]);

const missionN = z.number().int().min(1).max(1e6);
const missionAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("stop") }),
  z.object({ type: z.literal("claim"), n: missionN }),
  z.object({ type: z.literal("swap"), n: missionN }),
  z.object({ type: z.literal("open"), targetId: z.string().uuid(), n: missionN }),
  z.object({ type: z.literal("accuse"), targetId: z.string().uuid(), n: missionN, choice: z.number().int().min(0).max(3) }),
  z.object({ type: z.literal("contest"), n: missionN }),
]);

const palpiteN = z.number().int().min(0);
const sideSchema = z.enum(["vai", "nao"]);
/** Chance que estava na tela quando a pessoa tocou. */
const seenChance = z.number().min(0).max(100);
const contaId = z.string().min(1).max(64);
/** Apostar, confirmar e o Vale-Resenha: iguais na sala e na turma. */
export const bolsaPlaySchemas = [
  z.object({ type: z.literal("bet"), p: palpiteN, side: sideSchema, amount: z.number().int().min(1).max(1_000_000), seen: seenChance }),
  z.object({ type: z.literal("sell"), p: palpiteN, seen: seenChance }),
  z.object({ type: z.literal("withdraw"), p: palpiteN }),
  z.object({ type: z.literal("confirm"), p: palpiteN, result: sideSchema }),
  z.object({ type: z.literal("deny"), p: palpiteN }),
  z.object({ type: z.literal("vote"), p: palpiteN, side: sideSchema }),
  z.object({ type: z.literal("vale-ask") }),
  z.object({ type: z.literal("vale-vote"), conta: contaId, i: z.number().int().min(0).max(2) }),
  z.object({ type: z.literal("vale-answer"), ok: z.boolean() }),
  z.object({ type: z.literal("vale-paid"), conta: contaId }),
] as const;
const bolsaAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("stop") }),
  z.object({ type: z.literal("tick") }),
  z.object({ type: z.literal("next") }),
  z.object({ type: z.literal("create"), text: z.string().max(200), closesAt: z.number().int(), target: z.object({ playerId: z.string().uuid().optional(), name: z.string().max(40).optional() }).nullable() }),
  ...bolsaPlaySchemas,
]);

const autoAction = z.discriminatedUnion("type", [
  z.object({ type: z.literal("plan"), mood: z.enum(AUTO_MOODS), minutes: z.number().refine((m) => AUTO_MINUTES.includes(m), "Duração inválida.") }),
  z.object({ type: z.literal("go") }),
  z.object({ type: z.literal("hold"), on: z.boolean() }),
  z.object({ type: z.literal("skip") }),
  z.object({ type: z.literal("swap"), index: z.number().int().min(0).max(40) }),
  z.object({ type: z.literal("finale") }),
  z.object({ type: z.literal("stop") }),
  z.object({ type: z.literal("tick") }),
]);

export const roomActionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("set-game"), game: z.enum(["nota", "infiltrado", "quiz", "voce-prefere", "limite", "mentira", "quem-sou-eu", ...EXTRA_GAMES] as [string, ...string[]]) }),
  z.object({ type: z.literal("set-ready"), ready: z.boolean() }),
  z.object({
    type: z.literal("configure"),
    config: z
      .object({
        mode: z.enum(["secreta", "avaliacao"]),
        rounds: z.number().int().min(1).max(12),
        timerSec: z.number().int(),
        tellerBonus: z.boolean(),
        scoreAvaliacao: z.boolean(),
        table: tableSchema,
      })
      .partial()
      .optional(),
    infiltrado: z.object({ rounds: z.number().int().min(1).max(10), hintRounds: z.number().int().min(1).max(3), mode: z.enum(["secreto", "sabe", "sem-palavra"]) }).partial().optional(),
    quiz: z.object({ questions: z.number().int().min(3).max(20), seconds: z.number().int(), speed: z.boolean() }).partial().optional(),
    prefere: z.object({ rounds: z.number().int().min(1).max(20), scoreMajority: z.boolean() }).partial().optional(),
    limite: z.object({ rounds: z.number().int().min(1).max(20) }).partial().optional(),
    mentira: z.object({ turns: z.number().int().min(1).max(3) }).partial().optional(),
    quem: z.object({ source: z.enum(["amigos", "app"]) }).partial().optional(),
    extra: z.record(z.string().max(30), z.union([z.number(), z.boolean(), z.string().max(400)])).optional(),
    themes: z.array(z.string().max(40)).max(30).optional(),
  }),
  z.object({ type: z.literal("start") }),
  z.object({ type: z.literal("react"), emoji: z.string().max(8) }),
  z.object({
    type: z.literal("upload-custom"),
    set: z.object({
      id: z.string().min(1).max(40),
      name: z.string().max(40),
      game: z.enum(["nota-secreta", "nota-avaliacao", "mimica", "infiltrado", "ranking", "prefere", "quem", "provavel", "eu-nunca", "complete"]),
      lines: z.array(z.string().max(140)).max(200),
    }),
  }),
  z.object({ type: z.literal("set-look"), piece: pieceSchema.optional(), accessory: accessorySchema }),
  z.object({ type: z.literal("reset-night") }),
  z.object({ type: z.literal("reroll-penalty") }),
  z.object({ type: z.literal("set-penalties"), on: z.boolean() }),
  z.object({ type: z.literal("kick"), playerId: z.string().uuid() }),
  z.object({ type: z.literal("transfer-host"), playerId: z.string().uuid() }),
  z.object({ type: z.literal("claim-host") }),
  z.object({ type: z.literal("leave") }),
  z.object({ type: z.literal("time-up") }),
  z.object({ type: z.literal("back-to-lobby") }),
  z.object({ type: z.literal("rematch") }),
  z.object({ type: z.literal("missions"), action: missionAction }),
  z.object({ type: z.literal("bolsa"), action: bolsaAction }),
  z.object({ type: z.literal("auto"), action: autoAction }),
  z.object({ type: z.literal("baralho"), op: z.enum(["apagar", "zerar"]), id: z.string().max(20).optional() }).refine((a) => a.op === "zerar" || a.id, "Faltou dizer qual figurinha."),
  z.object({ type: z.literal("rename"), name: z.string().max(40) }),
  z.object({ type: z.literal("close") }),
  z.object({ type: z.literal("game"), action: z.union([notaAction, infiltradoAction, quizAction, prefereAction, limiteAction, mentiraAction, quemAction, extraActionSchema]) }),
]);

export const actionBody = z.object({
  /** Identificador gerado no celular: o mesmo envio repetido é aplicado uma vez só. */
  id: z.string().min(8).max(64),
  action: roomActionSchema,
});

export interface ApiError {
  error: { code: string; message: string };
}
