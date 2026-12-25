import { json, parse } from "@/server/http";
import { setTurmaCookie, turmaRoute } from "@/server/turmaHttp";
import { enterWith } from "@/server/turmas";
import { enterBody } from "@/turma/schema";

export const runtime = "nodejs";

/** "Já tenho conta": com o link pessoal ou o código. Sem `confirm`, só diz de quem é. */
export function POST(req: Request) {
  return turmaRoute(req, "enter", async (current) => {
    const { confirm, ...key } = await parse(req, enterBody);
    const { accounts, token } = await enterWith(key, confirm, current);
    if (token) await setTurmaCookie(token);
    return json({ accounts });
  });
}
