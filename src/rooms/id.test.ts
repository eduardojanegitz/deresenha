import { afterEach, describe, expect, it, vi } from "vitest";
import { newId } from "./id";
import { actionBody } from "./schema";

afterEach(() => vi.unstubAllGlobals());

describe("newId", () => {
  it("funciona sem randomUUID, como no celular pelo endereço da rede", () => {
    const real = crypto;
    vi.stubGlobal("crypto", { getRandomValues: (a: Uint8Array<ArrayBuffer>) => real.getRandomValues(a) });
    const ids = Array.from({ length: 200 }, newId);
    expect(new Set(ids).size).toBe(200);
    for (const id of ids) expect(actionBody.safeParse({ id, action: { type: "start" } }).success).toBe(true);
  });
});
