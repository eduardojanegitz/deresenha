import type { PieceKind } from "@/engine/core";
import { json, parse } from "@/server/http";
import { setTurmaCookie, turmaRoute } from "@/server/turmaHttp";
import { myTurmas, newTurma } from "@/server/turmas";
import { countAfter } from "@/server/usage";
import { createTurmaBody } from "@/turma/schema";

export const runtime = "nodejs";

/** As turmas deste aparelho. Aproveita para renovar o cookie. */
export function GET(req: Request) {
  return turmaRoute(req, "read", async (token) => {
    const turmas = await myTurmas(token);
    if (token && turmas.length > 0) await setTurmaCookie(token);
    return json({ turmas: turmas.map(({ me: _, ...t }) => t) });
  });
}

export function POST(req: Request) {
  return turmaRoute(req, "create", async (current) => {
    const body = await parse(req, createTurmaBody);
    const { id, token } = await newTurma({ ...body, piece: body.piece as PieceKind }, current);
    await setTurmaCookie(token);
    countAfter({ event: "bolsa-turma", detail: "criou" });
    return json({ id }, 201);
  });
}
