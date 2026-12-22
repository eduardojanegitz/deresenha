import { describe, expect, it } from "vitest";
import { readCode } from "./readCode";

describe("código digitado ou colado", () => {
  it("aceita minúscula, espaço e traço", () => {
    expect(readCode("rk eg")).toBe("RKEG");
    expect(readCode("rk-eg9")).toBe("RKEG");
  });
  it("tira o código do link do convite", () => {
    expect(readCode("https://exemplo.com/sala/apfs")).toBe("APFS");
    expect(readCode("Entra na minha sala do DeResenha: APFS https://exemplo.com/sala/APFS?x=1")).toBe("APFS");
  });
});
