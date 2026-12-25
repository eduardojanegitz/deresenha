import { z } from "zod";
import { VAGAS } from "@/engine/timinho";
import { accessorySchema, bolsaPlaySchemas, CODE_ALPHABET, nicknameSchema, pieceSchema } from "@/rooms/schema";

/** Validação de tudo que chega na Bolsa da Turma. */

const codeOf = (length: number, message: string) =>
  z
    .string()
    .max(40)
    // Digitado do outro aparelho: espaço, traço e minúscula não atrapalham.
    .transform((c) => c.toUpperCase().replace(/[^A-Z0-9]/g, ""))
    .refine((c) => c.length === length && [...c].every((ch) => CODE_ALPHABET.includes(ch)), message);

export const INVITE_LENGTH = 10;
export const DEVICE_CODE_LENGTH = 8;
export const inviteSchema = codeOf(INVITE_LENGTH, "Convite inválido. Peça o link de novo para a turma.");
export const turmaIdSchema = z.string().uuid("Turma inválida.");

const face = { nickname: nicknameSchema, piece: pieceSchema, accessory: accessorySchema };
export const createTurmaBody = z.object({ name: z.string().trim().min(2, "Dê um nome para a turma.").max(30, "Use até 30 letras."), ...face });
export const joinTurmaBody = z.object(face);

/** `confirm` falso só diz de quem é a conta: abrir o link nunca entra sozinho. */
export const enterBody = z.union([
  z.object({ link: z.string().min(20).max(80), confirm: z.boolean() }),
  z.object({ code: codeOf(DEVICE_CODE_LENGTH, "Código errado. Confira no outro aparelho."), confirm: z.boolean() }),
]);
export const linkBody = z.object({ person: z.string().uuid().optional() });

export const turmaActionBody = z.object({
  id: z.string().min(8).max(64),
  action: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("bolsa"),
      action: z.discriminatedUnion("type", [
        z.object({ type: z.literal("create"), text: z.string().max(200), closesAt: z.number().int(), target: z.object({ conta: z.string().uuid() }).nullable() }),
        ...bolsaPlaySchemas,
      ]),
    }),
    z.object({ type: z.literal("rename"), name: z.string().max(60) }),
    z.object({ type: z.literal("profile"), nickname: nicknameSchema, piece: pieceSchema, accessory: accessorySchema.transform((a) => a ?? null) }),
    z.object({ type: z.literal("remove"), person: z.string().uuid() }),
    z.object({ type: z.literal("leave") }),
  ]),
});

/** Timinho da turma. `dia`: a rodada que a pessoa está vendo; se virou, o servidor avisa. */
const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const timinhoTurmaBody = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("montar"),
    dia,
    modo: z.enum(["raca", "olho"]),
    acao: z.discriminatedUnion("type", [z.object({ type: z.literal("dado") }), z.object({ type: z.literal("trocar") }), z.object({ type: z.literal("escalar"), carta: z.string().max(40), vaga: z.enum(VAGAS) })]),
  }),
  z.object({ type: z.literal("jogar"), dia }),
  z.object({ type: z.literal("vetar"), id: z.string().max(40) }),
  z.object({ type: z.literal("ligar"), amigo: z.string().max(64), pessoa: z.string().uuid() }),
]);
export const ligarSalaBody = z.object({ turma: turmaIdSchema.optional() });
