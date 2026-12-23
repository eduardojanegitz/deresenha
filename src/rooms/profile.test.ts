import { describe, expect, it } from "vitest";
import { parseProfile } from "./profile";

describe("quem sou eu neste aparelho", () => {
  it("lê o que foi guardado", () => {
    expect(parseProfile(JSON.stringify({ nickname: " Bia ", piece: "pino", accessory: "laco" }))).toEqual({ nickname: "Bia", piece: "pino", accessory: "laco" });
  });
  it("ignora o que não dá para usar", () => {
    for (const raw of [null, "", "{", "3", '{"piece":"pino"}', '{"nickname":"  ","piece":"pino"}', '{"nickname":"Bia","piece":"cubo"}']) expect(parseProfile(raw), String(raw)).toBeNull();
  });
  it("não deixa ninguém voltar de coroa, que é de quem lidera a noite", () => {
    expect(parseProfile('{"nickname":"Bia","piece":"pino","accessory":"coroa"}')?.accessory).toBeNull();
  });
});
