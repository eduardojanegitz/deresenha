import { describe, expect, it } from "vitest";
import { createRoomCache } from "./roomCache";

describe("cópia das salas na memória", () => {
  it("guarda a versão mais nova, mesmo com respostas fora de ordem", () => {
    const c = createRoomCache<string>();
    c.put("ABCD", "1", 5, "cinco", 0);
    c.put("ABCD", "1", 4, "quatro", 0);
    expect(c.get("ABCD", 0)).toMatchObject({ version: 5, state: "cinco" });
    // Código reaproveitado por outra sala: vale a nova, mesmo com versão menor.
    c.put("ABCD", "2", 1, "outra", 0);
    expect(c.get("ABCD", 0)).toMatchObject({ id: "2", state: "outra" });
  });
  it("esquece as antigas e respeita o limite", () => {
    const c = createRoomCache<number>(2, 1000);
    c.put("A", "a", 1, 1, 0);
    c.put("B", "b", 1, 2, 10);
    c.put("C", "c", 1, 3, 20);
    expect([c.get("A", 20), c.get("B", 20)?.state, c.get("C", 20)?.state]).toEqual([null, 2, 3]);
    expect(c.get("C", 1020)).toBeNull();
  });
});
