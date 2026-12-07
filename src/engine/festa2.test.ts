import { describe, expect, it } from "vitest";
import { BOMBA_TOPICS, CONCORDO_PROMPTS, EMOJI_PUZZLES, FACTS } from "@/content/sala-festa";
import { BOMBA_FUSE, BOMBA_MIN_HOLD_MS, createBomba, reduceBomba, viewBombaFor } from "./bomba";
import { createConcordo, reduceConcordo, viewConcordoFor } from "./concordo";
import { seeded, type Player } from "./core";
import { createEmoji, emojiMatches, reduceEmoji, viewEmojiFor } from "./emoji";
import { createFakeFato, reduceFakeFato, viewFakeFatoFor } from "./fakefato";

const players: Player[] = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase(), piece: "bolota" }));

describe("conteúdo", () => {
  it("não tem itens repetidos", () => {
    for (const list of [EMOJI_PUZZLES, BOMBA_TOPICS, FACTS, CONCORDO_PROMPTS]) {
      const ids = list.map((x) => x.id);
      expect(new Set(ids).size).toBe(ids.length);
      const texts = list.map((x) => ("emojis" in x ? x.emojis : x.text));
      expect(new Set(texts).size).toBe(texts.length);
    }
  });
  it("tem fatos e mitos misturados", () => {
    expect(FACTS.filter((f) => f.truth).length).toBeGreaterThan(15);
    expect(FACTS.filter((f) => !f.truth).length).toBeGreaterThan(15);
  });
  it("o assunto da curiosidade não entrega a resposta", () => {
    for (const theme of new Set(FACTS.map((f) => f.theme))) {
      const items = FACTS.filter((f) => f.theme === theme);
      expect(items.some((f) => f.truth), theme).toBe(true);
      expect(items.some((f) => !f.truth), theme).toBe(true);
    }
  });
});

describe("Emoji Charada", () => {
  it("aceita acento, maiúscula e errinho, mas não chute vago", () => {
    const p = { answer: "O Rei Leão", alts: ["Rei Leao"] };
    expect(emojiMatches("rei leao", p)).toBe(true);
    expect(emojiMatches("O REI LEÃO", p)).toBe(true);
    expect(emojiMatches("rei lean", p)).toBe(true);
    expect(emojiMatches("rei", p)).toBe(false);
    expect(emojiMatches("a", p)).toBe(false);
  });

  it("dá 3, 2 e 1 pela ordem de acerto e esconde a resposta até revelar", () => {
    let s = createEmoji({ rounds: 2, seconds: 30 }, players.slice(0, 3), EMOJI_PUZZLES, seeded(1), 0);
    expect(viewEmojiFor(s, "a").puzzle.answer).toBeNull();
    const ans = s.puzzle.answer;
    s = reduceEmoji(s, { type: "guess", playerId: "b", text: "nada a ver", now: 1 }, EMOJI_PUZZLES, seeded(2));
    expect(s.solved).toEqual([]);
    s = reduceEmoji(s, { type: "guess", playerId: "b", text: ans, now: 2 }, EMOJI_PUZZLES, seeded(2));
    s = reduceEmoji(s, { type: "guess", playerId: "a", text: ans, now: 3 }, EMOJI_PUZZLES, seeded(2));
    expect(() => reduceEmoji(s, { type: "guess", playerId: "a", text: ans, now: 4 }, EMOJI_PUZZLES, seeded(2))).toThrow();
    s = reduceEmoji(s, { type: "guess", playerId: "c", text: ans, now: 5 }, EMOJI_PUZZLES, seeded(2));
    expect(s.phase).toBe("reveal");
    expect(s.scores).toMatchObject({ b: 3, a: 2, c: 1 });
    expect(viewEmojiFor(s, "a").puzzle.answer).toBe(ans);
  });

  it("não aceita palpite depois do tempo", () => {
    const s = createEmoji({ rounds: 2, seconds: 30 }, players.slice(0, 2), EMOJI_PUZZLES, seeded(1), 0);
    expect(() => reduceEmoji(s, { type: "guess", playerId: "a", text: s.puzzle.answer, now: 32_000 }, EMOJI_PUZZLES, seeded(2))).toThrow();
  });

  it("toda resposta e apelido batem com elas mesmas", () => {
    for (const p of EMOJI_PUZZLES) for (const a of [p.answer, ...(p.alts ?? [])]) expect(emojiMatches(a, p), a).toBe(true);
  });
});

describe("Bomba-relógio", () => {
  it("passa em roda, explode com quem está e dá ponto para os outros", () => {
    let s = createBomba({ rounds: 2 }, players.slice(0, 3), BOMBA_TOPICS, seeded(3), 0);
    expect(s.explodesAt).toBeGreaterThanOrEqual(BOMBA_FUSE[0] * 1000);
    expect(s.explodesAt).toBeLessThanOrEqual(BOMBA_FUSE[1] * 1000);
    expect("explodesAt" in viewBombaFor(s)).toBe(false);
    const first = s.holderId;
    // Rápido demais não vale.
    expect(() => reduceBomba(s, { type: "pass", playerId: first, now: 100 }, BOMBA_TOPICS, seeded(4))).toThrow();
    // Só quem está com a bomba passa.
    const other = s.order.find((id) => id !== first)!;
    expect(() => reduceBomba(s, { type: "pass", playerId: other, now: 5000 }, BOMBA_TOPICS, seeded(4))).toThrow();
    s = reduceBomba(s, { type: "pass", playerId: first, now: BOMBA_MIN_HOLD_MS }, BOMBA_TOPICS, seeded(4));
    expect(s.holderId).not.toBe(first);
    expect(s.passes).toBe(1);
    const loser = s.holderId;
    s = reduceBomba(s, { type: "explode" }, BOMBA_TOPICS, seeded(4));
    expect(s.phase).toBe("boom");
    expect(s.loserId).toBe(loser);
    expect(s.scores[loser]).toBe(0);
    expect(Object.values(s.scores).filter((v) => v === 1)).toHaveLength(2);
    // Quem explodiu começa a próxima.
    s = reduceBomba(s, { type: "next", now: 60_000 }, BOMBA_TOPICS, seeded(5));
    expect(s.holderId).toBe(loser);
    expect(s.round).toBe(2);
  });

  it("pula quem saiu da sala", () => {
    let s = createBomba({ rounds: 1 }, players.slice(0, 3), BOMBA_TOPICS, seeded(3), 0);
    const i = s.order.indexOf(s.holderId);
    const skip = s.order[(i + 1) % 3]!;
    s = reduceBomba(s, { type: "pass", playerId: s.holderId, now: 1000, absent: [skip] }, BOMBA_TOPICS, seeded(4));
    expect(s.holderId).toBe(s.order[(i + 2) % 3]);
  });
});

describe("Fake ou fato", () => {
  it("acertou vale 1, sozinho com 3 votos vale 2, e esconde a resposta antes", () => {
    let s = createFakeFato({ rounds: 2 }, players.slice(0, 3), FACTS, seeded(6));
    expect(viewFakeFatoFor(s, "a").item.truth).toBeNull();
    const t = s.item.truth;
    s = reduceFakeFato(s, { type: "vote", playerId: "a", fact: t }, FACTS, seeded(7));
    s = reduceFakeFato(s, { type: "vote", playerId: "b", fact: !t }, FACTS, seeded(7));
    s = reduceFakeFato(s, { type: "vote", playerId: "c", fact: !t }, FACTS, seeded(7));
    s = reduceFakeFato(s, { type: "reveal" }, FACTS, seeded(7));
    expect(s.scores).toMatchObject({ a: 2, b: 0, c: 0 });
    expect(viewFakeFatoFor(s, "b").item.why).toBeTruthy();
  });
});

describe("Concordo ou discordo", () => {
  it("pontua pelo chute do total e nunca mostra quem concordou", () => {
    let s = createConcordo({ rounds: 2 }, players, CONCORDO_PROMPTS, seeded(8));
    expect(() => reduceConcordo(s, { type: "answer", playerId: "a", agree: true, guess: 5 }, CONCORDO_PROMPTS, seeded(9))).toThrow();
    s = reduceConcordo(s, { type: "answer", playerId: "a", agree: true, guess: 2 }, CONCORDO_PROMPTS, seeded(9));
    s = reduceConcordo(s, { type: "answer", playerId: "b", agree: true, guess: 3 }, CONCORDO_PROMPTS, seeded(9));
    s = reduceConcordo(s, { type: "answer", playerId: "c", agree: false, guess: 0 }, CONCORDO_PROMPTS, seeded(9));
    s = reduceConcordo(s, { type: "answer", playerId: "d", agree: false, guess: 4 }, CONCORDO_PROMPTS, seeded(9));
    s = reduceConcordo(s, { type: "reveal" }, CONCORDO_PROMPTS, seeded(9));
    expect(s.agreed).toBe(2);
    expect(s.scores).toMatchObject({ a: 3, b: 1, c: 0, d: 0 });
    const v = viewConcordoFor(s, "c");
    expect(v.agreed).toBe(2);
    expect(JSON.stringify(v)).not.toContain('"opinions"');
  });
});
