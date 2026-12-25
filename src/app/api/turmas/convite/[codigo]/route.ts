import type { PieceKind } from "@/engine/core";
import { json, parse } from "@/server/http";
import { setTurmaCookie, turmaRoute } from "@/server/turmaHttp";
import { joinByInvite, peekInvite } from "@/server/turmas";
import { countAfter } from "@/server/usage";
import { inviteSchema, joinTurmaBody } from "@/turma/schema";

export const runtime = "nodejs";
type Ctx = { params: Promise<{ codigo: string }> };

/** Para qual turma é o convite (e se este aparelho já está nela). */
export function GET(req: Request, { params }: Ctx) {
  return turmaRoute(req, "enter", async (token) => json(await peekInvite(inviteSchema.parse((await params).codigo), token)));
}

export function POST(req: Request, { params }: Ctx) {
  return turmaRoute(req, "enter", async (current) => {
    const invite = inviteSchema.parse((await params).codigo);
    const body = await parse(req, joinTurmaBody);
    const { id, token } = await joinByInvite(invite, { ...body, piece: body.piece as PieceKind }, current);
    await setTurmaCookie(token);
    countAfter({ event: "bolsa-turma", detail: "entrou" });
    return json({ id });
  });
}
