import { describe, expect, it } from "vitest";
import type { RoomState } from "@/rooms/room";
import { cleanPlace, deviceName, errorKey, isNoise, scrub } from "./errors";
import { clientEventSchema, groupSize, roomUsage } from "./events";
import { lastDays, summarize } from "./report";

const room = (x: object) => ({ status: "lobby", match: null, players: [{ left: false }, { left: false }, { left: true }], missions: null, auto: null, ...x }) as unknown as RoomState;

describe("contagem de uso", () => {
  it("conta a partida quando começa e quando chega ao fim, e nada no meio", () => {
    const playing = room({ status: "playing", match: { game: "quiz" } });
    const ended = room({ status: "ended", match: { game: "quiz" } });
    expect(roomUsage(room({}), playing)).toEqual([{ event: "partida", detail: "quiz" }, { event: "turma", detail: "2 a 3" }]);
    expect(roomUsage(playing, playing)).toEqual([]);
    expect(roomUsage(playing, ended)).toEqual([{ event: "fim", detail: "quiz" }]);
    expect(roomUsage(playing, room({}))).toEqual([]); // largaram no meio
    expect(roomUsage(ended, playing)[0]).toEqual({ event: "partida", detail: "quiz" }); // revanche
  });

  it("conta missões, Bolsa e noite no automático uma vez", () => {
    expect(roomUsage(room({}), room({ bolsa: {} }))).toEqual([{ event: "recurso", detail: "bolsa" }]);
    expect(roomUsage(room({}), room({ missions: {} }))).toEqual([{ event: "recurso", detail: "missoes" }]);
    expect(roomUsage(room({}), room({ auto: { stage: "review" } }))).toEqual([]);
    expect(roomUsage(room({ auto: { stage: "review" } }), room({ auto: { stage: "intro" } }))).toEqual([{ event: "recurso", detail: "automatico" }]);
    expect(roomUsage(room({ auto: { stage: "intro" } }), room({ auto: { stage: "result" } }))).toEqual([]);
  });

  it("só aceita eventos e jogos conhecidos", () => {
    expect(clientEventSchema.safeParse({ event: "abriu-solo", detail: "nota" }).success).toBe(true);
    expect(clientEventSchema.safeParse({ event: "abriu-solo", detail: "Nina" }).success).toBe(false);
    expect(clientEventSchema.safeParse({ event: "partida", detail: "quiz" }).success).toBe(false); // esse é só do servidor
    expect(groupSize(9)).toBe("9 ou mais");
  });

  it("resume o período com os dias sem uso", () => {
    expect(lastDays("2027-01-01", 3)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01"]);
    const s = summarize([{ day: "2027-01-01", event: "partida", detail: "quiz", n: 4 }, { day: "2026-12-30", event: "fim", detail: "quiz", n: 3 }, { day: "2027-01-01", event: "abriu-solo", detail: "nota", n: 2 }], "2027-01-01", 3);
    expect(s.byDay.map((d) => d.matches)).toEqual([0, 0, 4]);
    expect(s.games).toEqual([{ game: "quiz", room: 4, roomEnd: 3, solo: 0, soloEnd: 0 }, { game: "nota", room: 0, roomEnd: 0, solo: 2, soloEnd: 0 }]);
  });
});

describe("registro de erros", () => {
  it("apaga código de sala, textos digitados, e-mails e senhas", () => {
    expect(cleanPlace("/sala/R7KM · quiz")).toBe("/sala/[código] · quiz");
    expect(scrub(`Unexpected token, "Nina e Léo" is not valid JSON`, 300)).toBe('Unexpected token, "…" is not valid JSON');
    expect(scrub("em https://www.deresenha.app/sala/R7KM?x=1:2 oi@teste.com", 300)).not.toMatch(/R7KM|x=1|oi@/);
    expect(scrub("falha em postgres://dono:segredo@host/banco", 300, "servidor")).not.toMatch(/segredo|dono/);
  });

  it("junta erros iguais e ignora o que não é defeito nosso", () => {
    expect(errorKey("aparelho", "índice 3 de 10", "/")).toBe(errorKey("aparelho", "índice 7 de 99", "/"));
    for (const m of ["TypeError: Failed to fetch", "Script error.", "AbortError: x", "ChunkLoadError: Loading chunk 12 failed"]) expect(isNoise(m), m).toBe(true);
    expect(isNoise("TypeError: x", "at chrome-extension://abc/x.js")).toBe(true);
    expect(isNoise("TypeError: Cannot read properties of undefined (reading 'name')")).toBe(false);
  });

  it("diz o tipo de aparelho sem modelo nem versão", () => {
    expect(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605 Version/18.1 Mobile Safari/604")).toBe("iPhone · Safari");
    expect(deviceName("Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537 Chrome/140 Mobile Safari/537")).toBe("Android · Chrome");
  });
});
