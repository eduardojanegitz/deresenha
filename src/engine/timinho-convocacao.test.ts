import { describe, expect, it } from "vitest";
import { PIECE_KINDS, seeded, type Player } from "./core";
import { FIGURINHAS_MIN } from "./timinho-baralho";
import { apagar, AVALIAR_MS, BARALHO_MAX, createConvocacao, CRIAR_MS, EPOCA_MAX, FOLGA_MS, lerEpocas, limparTexto, reduceConvocacao, verBaralho, viewConvocacaoFor, type ConvAction, type ConvState } from "./timinho-convocacao";

const NOW = 1_000_000;
const EPOCAS = ["Escola", "Churrasco", "Hoje"];
const gente = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Pessoa ${i}`, piece: PIECE_KINDS[i % PIECE_KINDS.length]! }));

function jogo(n = 5, rounds = 3, seed = 7) {
  const rng = seeded(seed);
  let s = createConvocacao({ rounds, epocas: EPOCAS }, gente(n), null, rng);
  const absent = new Set<string>();
  const ids = s.players.map((p) => p.id);
  const go = (a: ConvAction) => (s = reduceConvocacao(s, a, { now: NOW, absent }, rng));
  const criar = (playerId: string) => go({ type: "criar", playerId, apelido: `apelido ${s.round} ${playerId}`, frase: `frase ${s.round} ${playerId}`, poder: "fominha", acessorios: ["fone"] });
  const votar = (playerId: string, nota = 6) => go({ type: "avaliar", playerId, voto: { nota, chute: 8, marcacao: 2, folego: 5 } });
  const mostrarTudo = () => {
    while (s.phase === "mostrar" || s.phase === "nota") {
      if (s.phase === "mostrar") for (const id of ids.filter((x) => x !== s.fila[s.vez]!.amigo && !absent.has(x))) votar(id, s.vez % 11);
      go({ type: "seguir" });
    }
  };
  return { get s() { return s; }, go, criar, votar, mostrarTudo, absent, ids };
}

describe("Hora da Convocação", () => {
  it.each([3, 4, 5, 7, 8, 12])("com %i pessoas, ninguém escreve de si e todos saem o mesmo tanto", (n) => {
    const j = jogo(n, 6);
    const vezes: Record<string, number> = {};
    const pares: string[] = [];
    while (j.s.phase !== "end") {
      const rodada = j.s.round;
      j.go({ type: "seguir" });
      const t = Object.entries(j.s.tarefas);
      expect(t).toHaveLength(n);
      for (const [quem, { amigo, epoca }] of t) {
        expect(quem).not.toBe(amigo);
        vezes[amigo] = (vezes[amigo] ?? 0) + 1;
        if (rodada <= EPOCAS.length) pares.push(`${amigo}/${epoca}`);
      }
      j.ids.forEach(j.criar);
      j.mostrarTudo();
    }
    expect(new Set(Object.values(vezes)).size).toBe(1);
    // Enquanto há época nova para a pessoa, não repete.
    expect(new Set(pares).size).toBe(pares.length);
    expect(new Set(j.s.baralho.figurinhas.map((f) => f.id)).size).toBe(j.s.baralho.figurinhas.length);
  });

  it("cinco amigos e três rodadas completam o baralho mínimo", () => {
    const j = jogo(5, 3);
    while (j.s.phase !== "end") {
      j.go({ type: "seguir" });
      j.ids.forEach(j.criar);
      j.mostrarTudo();
    }
    expect(j.s.baralho.figurinhas).toHaveLength(FIGURINHAS_MIN);
    expect(viewConvocacaoFor(j.s, "p0").falta.pronto).toBe(true);
    expect(viewConvocacaoFor(j.s, "p0").baralho!.minhas).toHaveLength(3);
  });

  it("tempo acabou: rascunho e quem não escreveu nada ganham sugestões", () => {
    const j = jogo(4);
    j.go({ type: "seguir" });
    expect(j.s.deadline).toBe(NOW + CRIAR_MS + FOLGA_MS);
    expect(() => j.go({ type: "criar", playerId: "p0", apelido: "  ", frase: "x", poder: null, acessorios: [] })).toThrow(/Sugestão/);
    j.go({ type: "criar", playerId: "p0", apelido: "do meu jeito", frase: "", poder: null, acessorios: [], parcial: true });
    expect(j.s.phase).toBe("criar");
    j.go({ type: "time-up" });
    expect(j.s.phase).toBe("mostrar");
    expect(j.s.fila).toHaveLength(4);
    expect(j.s.fila.filter((f) => f.apelido === "do meu jeito")).toHaveLength(1);
    for (const f of j.s.fila) expect(f.apelido && f.frase && f.poder).toBeTruthy();
  });

  it("segue sozinha quando todos os presentes terminam, sem esperar quem saiu", () => {
    const j = jogo(4);
    j.go({ type: "seguir" });
    j.criar("p0");
    j.criar("p0");
    expect(j.s.fila).toHaveLength(1);
    j.absent.add("p3");
    j.criar("p1");
    j.criar("p2");
    expect(j.s.phase).toBe("mostrar");
    for (const id of ["p0", "p1", "p2"]) if (j.s.phase === "mostrar" && j.s.fila[0]!.amigo !== id) j.votar(id);
    expect(j.s.phase).toBe("nota");
  });

  it("média das notas; sem nenhum voto fica no meio", () => {
    const j = jogo(4);
    j.go({ type: "seguir" });
    j.ids.forEach(j.criar);
    const [a, b, c] = j.ids.filter((x) => x !== j.s.fila[0]!.amigo) as [string, string, string];
    j.votar(a, 10);
    j.votar(b, 7);
    j.votar(b, 8); // mudou de ideia
    j.votar(c, 5);
    expect(j.s.baralho.figurinhas[0]).toMatchObject({ nota: 7.7, controles: { chute: 8, marcacao: 2, folego: 5 } });
    j.go({ type: "time-up" });
    expect(j.s.deadline).toBe(NOW + AVALIAR_MS + FOLGA_MS);
    j.go({ type: "time-up" });
    expect(j.s.baralho.figurinhas[1]).toMatchObject({ nota: 5, controles: { chute: 5, marcacao: 5, folego: 5 } });
  });

  it("a pessoa retratada não vota, e nota fora de 0 a 10 não passa", () => {
    const j = jogo(4);
    j.go({ type: "seguir" });
    j.ids.forEach(j.criar);
    const dono = j.s.fila[0]!.amigo;
    expect(() => j.votar(dono)).toThrow(/turma/);
    const outro = j.ids.find((x) => x !== dono)!;
    for (const n of [-1, 11, 5.5, Number.NaN]) expect(() => j.votar(outro, n)).toThrow();
  });

  it("nada na sala diz quem criou", () => {
    const j = jogo(5);
    j.go({ type: "seguir" });
    j.criar("p0");
    const outra = JSON.stringify(viewConvocacaoFor(j.s, "p1"));
    expect(outra).not.toContain("apelido 1 p0");
    expect(viewConvocacaoFor(j.s, "p1").tarefa).not.toBeNull();
    expect(viewConvocacaoFor(j.s, "").tarefa).toBeNull();
    ["p1", "p2", "p3", "p4"].forEach(j.criar);
    for (const f of j.s.fila) expect(Object.keys(f).sort()).toEqual(["acessorios", "amigo", "apelido", "epoca", "frase", "id", "poder"]);
    // As próximas da fila também não vazam antes da hora.
    const v = JSON.stringify(viewConvocacaoFor(j.s, "p1"));
    for (const f of j.s.fila.slice(1)) expect(v).not.toContain(f.apelido);
  });

  it("veto: some da mesa, do baralho e do estado, e só a pessoa retratada pode", () => {
    const j = jogo(5);
    j.go({ type: "seguir" });
    j.ids.forEach(j.criar);
    const f = j.s.fila[0]!;
    const outro = j.ids.find((x) => x !== f.amigo)!;
    expect(() => j.go({ type: "vetar", playerId: outro, id: f.id })).toThrow();
    j.go({ type: "vetar", playerId: f.amigo, id: f.id });
    expect(j.s.phase).toBe("nota");
    expect(viewConvocacaoFor(j.s, outro)).toMatchObject({ vetada: true, carta: null });
    expect(JSON.stringify(j.s)).not.toContain(f.apelido);
    expect(j.s.baralho.figurinhas).toHaveLength(0);
    // Depois de avaliada também some.
    j.go({ type: "seguir" });
    const g = j.s.fila[1]!;
    j.ids.filter((x) => x !== g.amigo).forEach((x) => j.votar(x));
    expect(j.s.baralho.figurinhas).toHaveLength(1);
    j.go({ type: "vetar", playerId: g.amigo, id: g.id });
    expect(JSON.stringify(j.s)).not.toContain(g.frase);
    expect(j.s.vetada).toBe(true);
    // Quem saiu da sala pede para quem comanda.
    j.go({ type: "seguir" });
    const h = j.s.fila[2]!;
    j.ids.filter((x) => x !== h.amigo).forEach((x) => j.votar(x));
    j.go({ type: "seguir" });
    expect(() => apagar(j.s.baralho, { id: h.id, playerId: outro === h.amigo ? "zz" : outro })).toThrow();
    expect(apagar(j.s.baralho, { id: h.id, playerId: outro, porAusente: true }).figurinhas).toHaveLength(0);
  });

  it("convocar mais continua o baralho, com épocas novas e gente nova", () => {
    const j = jogo(5, 1);
    j.go({ type: "seguir" });
    j.ids.forEach(j.criar);
    j.mostrarTudo();
    const antes = j.s.baralho;
    const s2 = createConvocacao({ rounds: 1, epocas: ["Praia", "escola", "Hoje"] }, gente(6), antes, seeded(2));
    expect(s2.baralho.figurinhas).toHaveLength(5);
    expect(s2.baralho.amigos).toHaveLength(6);
    expect(s2.baralho.epocas.filter((e) => e.id === "escola")).toHaveLength(1);
    const cheio = { ...antes, figurinhas: Array.from({ length: BARALHO_MAX }, (_, i) => ({ ...antes.figurinhas[0]!, id: `x${i}` })) };
    expect(() => createConvocacao({ rounds: 1, epocas: EPOCAS }, gente(5), cheio, seeded(2))).toThrow(/cheio/);
  });

  it("amigos com a mesma peça ganham cores diferentes, sempre as mesmas", () => {
    const iguais = gente(6).map((p) => ({ ...p, piece: "pino" as const }));
    const s = createConvocacao({ rounds: 1, epocas: EPOCAS }, iguais, null, seeded(1));
    expect(new Set(s.baralho.amigos.map((a) => a.cor ?? a.piece)).size).toBe(6);
    const s2 = createConvocacao({ rounds: 1, epocas: EPOCAS }, iguais, s.baralho, seeded(9));
    expect(s2.baralho.amigos).toEqual(createConvocacao({ rounds: 1, epocas: EPOCAS }, iguais, null, seeded(3)).baralho.amigos);
  });

  it("se quase todo mundo sair, a convocação termina em vez de travar", () => {
    const j = jogo(3);
    j.absent.add("p1").add("p2");
    j.go({ type: "seguir" });
    expect(j.s.phase).toBe("end");
  });

  it("limpa o texto e as épocas", () => {
    expect(limparTexto("  oi\n\n<b>gente</b>\u202e \u0007 ", 90)).toBe("oi <b>gente</b>");
    expect([...limparTexto("😀".repeat(50), 28)]).toHaveLength(28);
    expect(lerEpocas(`Escola| escola |Hoje||${"x".repeat(60)}`)).toEqual(["Escola", "Hoje", "x".repeat(EPOCA_MAX)]);
  });

  it("baralho vazio não quebra", () => {
    expect(verBaralho({ amigos: [], epocas: [], figurinhas: [] }, "p0")).toMatchObject({ cartas: [], minhas: [] });
  });
});
