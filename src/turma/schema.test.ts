import { describe, expect, it } from "vitest";
import { enterBody, inviteSchema, turmaActionBody } from "./schema";

const id = "0b8f7c1e-2a34-4d56-8e9f-0123456789ab";
const action = (a: object) => turmaActionBody.safeParse({ id: "12345678", action: a }).success;

describe("o que chega na turma", () => {
  it("código e convite aceitam minúscula, espaço e traço", () => {
    expect(inviteSchema.parse(" abcde-fghjk ")).toBe("ABCDEFGHJK");
    expect(enterBody.parse({ code: "abcd 2345", confirm: true })).toEqual({ code: "ABCD2345", confirm: true });
    // O, zero, I, L e 1 nunca saem do servidor.
    expect(inviteSchema.safeParse("ABCDEFGHI0").success).toBe(false);
  });

  it("aposta passa; o que é só da sala ou só do servidor, não", () => {
    expect(action({ type: "bolsa", action: { type: "bet", p: 3, side: "vai", amount: 50, seen: 50 } })).toBe(true);
    expect(action({ type: "bolsa", action: { type: "create", text: "Vai chover?", closesAt: 1, target: { conta: id } } })).toBe(true);
    expect(action({ type: "bolsa", action: { type: "create", text: "Vai chover?", closesAt: 1, target: { name: "Fulano" } } })).toBe(false);
    for (const type of ["next", "stop", "start"]) expect(action({ type: "bolsa", action: { type } })).toBe(false);
    for (const type of ["link-made", "invite-made"]) expect(action({ type, person: id })).toBe(false);
  });
});
