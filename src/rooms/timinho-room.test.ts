import { describe, expect, it } from "vitest";
import { seeded, type PieceKind } from "@/engine/core";
import { TIMINHO_EXEMPLO } from "@/content/timinho-exemplo";
import type { CopaState, CopaView } from "@/engine/timinho-copa";
import type { ConvState, ConvView } from "@/engine/timinho-convocacao";
import { createRoomState, joinRoom, reduceRoom, viewRoom, viewRoomForTv, type RoomAction, type RoomGame, type RoomPools, type RoomState } from "./room";
import { roomActionSchema } from "./schema";

const pools: RoomPools = { nota: [], infiltrado: [], quiz: [], prefere: [], limite: [], mentira: [], quem: [] };
const ids = ["a", "b", "c", "d", "e"].map((x) => `${x}0000000-0000-4000-8000-000000000000`);
const [a, b] = ids as [string, string];

function sala(n = 5) {
  const rng = seeded(5);
  let now = 1_000_000;
  let s = createRoomState("GOLS", { id: a, nickname: "Ana", piece: "pino" }, now, {} as Record<RoomGame, string[]>);
  ["Beto", "Caio", "Duda", "Edu"].slice(0, n - 1).forEach((nickname, i) => (s = joinRoom(s, { id: ids[i + 1]!, nickname, piece: "pino" as PieceKind }, now)));
  const act = (quem: string, raw: unknown) => {
    // Passa pelo mesmo filtro da internet: campo perdido no caminho aparece aqui.
    const action = roomActionSchema.parse(raw) as RoomAction;
    return (s = reduceRoom(s, quem, action, { now, rng, pools, presence: Object.fromEntries(ids.map((id) => [id, now])) }));
  };
  const m = () => s.match!.state as unknown as ConvState;
  const rodada = () => {
    act(a, { type: "game", action: { type: "seguir" } });
    for (const id of ids.slice(0, n)) act(id, { type: "game", action: { type: "criar", apelido: `ap-${m().round}-${id[0]}`, frase: `fr-${m().round}-${id[0]}`, poder: "nunca", acessorios: ["fone", "gravata"] } });
    while (s.status === "playing" && (m().phase === "mostrar" || m().phase === "nota")) {
      if (m().phase === "mostrar") for (const id of ids.slice(0, n)) if (m().phase === "mostrar" && m().fila[m().vez]!.amigo !== id) act(id, { type: "game", action: { type: "avaliar", voto: { nota: 7, chute: 9, marcacao: 1, folego: 4 } } });
      act(a, { type: "game", action: { type: "seguir" } });
    }
  };
  act(a, { type: "set-game", game: "timinho" });
  return { get s() { return s; }, set s(v: RoomState) { s = v; }, act, m, rodada, passa: (ms: number) => (now += ms) };
}

describe("Timinho na sala", () => {
  it("três rodadas com cinco pessoas: baralho pronto, guardado no lobby e continuado depois", () => {
    const r = sala();
    r.act(a, { type: "start" });
    for (let i = 0; i < 3; i++) r.rodada();
    expect(r.s.status).toBe("ended");
    const v = viewRoom(r.s, b, {}, 0).match!.state as ConvView;
    expect(v.falta.pronto).toBe(true);
    expect(v.baralho!.cartas[0]).toMatchObject({ poder: "nunca", acessorios: ["fone", "gravata"] });
    // Sem pontos: ninguém ganha medalha nem prenda.
    expect(r.s.night!.scores).toEqual({});
    expect(r.s.penalty).toBeNull();
    r.act(a, { type: "back-to-lobby" });
    expect(viewRoom(r.s, b, {}, 0).baralho!.cartas).toHaveLength(15);
    expect(viewRoomForTv(r.s, {}, 0).baralho).toBeNull();
    r.act(a, { type: "configure", extra: { rounds: 1 } });
    r.act(a, { type: "start" });
    r.rodada();
    expect(r.m().baralho.figurinhas).toHaveLength(20);
    // Voltar no meio da partida também não perde as figurinhas.
    r.act(a, { type: "rematch" });
    r.act(a, { type: "back-to-lobby" });
    expect(r.s.baralho!.figurinhas).toHaveLength(20);
  });

  it("veto funciona no jogo, no fim e no lobby, e não sobra cópia do texto na sala", () => {
    const r = sala();
    r.act(a, { type: "configure", extra: { rounds: 1 } });
    r.act(a, { type: "start" });
    r.rodada();
    const some = (quem: string, id: string) => {
      const f = (r.s.baralho ?? r.m().baralho).figurinhas.find((x) => x.id === id)!;
      const outro = ids.find((x) => x !== f.amigo)!;
      expect(() => r.act(outro, { type: "baralho", op: "apagar", id })).toThrow(/aparece na figurinha/);
      r.act(quem, { type: "baralho", op: "apagar", id });
      expect(JSON.stringify(r.s)).not.toContain(f.frase);
    };
    const f1 = r.m().baralho.figurinhas[0]!;
    some(f1.amigo, f1.id);
    expect(r.s.status).toBe("ended");
    r.act(a, { type: "back-to-lobby" });
    const f2 = r.s.baralho!.figurinhas[0]!;
    some(f2.amigo, f2.id);
    // Durante a próxima partida a sala não guarda uma segunda cópia.
    r.act(a, { type: "start" });
    expect(r.s.baralho).toBeNull();
    const f3 = r.m().baralho.figurinhas[0]!;
    some(f3.amigo, f3.id);
  });

  it("quem comanda apaga a figurinha de quem já saiu, e só quem comanda zera o baralho", () => {
    const r = sala();
    r.act(a, { type: "configure", extra: { rounds: 1 } });
    r.act(a, { type: "start" });
    r.rodada();
    r.act(a, { type: "back-to-lobby" });
    const doBeto = r.s.baralho!.figurinhas.find((f) => f.amigo === b)!;
    expect(() => r.act(a, { type: "baralho", op: "apagar", id: doBeto.id })).toThrow();
    r.act(b, { type: "leave" });
    r.act(a, { type: "baralho", op: "apagar", id: doBeto.id });
    expect(r.s.baralho!.figurinhas).toHaveLength(4);
    expect(() => r.act(ids[2]!, { type: "baralho", op: "zerar" })).toThrow();
    r.act(a, { type: "baralho", op: "zerar" });
    expect(viewRoom(r.s, a, {}, 0).baralho).toBeNull();
  });

  it("o prazo é do servidor: antes da hora não fecha, depois completa com sugestões", () => {
    const r = sala(3);
    r.act(a, { type: "start" });
    r.act(a, { type: "game", action: { type: "seguir" } });
    expect(() => r.act(b, { type: "time-up" })).toThrow(/ainda/);
    r.passa(64_000);
    r.act(b, { type: "time-up" });
    expect(r.m().phase).toBe("mostrar");
    expect(r.m().fila).toHaveLength(3);
  });

  it("o telão não recebe tarefas nem figurinhas que ainda não apareceram", () => {
    const r = sala();
    r.act(a, { type: "start" });
    r.act(a, { type: "game", action: { type: "seguir" } });
    r.act(b, { type: "game", action: { type: "criar", apelido: "SEGREDO", frase: "NAO-MOSTRAR", poder: null, acessorios: [] } });
    const tv = viewRoomForTv(r.s, {}, 0);
    expect(JSON.stringify(tv)).not.toMatch(/SEGREDO|NAO-MOSTRAR/);
    expect((tv.match!.state as ConvView).tarefa).toBeNull();
  });

  it("mata-mata: o telão não recebe o sorteio, o álbum nem o placar do jogo que vai passar, e o veto some com o texto", () => {
    const r = sala();
    // Um baralho pronto, com os amigos trocados pelas pessoas da sala.
    const dono = new Map(TIMINHO_EXEMPLO.amigos.map((x, i) => [x.id, ids[i % 5]!]));
    r.s = {
      ...r.s,
      turma: { id: "t1", nome: "Os de sempre", pessoas: { [a]: "conta-secreta" }, guardadas: [] },
      baralho: { ...TIMINHO_EXEMPLO, amigos: r.s.players.map((p) => ({ id: p.id, name: p.nickname, piece: p.piece })), figurinhas: TIMINHO_EXEMPLO.figurinhas.map((f) => ({ ...f, amigo: dono.get(f.amigo)! })) },
    };
    // A conta da turma fica no servidor: cada um só sabe se ele mesmo está ligado.
    expect(viewRoom(r.s, a, {}, 0).turma).toMatchObject({ nome: "Os de sempre", eu: true, novas: 24 });
    expect(viewRoom(r.s, b, {}, 0).turma!.eu).toBe(false);
    expect(JSON.stringify([viewRoom(r.s, b, {}, 0), viewRoomForTv(r.s, {}, 0)])).not.toContain("conta-secreta");

    r.act(a, { type: "configure", extra: { modo: "copa" } });
    r.act(a, { type: "start" });
    const copa = () => r.s.match!.state as unknown as CopaState;
    const tv = () => viewRoomForTv(r.s, {}, 0).match!.state as unknown as CopaView;
    expect(copa().phase).toBe("montar");
    expect(r.s.baralho).toBeNull();
    expect(tv()).toMatchObject({ sorteio: null, meuTime: null, baralho: null });
    const frases = copa().baralho.figurinhas.map((f) => f.frase);
    expect(frases.filter((f) => JSON.stringify(viewRoomForTv(r.s, {}, 0)).includes(f))).toEqual([]);

    const minha = copa().baralho.figurinhas.find((f) => f.amigo === b)!;
    r.act(b, { type: "baralho", op: "apagar", id: minha.id });
    expect(JSON.stringify(r.s)).not.toContain(minha.frase);

    for (let i = 0; i < 6 && copa().phase !== "jogo"; i++) {
      r.passa(400_000);
      r.act(b, { type: "time-up" });
    }
    expect(copa().phase).toBe("jogo");
    expect(tv().rodadas.flat().find((c) => c.agora)!.placar).toBeNull();
    expect(tv().campeao).toBeNull();
  });

  it("configuração: épocas de 3 a 5 e só quem comanda passa adiante", () => {
    const r = sala();
    expect(() => r.act(a, { type: "configure", extra: { epocas: "Escola|escola|Hoje" } })).toThrow(/3 a 5/);
    r.act(a, { type: "configure", extra: { epocas: "Escola| Praia |Hoje" } });
    expect(r.s.config.extra!.timinho!.epocas).toBe("Escola|Praia|Hoje");
    r.act(a, { type: "start" });
    expect(() => r.act(b, { type: "game", action: { type: "seguir" } })).toThrow(/comanda/);
    expect(() => r.act(b, { type: "game", action: { type: "criar", apelido: "x", frase: "y", poder: "voar", acessorios: [] } })).toThrow();
  });
});
