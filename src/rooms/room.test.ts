import { EXTRA_THEMES } from "./extra";
import { describe, expect, it } from "vitest";
import { challengesFor, themesFor } from "@/content/library";
import { RuleError, seeded } from "@/engine/core";
import type { InfiltradoState } from "@/engine/infiltrado";
import type { NotaState } from "@/engine/nota";
import type { PrefereState } from "@/engine/prefere";
import type { LimiteState } from "@/engine/limite";
import type { MentiraState } from "@/engine/mentira";
import type { QuizState } from "@/engine/quiz";
import type { QuemSalaState } from "@/engine/quem-sala";
import { createRoomState, HOST_STALE_MS, joinRoom, reduceRoom, rejoinRoom, viewRoom, type RoomAction, type RoomCtx, type RoomState } from "./room";

const pools = { nota: challengesFor("nota"), infiltrado: challengesFor("infiltrado"), quiz: challengesFor("quiz"), prefere: challengesFor("voce-prefere"), limite: challengesFor("limite"), mentira: challengesFor("mentira"), quem: challengesFor("quem-sou-eu") };
const ids = (g: Parameters<typeof themesFor>[0]) => themesFor(g).map((t) => t.id);
const themes = { nota: ids("nota"), infiltrado: ids("infiltrado"), quiz: ids("quiz"), "voce-prefere": ids("voce-prefere"), limite: ids("limite"), mentira: ids("mentira"), "quem-sou-eu": ids("quem-sou-eu"), ...EXTRA_THEMES };
const clock = 1_000_000;
const IDS = ["a", "b", "c", "d", "e"];
const presence = Object.fromEntries(IDS.map((id) => [id, clock]));
const ctx = (over: Partial<RoomCtx> = {}): RoomCtx => ({ now: clock, rng: seeded(7), pools, presence, ...over });

function lobby(n = 4): RoomState {
  let s = createRoomState("ABCD", { id: "a", nickname: "Ana", piece: "bolota" }, clock, themes);
  const extra = [
    { id: "b", nickname: "Beto", piece: "tijolo" as const },
    { id: "c", nickname: "Caio", piece: "pino" as const },
    { id: "d", nickname: "Duda", piece: "meialua" as const },
    { id: "e", nickname: "Eli", piece: "capsula" as const },
  ];
  extra.slice(0, n - 1).forEach((p) => (s = joinRoom(s, p, clock)));
  return s;
}
const act = (s: RoomState, who: string, a: RoomAction, c: Partial<RoomCtx> = {}) => reduceRoom(s, who, a, ctx(c));
const nota = (s: RoomState) => s.match!.state as NotaState;
const inf = (s: RoomState) => s.match!.state as InfiltradoState;

describe("entrada", () => {
  it("recusa apelido repetido, também no meio da partida", () => {
    const s = lobby(3);
    expect(() => joinRoom(s, { id: "x", nickname: " beto ", piece: "capsula" }, clock)).toThrow(/Já tem alguém chamado Beto/);
    const playing = act(s, "a", { type: "start" });
    expect(() => joinRoom(playing, { id: "x", nickname: "Beto", piece: "capsula" }, clock)).toThrow(/Já tem alguém/);
  });

  it("quem caiu volta para a mesma partida com a mesma identidade", () => {
    let s = act(lobby(4), "a", { type: "start" });
    s = act(s, "c", { type: "leave" });
    expect(s.players.find((p) => p.id === "c")?.left).toBe(true);
    s = rejoinRoom(s, "c");
    expect(s.players.find((p) => p.id === "c")?.left).toBe(false);
  });
});

describe("permissões", () => {
  it("só o anfitrião configura, troca de jogo e começa", () => {
    const s = lobby(3);
    expect(() => act(s, "b", { type: "start" })).toThrow(/Só quem comanda/);
    expect(() => act(s, "b", { type: "set-game", game: "infiltrado" })).toThrow(/Só quem comanda/);
    expect(act(s, "a", { type: "configure", config: { rounds: 2 } }).config.nota.rounds).toBe(2);
  });

  it("jogos sem tema também aceitam configuração (tempo do Emoji, regra do Truco)", () => {
    let s = act(lobby(4), "a", { type: "set-game", game: "emoji" });
    s = act(s, "a", { type: "configure", extra: { seconds: 90 } });
    expect(s.config.extra?.emoji?.seconds).toBe(90);
    s = act(s, "a", { type: "set-game", game: "truco" });
    s = act(s, "a", { type: "configure", extra: { variant: "mineiro", seconds: 0 } });
    expect(s.config.extra?.truco).toMatchObject({ variant: "mineiro", seconds: 0 });
  });

  it("cada um registra só o próprio palpite, e quem pensa não chuta", () => {
    let s = act(lobby(4), "a", { type: "start" });
    s = act(s, "a", { type: "game", action: { type: "begin-round" } });
    const teller = nota(s).tellerId!;
    s = act(s, teller, { type: "game", action: { type: "answered" } });
    expect(() => act(s, teller, { type: "game", action: { type: "guess", value: 3 } })).toThrow(/não chuta/);
    const other = IDS.slice(0, 4).find((id) => id !== teller)!;
    s = act(s, other, { type: "game", action: { type: "guess", value: 3 } });
    expect(Object.keys(nota(s).guesses)).toEqual([other]);
  });
});

describe("Jogo da Nota em sala", () => {
  it("fecha sozinho quando todos os presentes chutam e só mostra a nota para quem pensa", () => {
    let s = act(lobby(4), "a", { type: "start" });
    s = act(s, "a", { type: "game", action: { type: "begin-round" } });
    expect(nota(s).phase).toBe("answer");
    const teller = nota(s).tellerId!;
    const others = IDS.slice(0, 4).filter((id) => id !== teller);
    const v1 = viewRoom(s, others[0]!, presence, clock);
    expect(v1.match?.game === "nota" && v1.match.state.secret).toBeNull();
    const vt = viewRoom(s, teller, presence, clock);
    expect(vt.match?.game === "nota" && vt.match.state.secret).toBe(nota(s).secret);
    expect(JSON.stringify(v1)).not.toMatch(/"secret":\d/);

    s = act(s, teller, { type: "game", action: { type: "answered" } });
    s = act(s, others[0]!, { type: "game", action: { type: "guess", value: 5 } });
    const v2 = viewRoom(s, others[1]!, presence, clock);
    expect(v2.match?.game === "nota" && v2.match.state.guesses).toEqual({});
    expect(v2.match?.game === "nota" && v2.match.answered).toEqual([others[0]]);
    s = act(s, others[2]!, { type: "leave" });
    s = act(s, others[1]!, { type: "game", action: { type: "guess", value: 6 } });
    expect(nota(s).phase).toBe("reveal");
  });

  it("o tempo só acaba quando o servidor diz que acabou", () => {
    let s = act(lobby(3), "a", { type: "configure", config: { timerSec: 30 } });
    s = act(s, "a", { type: "start" });
    s = act(s, "a", { type: "game", action: { type: "begin-round" } });
    expect(s.deadline).toBe(clock + 30_000);
    expect(() => act(s, "b", { type: "time-up" })).toThrow(/ainda não acabou/);
    s = act(s, "b", { type: "time-up" }, { now: clock + 30_001 });
    expect(nota(s).phase).toBe("guess");
  });

  it("termina a partida e volta ao lobby para a revanche", () => {
    let s = act(lobby(2), "a", { type: "configure", config: { mode: "avaliacao", rounds: 1 } });
    s = act(s, "a", { type: "start" });
    s = act(s, "a", { type: "game", action: { type: "begin-round" } });
    s = act(s, "a", { type: "game", action: { type: "guess", value: 4 } });
    s = act(s, "b", { type: "game", action: { type: "guess", value: 8 } });
    expect(nota(s).phase).toBe("reveal");
    s = act(s, "a", { type: "game", action: { type: "next" } });
    expect(s.status).toBe("ended");
    s = act(s, "a", { type: "back-to-lobby" });
    expect(s.status).toBe("lobby");
    expect(s.match).toBeNull();
  });
});

describe("Infiltrado em sala", () => {
  const start = (n = 5) => {
    let s = act(lobby(n), "a", { type: "set-game", game: "infiltrado" });
    s = act(s, "a", { type: "start" });
    return s;
  };

  it("exige 4 pessoas", () => {
    const s = act(lobby(3), "a", { type: "set-game", game: "infiltrado" });
    expect(() => act(s, "a", { type: "start" })).toThrow(/pelo menos 4/);
  });

  it("cada celular recebe só a própria palavra; nada revela o infiltrado antes da hora", () => {
    const s = start();
    const m = inf(s);
    for (const id of IDS) {
      const v = viewRoom(s, id, presence, clock);
      const json = JSON.stringify(v);
      const mine = id === m.impostorId ? m.pair.impostor : m.pair.major;
      const other = id === m.impostorId ? m.pair.major : m.pair.impostor;
      expect(v.match?.game === "infiltrado" && v.match.state.myWord).toBe(mine);
      expect(json).not.toContain(`"${other}"`);
      expect(v.match?.game === "infiltrado" && v.match.state.impostorId).toBeNull();
    }
  });

  it("vai para as dicas quando todos viram, e quem saiu não trava", () => {
    let s = start();
    for (const id of ["a", "b", "c"]) s = act(s, id, { type: "game", action: { type: "seen" } });
    expect(inf(s).phase).toBe("distribute");
    s = act(s, "e", { type: "leave" });
    s = act(s, "d", { type: "game", action: { type: "seen" } });
    expect(inf(s).phase).toBe("hints");
  });

  it("cada um vota por si, voto não aparece para os outros e a apuração é automática", () => {
    let s = start();
    for (const id of IDS) s = act(s, id, { type: "game", action: { type: "seen" } });
    expect(() => act(s, "b", { type: "game", action: { type: "open-vote" } })).toThrow(/Só quem comanda/);
    s = act(s, "a", { type: "game", action: { type: "open-vote" } });
    const imp = inf(s).impostorId;
    const scapegoat = IDS.find((id) => id !== imp)!;
    s = act(s, IDS.find((id) => id !== imp)!, { type: "game", action: { type: "vote", targetId: imp } });
    const peek = viewRoom(s, imp, presence, clock);
    expect(peek.match?.game === "infiltrado" && peek.match.state.votes).toEqual({});
    expect(peek.match?.game === "infiltrado" && peek.match.state.voted).toHaveLength(1);
    for (const id of IDS) {
      if (inf(s).votes[id]) continue;
      s = act(s, id, { type: "game", action: { type: "vote", targetId: id === imp ? scapegoat : imp } });
    }
    expect(inf(s).phase).toBe("reveal");
    expect(inf(s).result?.caught).toBe(true);
    const after = viewRoom(s, "b", presence, clock);
    expect(after.match?.game === "infiltrado" && after.match.state.impostorId).toBe(imp);
  });

  it("no modo sem palavra, o infiltrado pego chuta pelo próprio celular", () => {
    let s = act(lobby(5), "a", { type: "set-game", game: "infiltrado" });
    s = act(s, "a", { type: "configure", infiltrado: { mode: "sem-palavra" } });
    s = act(s, "a", { type: "start" });
    const imp = inf(s).impostorId;
    const v = viewRoom(s, imp, presence, clock);
    expect(v.match?.game === "infiltrado" && v.match.state.myWord).toBeNull();
    expect(v.match?.game === "infiltrado" && v.match.state.iAmImpostor).toBe(true);
    for (const id of IDS) s = act(s, id, { type: "game", action: { type: "seen" } });
    s = act(s, "a", { type: "game", action: { type: "open-vote" } });
    const scapegoat = IDS.find((id) => id !== imp)!;
    for (const id of IDS) s = act(s, id, { type: "game", action: { type: "vote", targetId: id === imp ? scapegoat : imp } });
    expect(inf(s).phase).toBe("last-guess");
    const civil = IDS.find((id) => id !== imp && id !== "a")!;
    expect(() => act(s, civil, { type: "game", action: { type: "last-guess", guess: "x" } })).toThrow(/Só o infiltrado/);
    s = act(s, imp, { type: "game", action: { type: "last-guess", guess: inf(s).pair.major } });
    expect(inf(s).result?.guessRight).toBe(true);
  });

  it("se o infiltrado pego sai da sala, a rodada não trava", () => {
    let s = act(lobby(5), "a", { type: "set-game", game: "infiltrado" });
    s = act(s, "a", { type: "configure", infiltrado: { mode: "sabe" } });
    s = act(s, "a", { type: "start" });
    const imp = inf(s).impostorId;
    for (const id of IDS) s = act(s, id, { type: "game", action: { type: "seen" } });
    s = act(s, "a", { type: "game", action: { type: "open-vote" } });
    const scapegoat = IDS.find((id) => id !== imp)!;
    for (const id of IDS) s = act(s, id, { type: "game", action: { type: "vote", targetId: id === imp ? scapegoat : imp } });
    if (imp === "a") {
      // Quem comanda é o infiltrado: desiste pelo próprio celular.
      s = act(s, "a", { type: "game", action: { type: "skip-guess" } });
    } else {
      s = act(s, imp, { type: "leave" });
    }
    expect(inf(s).phase).toBe("reveal");
    expect(inf(s).result?.guessRight).toBe(false);
  });
});

describe("Quiz Relâmpago em sala", () => {
  const quiz = (s: RoomState) => s.match!.state as QuizState;
  const start = () => {
    let s = act(lobby(3), "a", { type: "set-game", game: "quiz" });
    s = act(s, "a", { type: "configure", quiz: { questions: 3, seconds: 10 } });
    return act(s, "a", { type: "start" });
  };

  it("mede o tempo no servidor, esconde a certa e fecha quando todos respondem", () => {
    let s = start();
    expect(s.deadline).toBe(clock + 10_000 + 1_500);
    const right = quiz(s).question.answer;
    s = act(s, "b", { type: "game", action: { type: "answer", choice: right } }, { now: clock + 2_000 });
    const peek = viewRoom(s, "c", presence, clock + 2_000);
    expect(peek.match?.game === "quiz" && peek.match.state.question.answer).toBeNull();
    expect(peek.match?.game === "quiz" && peek.match.state.answered).toEqual(["b"]);
    expect(JSON.stringify(peek)).not.toContain('"ms":2000');
    s = act(s, "c", { type: "game", action: { type: "answer", choice: (right + 1) % 4 } }, { now: clock + 3_000 });
    s = act(s, "a", { type: "game", action: { type: "answer", choice: right } }, { now: clock + 5_000 });
    expect(quiz(s).phase).toBe("reveal");
    expect(s.deadline).toBeNull();
    expect(quiz(s).gained).toEqual({ a: 150, b: 180, c: 0 });
  });

  it("o tempo esgotado fecha a pergunta e quem saiu não trava", () => {
    let s = start();
    expect(() => act(s, "b", { type: "time-up" })).toThrow(/ainda não acabou/);
    s = act(s, "c", { type: "leave" });
    s = act(s, "a", { type: "game", action: { type: "answer", choice: 0 } });
    expect(quiz(s).phase).toBe("question");
    s = act(s, "b", { type: "time-up" }, { now: s.deadline! });
    expect(quiz(s).phase).toBe("reveal");
    expect(() => act(s, "b", { type: "game", action: { type: "next" } })).toThrow(/Só quem comanda/);
    s = act(s, "a", { type: "game", action: { type: "next" } }, { now: clock + 20_000 });
    expect(quiz(s).index).toBe(2);
    expect(s.deadline).toBe(clock + 20_000 + 11_500);
  });

  it("valida a configuração do quiz", () => {
    const s = act(lobby(3), "a", { type: "set-game", game: "quiz" });
    expect(() => act(s, "a", { type: "configure", quiz: { seconds: 7 } })).toThrow(/Tempo por pergunta/);
    expect(() => act(s, "a", { type: "configure", quiz: { questions: 50 } })).toThrow(/3 a 20/);
  });
});

describe("Você Prefere? em sala", () => {
  const pref = (s: RoomState) => s.match!.state as PrefereState;
  const start = () => act(act(lobby(3), "a", { type: "set-game", game: "voce-prefere" }), "a", { type: "start" });

  it("abre a votação junto com o dilema e esconde as escolhas até todos escolherem", () => {
    let s = start();
    expect(pref(s).phase).toBe("vote");
    s = act(s, "b", { type: "game", action: { type: "choose", choice: "a" } });
    s = act(s, "b", { type: "game", action: { type: "choose", choice: "b" } });
    const peek = viewRoom(s, "c", presence, clock);
    expect(peek.match?.game === "voce-prefere" && peek.match.state.votes).toBeNull();
    expect(peek.match?.game === "voce-prefere" && peek.match.state.voted).toEqual(["b"]);
    expect(JSON.stringify(peek.match)).not.toContain('"b":"b"');
    s = act(s, "a", { type: "game", action: { type: "choose", choice: "b" } });
    s = act(s, "c", { type: "game", action: { type: "choose", choice: "a" } });
    expect(pref(s).phase).toBe("reveal");
    expect(pref(s).history[0]).toMatchObject({ countA: 1, countB: 2 });
  });

  it("só o anfitrião troca, revela e avança; quem saiu não trava", () => {
    let s = start();
    expect(() => act(s, "b", { type: "game", action: { type: "swap" } })).toThrow(/Só quem comanda/);
    s = act(s, "a", { type: "game", action: { type: "swap" } });
    s = act(s, "c", { type: "leave" });
    s = act(s, "a", { type: "game", action: { type: "choose", choice: "a" } });
    expect(pref(s).phase).toBe("vote");
    s = act(s, "b", { type: "game", action: { type: "choose", choice: "a" } });
    expect(pref(s).phase).toBe("reveal");
    s = act(s, "a", { type: "game", action: { type: "next" } });
    expect(pref(s).phase).toBe("vote");
    expect(pref(s).round).toBe(2);
  });
});

describe("anfitrião", () => {
  it("passa o comando quando o anfitrião sai", () => {
    expect(act(lobby(3), "a", { type: "leave" }).hostId).toBe("b");
  });

  it("outra pessoa só assume o comando se o anfitrião sumiu", () => {
    const s = lobby(3);
    expect(() => act(s, "b", { type: "claim-host" })).toThrow(/ainda está conectado/);
    const later = clock + HOST_STALE_MS + 1;
    expect(act(s, "b", { type: "claim-host" }, { now: later, presence: { a: clock, b: later, c: later } }).hostId).toBe("b");
  });

  it("sala vazia é encerrada e não aceita mais ações", () => {
    const s = act(lobby(1), "a", { type: "leave" });
    expect(s.status).toBe("closed");
    expect(() => joinRoom(s, { id: "z", nickname: "Zé", piece: "pino" }, clock)).toThrow(RuleError);
  });
});

describe("Jogo do Limite em sala", () => {
  const lim = (s: RoomState) => s.match!.state as LimiteState;
  it("cada um chuta no próprio celular e revela sozinho quando todos chutam", () => {
    let s = act(lobby(3), "a", { type: "set-game", game: "limite" });
    s = act(s, "a", { type: "configure", limite: { rounds: 2 } });
    s = act(s, "a", { type: "start" });
    expect(lim(s).phase).toBe("guess");
    const answer = lim(s).item.answer;
    s = act(s, "b", { type: "game", action: { type: "guess", value: answer } });
    const peek = viewRoom(s, "c", presence, clock);
    expect(peek.match?.game === "limite" && peek.match.state.item.answer).toBeNull();
    expect(peek.match?.game === "limite" && peek.match.state.guesses).toBeNull();
    expect(() => act(s, "b", { type: "game", action: { type: "reveal" } })).toThrow(RuleError);
    s = act(s, "a", { type: "game", action: { type: "guess", value: answer * 3 } });
    s = act(s, "c", { type: "game", action: { type: "guess", value: answer * 10 } });
    expect(lim(s).phase).toBe("reveal");
    expect(lim(s).winners).toEqual(["b"]);
    expect(lim(s).gained.b).toBe(4);
    s = act(s, "a", { type: "game", action: { type: "next" } });
    expect(lim(s).round).toBe(2);
  });

  it("quem saiu não trava a revelação e o anfitrião pode revelar antes", () => {
    let s = act(lobby(3), "a", { type: "set-game", game: "limite" });
    s = act(s, "a", { type: "start" });
    s = act(s, "a", { type: "game", action: { type: "guess", value: 1 } });
    s = act(s, "b", { type: "game", action: { type: "guess", value: 2 } });
    s = act(s, "c", { type: "leave" });
    expect(lim(s).phase).toBe("reveal");
    let t = act(lobby(3), "a", { type: "set-game", game: "limite" });
    t = act(t, "a", { type: "start" });
    t = act(t, "b", { type: "game", action: { type: "guess", value: 5 } });
    t = act(t, "a", { type: "game", action: { type: "reveal" } });
    expect(lim(t).phase).toBe("reveal");
  });

  it("a revanche na mesma sala não repete as perguntas da partida anterior", () => {
    let s = act(lobby(3), "a", { type: "set-game", game: "limite" });
    s = act(s, "a", { type: "configure", limite: { rounds: 5 } });
    s = act(s, "a", { type: "start" });
    const first = [...lim(s).used];
    s = act(s, "a", { type: "back-to-lobby" });
    expect(s.seen?.limite).toEqual(first);
    for (const id of ["b", "c"]) s = act(s, id, { type: "set-ready", ready: true });
    s = act(s, "a", { type: "start" });
    expect(first).not.toContain(lim(s).item.id);
    expect(lim(s).used.slice(0, first.length)).toEqual(first);
  });
});

describe("Mentira Sincera em sala", () => {
  const men = (s: RoomState) => s.match!.state as MentiraState;
  it("só quem conta vê a missão, a turma vota no próprio celular e revela sozinho", () => {
    let s = act(lobby(4), "a", { type: "set-game", game: "mentira" });
    s = act(s, "a", { type: "start" });
    const teller = men(s).tellerId;
    const voters = IDS.slice(0, 4).filter((id) => id !== teller);
    expect(() => act(s, voters[0]!, { type: "game", action: { type: "start-telling" } })).toThrow(RuleError);
    const peek = viewRoom(s, voters[0]!, presence, clock);
    expect(peek.match?.game === "mentira" && peek.match.state.truth).toBeNull();
    s = act(s, teller, { type: "game", action: { type: "seen" } });
    s = act(s, teller, { type: "game", action: { type: "start-telling" } });
    s = act(s, teller, { type: "game", action: { type: "open-vote" } });
    for (const v of voters) s = act(s, v, { type: "game", action: { type: "choose", choice: "verdade" } });
    expect(men(s).phase).toBe("reveal");
    const right = men(s).truth;
    expect(men(s).gained[teller]).toBe(right ? 0 : 3);
  });

  it("se quem conta sai, a vez dele termina sem pontos", () => {
    let s = act(lobby(4), "a", { type: "set-game", game: "mentira" });
    s = act(s, "a", { type: "start" });
    const teller = men(s).tellerId;
    s = act(s, teller, { type: "leave" });
    expect(men(s).phase).toBe("reveal");
    const host = s.hostId;
    s = act(s, host, { type: "game", action: { type: "next" } });
    expect(men(s).round).toBe(2);
  });
});

describe("Quem Sou Eu? em sala", () => {
  const qs = (s: RoomState) => s.match!.state as QuemSalaState;
  const startWith = (source: "amigos" | "app", n = 4) => {
    let s = act(lobby(n), "a", { type: "set-game", game: "quem-sou-eu" });
    s = act(s, "a", { type: "configure", quem: { source } });
    return act(s, "a", { type: "start" });
  };
  const q = (s: RoomState, who: string) => {
    const v = viewRoom(s, who, presence, clock);
    return v.match?.game === "quem-sou-eu" ? v.match.state : null!;
  };

  it("cada um escreve o personagem de outra pessoa e ninguém vê o próprio", () => {
    let s = startWith("amigos");
    expect(qs(s).phase).toBe("write");
    const ids = IDS.slice(0, 4);
    for (const id of ids) expect(qs(s).writerFor[id]).not.toBe(id);
    // Na fase de escrever, ninguém vê o que os outros escreveram.
    s = act(s, "a", { type: "game", action: { type: "write", name: "Faustão" } });
    expect(JSON.stringify(q(s, "b"))).not.toContain("Faustão");
    expect(q(s, "a").myWritten).toBe("Faustão");
    for (const id of ids.slice(1)) s = act(s, id, { type: "game", action: { type: "write", name: `Personagem de ${id}` } });
    expect(qs(s).phase).toBe("play");
    for (const id of ids) {
      const v = q(s, id);
      expect(v.identities[id]).toBeNull();
      const own = qs(s).identities[id]!.name;
      expect(JSON.stringify(v)).not.toContain(`"${own}"`);
      ids.filter((x) => x !== id).forEach((other) => expect(v.identities[other]?.name).toBe(qs(s).identities[other]!.name));
    }
  });

  it("roda de perguntas: só quem está na vez passa ou chuta; chute certo sai da roda com a colocação", () => {
    let s = startWith("app");
    expect(qs(s).phase).toBe("play");
    const first = qs(s).turnId!;
    const other = IDS.slice(0, 4).find((id) => id !== first)!;
    expect(() => act(s, other, { type: "game", action: { type: "pass" } })).toThrow(/sua vez/);
    s = act(s, first, { type: "game", action: { type: "guess", guess: qs(s).identities[first]!.name.toUpperCase() } });
    expect(qs(s).solved).toEqual([first]);
    expect(qs(s).turnId).not.toBe(first);
    expect(q(s, first).identities[first]?.name).toBe(qs(s).identities[first]!.name);
    expect(qs(s).scores[first]).toBe(4);
  });

  it("chute diferente vai para a turma decidir; quem chutou não pode julgar", () => {
    let s = startWith("app");
    const who = qs(s).turnId!;
    s = act(s, who, { type: "game", action: { type: "guess", guess: "algo nada a ver" } });
    expect(qs(s).pendingGuess?.playerId).toBe(who);
    expect(() => act(s, who, { type: "game", action: { type: "judge", ok: true } })).toThrow(/próprio chute/);
    const judge = IDS.slice(0, 4).find((id) => id !== who)!;
    s = act(s, judge, { type: "game", action: { type: "judge", ok: false } });
    expect(qs(s).pendingGuess).toBeNull();
    expect(qs(s).solved).toEqual([]);
    expect(qs(s).turnId).not.toBe(who);
    expect(qs(s).turns[who]).toBe(1);
  });

  it("quem saiu perde a vez e o jogo acaba quando todos acertam ou desistem", () => {
    let s = startWith("app", 3);
    const turn = qs(s).turnId!;
    s = act(s, turn, { type: "leave" });
    expect(qs(s).turnId).not.toBe(turn);
    while (qs(s).phase === "play" && qs(s).turnId !== turn) {
      s = act(s, qs(s).turnId!, { type: "game", action: { type: "give-up" } });
    }
    // Quem saiu continua "na roda", mas sem ninguém presente para jogar, quem comanda encerra.
    if (qs(s).phase === "play") s = act(s, s.hostId, { type: "game", action: { type: "finish" } });
    expect(qs(s).phase).toBe("end");
    expect(s.status).toBe("ended");
  });

  it("quem comanda sorteia os personagens que faltam", () => {
    let s = startWith("amigos", 3);
    s = act(s, "a", { type: "game", action: { type: "write", name: "Shrek" } });
    expect(() => act(s, "b", { type: "game", action: { type: "fill-missing" } })).toThrow(/Só quem comanda/);
    s = act(s, "a", { type: "game", action: { type: "fill-missing" } });
    expect(qs(s).phase).toBe("play");
    expect(Object.keys(qs(s).identities)).toHaveLength(3);
  });
});

describe("jogos extras em sala", () => {
  const start = (game: "provavel" | "eu-nunca" | "complete", n = 4) => {
    let s = act(lobby(n), "a", { type: "set-game", game });
    s = act(s, "a", { type: "configure", extra: { rounds: 3 } });
    return act(s, "a", { type: "start" });
  };
  const st = (s: RoomState) => s.match!.state as unknown as Record<string, unknown> & { phase: string; round: number; scores: Record<string, number> };
  const view = (s: RoomState, id: string) => viewRoom(s, id, presence, clock).match!.state as Record<string, unknown>;
  const g = (s: RoomState, who: string, action: Record<string, unknown>) => act(s, who, { type: "game", action: action as never });
  const ids4 = ["a", "b", "c", "d"];

  it("Quem é mais provável?: voto secreto até todos votarem e quem vota com a maioria pontua", () => {
    let s = start("provavel");
    s = g(s, "a", { type: "vote", targetId: "b" });
    expect(view(s, "c").votes).toEqual({});
    expect(() => g(s, "b", { type: "next" })).toThrow(/Só quem comanda/);
    for (const id of ["b", "c"]) s = g(s, id, { type: "vote", targetId: "b" });
    s = g(s, "d", { type: "vote", targetId: "d" });
    expect(st(s).phase).toBe("reveal");
    expect(st(s).winners).toEqual(["b"]);
    expect(st(s).scores).toMatchObject({ a: 1, b: 1, c: 1, d: 0 });
    expect((st(s).titles as Record<string, string[]>).b).toHaveLength(1);
    for (let i = 0; i < 2; i++) {
      s = g(s, "a", { type: "next" });
      for (const id of ids4) s = g(s, id, { type: "vote", targetId: "a" });
    }
    s = g(s, "a", { type: "next" });
    expect(st(s).phase).toBe("end");
    expect(s.status).toBe("ended");
  });

  it("Eu Nunca: respostas aparecem juntas e cada 'já fiz' soma", () => {
    let s = start("eu-nunca", 3);
    s = g(s, "a", { type: "answer", did: true });
    expect(view(s, "b").answers).toEqual({});
    expect(view(s, "b").answered).toEqual(["a"]);
    s = g(s, "b", { type: "answer", did: false });
    s = act(s, "c", { type: "leave" });
    expect(st(s).phase).toBe("reveal");
    expect(st(s).scores).toMatchObject({ a: 1, b: 0 });
  });

  it("Complete a frase: respostas sem nome, não vale votar na própria e voto vira ponto", () => {
    let s = start("complete", 3);
    s = g(s, "a", { type: "write", text: "um pato de gravata" });
    expect(JSON.stringify(view(s, "b"))).not.toContain("pato");
    s = g(s, "b", { type: "write", text: "a tia do zap" });
    s = g(s, "c", { type: "write", text: "um boleto vencido" });
    expect(st(s).phase).toBe("vote");
    const ballot = view(s, "a").ballot as { id: string; text: string; mine: boolean; author: string | null }[];
    expect(ballot.every((b) => b.author === null)).toBe(true);
    const mine = ballot.find((b) => b.mine)!;
    expect(() => g(s, "a", { type: "vote", ballotId: mine.id })).toThrow(/própria/);
    const pato = (st(s).ballot as { id: string; author: string }[]).find((b) => b.author === "a")!;
    const tia = (st(s).ballot as { id: string; author: string }[]).find((b) => b.author === "b")!;
    s = g(s, "a", { type: "vote", ballotId: tia.id });
    s = g(s, "b", { type: "vote", ballotId: pato.id });
    s = g(s, "c", { type: "vote", ballotId: pato.id });
    expect(st(s).phase).toBe("reveal");
    expect(st(s).scores).toMatchObject({ a: 2, b: 1, c: 0 });
  });

  it("recusa ação de outro jogo e configuração fora do limite", () => {
    let s = act(lobby(4), "a", { type: "set-game", game: "provavel" });
    expect(() => act(s, "a", { type: "configure", extra: { rounds: 99 } })).toThrow(/Escolha de 3 a 20/);
    s = act(s, "a", { type: "start" });
    expect(() => g(s, "a", { type: "write", text: "x" })).toThrow(/Ação inválida/);
  });
});

describe("jogos de desenho em sala", () => {
  const g = (s: RoomState, who: string, action: Record<string, unknown>, c: Partial<RoomCtx> = {}) => act(s, who, { type: "game", action: action as never }, c);
  const st = (s: RoomState) => s.match!.state as unknown as Record<string, unknown> & { phase: string };
  const view = (s: RoomState, id: string) => viewRoom(s, id, presence, clock).match!.state as Record<string, unknown>;
  const stroke = (id: string, g2 = id) => ({ id, g: g2, c: 0, w: 1, p: [10, 10, 200, 200, 300, 120] });

  it("Desenha Aí: só quem desenha vê a palavra, o desenho chega para todos e o chute certo pontua", () => {
    let s = act(lobby(3), "a", { type: "set-game", game: "desenha" });
    s = act(s, "a", { type: "configure", extra: { rounds: 1, seconds: 60 } });
    s = act(s, "a", { type: "start" });
    const drawer = st(s).drawerId as string;
    const others = ["a", "b", "c"].filter((id) => id !== drawer);
    expect((view(s, others[0]!).options as string[]).length).toBe(0);
    expect((view(s, drawer).options as string[]).length).toBe(3);
    s = g(s, drawer, { type: "choose", index: 0 });
    expect(s.deadline).toBe(clock + 60_000);
    const word = st(s).word as string;
    expect(view(s, others[0]!).word).toBeNull();
    expect(JSON.stringify(view(s, others[0]!))).not.toContain(`"${word}"`);
    s = g(s, drawer, { type: "draw", strokes: [stroke("s1"), stroke("s2", "s1")] });
    expect((view(s, others[0]!).strokes as unknown[]).length).toBe(2);
    expect(() => g(s, others[0]!, { type: "draw", strokes: [stroke("x")] })).toThrow(/Só quem está desenhando/);
    s = g(s, drawer, { type: "undo" });
    expect((st(s).strokes as unknown[]).length).toBe(0);
    s = g(s, others[0]!, { type: "guess", text: "nada a ver" });
    expect((st(s).feed as { text: string }[])[0]!.text).toBe("nada a ver");
    s = g(s, others[0]!, { type: "guess", text: word.toUpperCase() });
    expect(view(s, others[0]!).word).toBe(word);
    expect(view(s, others[1]!).word).toBeNull();
    s = g(s, others[1]!, { type: "guess", text: word });
    expect(st(s).phase).toBe("reveal");
    expect((st(s).scores as Record<string, number>)[others[0]!]).toBe(5);
    expect((st(s).scores as Record<string, number>)[drawer]).toBe(2);
  });

  it("Desenha Aí: o tempo acabando revela a palavra", () => {
    let s = act(lobby(3), "a", { type: "set-game", game: "desenha" });
    s = act(s, "a", { type: "start" });
    s = g(s, st(s).drawerId as string, { type: "choose", index: 1 });
    expect(() => act(s, "a", { type: "time-up" })).toThrow(/ainda não acabou/);
    s = act(s, "a", { type: "time-up" }, { now: s.deadline! + 1 });
    expect(st(s).phase).toBe("reveal");
    expect(s.deadline).toBeNull();
  });

  it("Telefone sem fio: cada etapa vê só o passo anterior e no fim todas as sequências aparecem", () => {
    let s = act(lobby(3), "a", { type: "set-game", game: "telefone" });
    s = act(s, "a", { type: "start" });
    for (const id of ["a", "b", "c"]) s = g(s, id, { type: "submit", text: `frase de ${id}` });
    expect(st(s).step).toBe(1);
    const task = view(s, "a").task as { kind: string; prompt: { kind: string; text: string } };
    expect(task.kind).toBe("drawing");
    expect(task.prompt.text).toMatch(/^frase de [bc]$/);
    expect(JSON.stringify(view(s, "a"))).not.toContain("frase de a");
    for (const id of ["a", "b", "c"]) s = g(s, id, { type: "submit", strokes: [stroke(`d-${id}`)] });
    const t2 = view(s, "b").task as { kind: string; prompt: { kind: string } };
    expect(t2.kind).toBe("text");
    expect(t2.prompt.kind).toBe("drawing");
    s = g(s, "a", { type: "submit", text: "um gato" });
    s = act(s, "c", { type: "leave" });
    expect(st(s).phase).toBe("play");
    s = g(s, "b", { type: "submit", text: "um cachorro" });
    expect(st(s).phase).toBe("show");
    expect(view(s, "b").chains).toHaveLength(1);
    for (let i = 0; i < 20 && st(s).phase === "show"; i++) s = g(s, "a", { type: "show-next" });
    expect(st(s).phase).toBe("end");
    expect(view(s, "b").chains).toHaveLength(3);
  });
});

describe("recursos da sala", () => {
  const g = (s: RoomState, who: string, action: Record<string, unknown>) => act(s, who, { type: "game", action: action as never });

  it("reações aparecem para todos, somem com o tempo e têm limite por pessoa", () => {
    let s = act(lobby(3), "b", { type: "react", emoji: "😂" });
    expect(viewRoom(s, "c", presence, clock).reactions.map((r) => r.e)).toEqual(["😂"]);
    s = act(s, "b", { type: "react", emoji: "🔥" });
    expect(s.reactions).toHaveLength(1);
    s = act(s, "b", { type: "react", emoji: "🔥" }, { now: clock + 500 });
    expect(s.reactions).toHaveLength(2);
    expect(viewRoom(s, "c", presence, clock + 20_000).reactions).toHaveLength(0);
    expect(() => act(s, "b", { type: "react", emoji: "💩" })).toThrow(/desconhecida/);
  });

  it("no fim da partida, soma medalhas da noite e sorteia prenda para o último", () => {
    let s = act(lobby(4), "a", { type: "set-game", game: "eu-nunca" });
    s = act(s, "a", { type: "configure", extra: { rounds: 3 } });
    s = act(s, "a", { type: "start" });
    const answers: Record<string, boolean> = { a: true, b: true, c: false, d: false };
    for (let r = 0; r < 3; r++) {
      for (const id of ["a", "b", "c", "d"]) s = g(s, id, { type: "answer", did: id === "c" ? r === 0 : answers[id]! });
      s = g(s, "a", { type: "next" });
    }
    expect(s.status).toBe("ended");
    const v = viewRoom(s, "b", presence, clock);
    expect(v.night.scores).toMatchObject({ a: 3, b: 3, c: 2 });
    expect(v.night.matches).toHaveLength(1);
    expect(v.night.matches[0]!.winners.sort()).toEqual(["a", "b"]);
    expect(v.penalty?.playerId).toBe("d");
    const before = v.penalty!.text;
    s = act(s, "a", { type: "reroll-penalty" });
    expect(s.penalty!.text).not.toBe(before);
    s = act(s, "a", { type: "back-to-lobby" });
    expect(viewRoom(s, "b", presence, clock).penalty).toBeNull();
    expect(viewRoom(s, "b", presence, clock).night.scores.a).toBe(3);
    s = act(s, "a", { type: "reset-night" });
    expect(s.night!.matches).toHaveLength(0);
  });

  it("prendas podem ser desligadas, e enfeite troca no lobby (coroa não se escolhe)", () => {
    let s = act(lobby(3), "a", { type: "set-penalties", on: false });
    expect(viewRoom(s, "a", presence, clock).penaltiesOn).toBe(false);
    s = act(s, "b", { type: "set-look", accessory: "oculos" });
    expect(s.players.find((p) => p.id === "b")?.accessory).toBe("oculos");
    expect(() => act(s, "b", { type: "set-look", accessory: "coroa" })).toThrow(/coroa/);
  });
});

describe("pacotes da turma na sala", () => {
  it("quem comanda traz um pacote do celular e ele vira tema da partida", () => {
    let s = act(lobby(3), "a", { type: "set-game", game: "provavel" });
    const set = { id: "abc", name: "Faculdade", game: "provavel" as const, lines: ["Quem é mais provável de dormir na aula do Paulo?"] };
    expect(() => act(s, "b", { type: "upload-custom", set })).toThrow(/Só quem comanda/);
    s = act(s, "a", { type: "upload-custom", set });
    expect(viewRoom(s, "b", presence, clock).customThemes).toEqual([{ id: "meu-abc", name: "Faculdade", game: "provavel" }]);
    s = act(s, "a", { type: "configure", themes: ["meu-abc"] });
    s = act(s, "a", { type: "start" });
    expect((s.match!.state as unknown as { prompt: { text: string } }).prompt.text).toBe("Quem é mais provável de dormir na aula do Paulo?");
  });

  it("pacote do Infiltrado entra no sorteio de pares", () => {
    let s = act(lobby(4), "a", { type: "set-game", game: "infiltrado" });
    s = act(s, "a", { type: "upload-custom", set: { id: "x1", name: "Bares", game: "infiltrado", lines: ["Bar do Zé / Boteco da esquina"] } });
    s = act(s, "a", { type: "configure", themes: ["meu-x1"] });
    s = act(s, "a", { type: "start" });
    expect(inf(s).pair.major).toBe("Bar do Zé");
  });

  it("recusa pacote inválido", () => {
    const s = act(lobby(3), "a", { type: "set-game", game: "infiltrado" });
    expect(() => act(s, "a", { type: "upload-custom", set: { id: "y", name: "Ruim", game: "infiltrado", lines: ["sem barra"] } })).toThrow(/barra/);
  });
});

describe("É sexo ou não é? em sala", () => {
  const g = (s: RoomState, who: string, action: Record<string, unknown>) => act(s, who, { type: "game", action: action as never });
  const st = (s: RoomState) => s.match!.state as unknown as { phase: string; verdict: string | null; scores: Record<string, number>; judged: { text: string; verdict: string; pct: number }[] };

  it("voto secreto até todos votarem, veredito da maioria e Hall no fim", () => {
    let s = act(lobby(3), "a", { type: "set-game", game: "sexo" });
    s = act(s, "a", { type: "configure", extra: { rounds: 3 } });
    s = act(s, "a", { type: "start" });
    s = g(s, "a", { type: "vote", yes: true });
    expect((viewRoom(s, "b", presence, clock).match!.state as { votes: object }).votes).toEqual({});
    s = g(s, "b", { type: "vote", yes: true });
    s = g(s, "c", { type: "vote", yes: false });
    expect(st(s).phase).toBe("reveal");
    expect(st(s).verdict).toBe("sexo");
    expect(st(s).scores).toMatchObject({ a: 1, b: 1, c: 0 });
    expect(st(s).judged[0]!.pct).toBe(67);
    s = g(s, "a", { type: "next" });
    s = g(s, "a", { type: "vote", yes: true });
    s = g(s, "b", { type: "vote", yes: false });
    s = act(s, "c", { type: "leave" });
    expect(st(s).verdict).toBe("empate");
    expect(st(s).scores).toMatchObject({ a: 1, b: 1 });
    s = g(s, "a", { type: "next" });
    s = g(s, "a", { type: "vote", yes: false });
    s = g(s, "b", { type: "vote", yes: false });
    s = g(s, "a", { type: "next" });
    expect(s.status).toBe("ended");
    expect(st(s).judged.map((j) => j.verdict)).toEqual(["sexo", "empate", "nao"]);
  });
});

describe("apelido e enfeites", () => {
  it("aceita apelido de até 24 letras e bigode como enfeite", () => {
    let s = lobby(1);
    s = joinRoom(s, { id: "z", nickname: "Maria Eduarda Fernandes", piece: "estrela", accessory: "bigode" }, clock);
    expect(s.players.find((p) => p.id === "z")?.nickname).toBe("Maria Eduarda Fernandes");
    expect(s.players.find((p) => p.id === "z")?.accessory).toBe("bigode");
    expect(() => joinRoom(s, { id: "y", nickname: "x".repeat(25), piece: "pino" }, clock)).toThrow(/1 a 24 letras/);
  });
});
