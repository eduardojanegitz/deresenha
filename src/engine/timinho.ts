import { apagarTexto, cartasDe, falta, repartir, PONTOS, type Amigo, type Atributos, type Baralho, type Carta, type Epoca, type Raridade } from "./timinho-baralho";
import type { AcessorioId, PoderId } from "@/content/timinho";
import { assertRule, seeded, shuffle } from "./core";

/**
 * Timinho, a montagem: cinco vagas, um dado que sorteia a época e três figurinhas por vez.
 *
 * O sorteio não é guardado: sai sempre da semente, da vaga e da troca. Por isso, na Rodada do
 * Dia, todo mundo recebe os mesmos sorteios, e trocar um não mexe nos próximos.
 * A semente e as cartas nunca vão para o celular: `verCampanha` é o único caminho para fora.
 */
export const VAGAS = ["gol", "zaga", "meio-1", "meio-2", "ataque"] as const;
export type Vaga = (typeof VAGAS)[number];
export const VAGA_NOME: Record<Vaga, string> = { gol: "Gol", zaga: "Zaga", "meio-1": "Meio", "meio-2": "Meio", ataque: "Ataque" };
export const TROCAS = 2;
export const OPCOES = 3;
export const AVISO_COMPLETOU = "Faltou gente nesse churrasco.";
export const AVISO_VETO = "Essa não foi liberada pela CBF.";

/** "raca": números à mostra. "olho": só apelido e frase, e vale uma estrela. */
export type Modo = "raca" | "olho";

export interface Campanha {
  seed: number;
  modo: Modo;
  amigos: Amigo[];
  epocas: Epoca[];
  /** As cartas como estavam no começo: figurinha nova não muda uma campanha em andamento. */
  cartas: Carta[];
  time: Partial<Record<Vaga, string>>;
  trocas: number;
  /** Trocas já feitas na vaga de agora. */
  troca: number;
  rolou: boolean;
}

export type AcaoCampanha = { type: "dado" } | { type: "trocar" } | { type: "escalar"; carta: string; vaga: Vaga };

/** Mistura a semente com o assunto do sorteio, para um sorteio não mexer no outro. */
export function semente(seed: number, ...partes: (string | number)[]): number {
  let h = (seed ^ 0x811c9dc5) >>> 0;
  for (const ch of partes.join("|")) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

/** Guarda as cartas do momento. Na Rodada do Dia, todos usam a mesma lista. */
export function fotografar(b: Baralho): Pick<Campanha, "amigos" | "epocas" | "cartas"> {
  return { amigos: b.amigos, epocas: b.epocas, cartas: cartasDe(b.figurinhas) };
}

export function novaCampanha(foto: Pick<Campanha, "amigos" | "epocas" | "cartas">, seed: number, modo: Modo): Campanha {
  const f = falta(foto.cartas.filter((c) => !c.vetada));
  assertRule(f.pronto, "deck", "O baralho ainda está pequeno: são pelo menos 15 figurinhas de 5 amigos.");
  assertRule(foto.epocas.length > 0, "deck", "O baralho precisa de pelo menos uma época.");
  return comecarCampanha(foto, seed, modo);
}
/** Sem conferir o tamanho: no mata-mata, um veto no meio da montagem não pode tirar o time de ninguém. */
export const comecarCampanha = (foto: Pick<Campanha, "amigos" | "epocas" | "cartas">, seed: number, modo: Modo): Campanha => ({ ...foto, seed, modo, time: {}, trocas: TROCAS, troca: 0, rolou: false });

const escalados = (c: Campanha) => VAGAS.filter((v) => c.time[v]).length;
export const completo = (c: Campanha) => escalados(c) === VAGAS.length;

/** Só entra se os vetos acabarem com todos os amigos disponíveis no meio de uma campanha. */
const gandula = (n: number): Carta => {
  const controles = { chute: 5, marcacao: 5, folego: 5 };
  return { id: `gandula-${n}`, amigo: `gandula-${n}`, epoca: "", apelido: "que estava passando", frase: "só veio buscar a bola", poder: null, acessorios: [], nota: 0, controles, raridade: "bagre", atributos: repartir(PONTOS.bagre, controles) };
};

export function cartaDe(c: Campanha, id: string): Carta | undefined {
  return id.startsWith("gandula-") ? gandula(Number(id.slice(8))) : c.cartas.find((x) => x.id === id);
}

export interface Sorteio {
  epoca: Epoca;
  opcoes: Carta[];
  /** Vieram cartas de outras épocas para completar. */
  completou: boolean;
}

/** O sorteio da vaga de agora. Nada antes de tocar no dado. */
export function sorteioDe(c: Campanha): Sorteio | null {
  if (!c.rolou || completo(c)) return null;
  const n = escalados(c);
  // As épocas de uma vaga já saem em fila: trocar mostra sempre outra.
  const fila = shuffle(seeded(semente(c.seed, "epoca", n)), c.epocas);
  const epoca = fila[c.troca % fila.length]!;
  const usados = new Set(VAGAS.flatMap((v) => (c.time[v] ? [cartaDe(c, c.time[v])!.amigo] : [])));
  // Embaralha TODAS e filtra depois: quem escalou amigos diferentes continua vendo a mesma fila.
  const ordem = shuffle(seeded(semente(c.seed, "cartas", n, c.troca)), c.cartas).filter((x) => !x.vetada && !usados.has(x.amigo));
  const daEpoca = ordem.filter((x) => x.epoca === epoca.id).slice(0, OPCOES);
  const outras = ordem.filter((x) => x.epoca !== epoca.id).slice(0, OPCOES - daEpoca.length);
  const opcoes = [...daEpoca, ...outras];
  return { epoca, opcoes: opcoes.length > 0 ? opcoes : [gandula(n)], completou: daEpoca.length < OPCOES };
}

export function reduceCampanha(c: Campanha, a: AcaoCampanha): Campanha {
  assertRule(!completo(c), "full", "O time já está completo.");
  switch (a.type) {
    case "dado":
      assertRule(!c.rolou, "rolled", "Escolha uma das figurinhas antes de sortear de novo.");
      return { ...c, rolou: true };
    case "trocar":
      assertRule(c.rolou, "order", "Toque no dado primeiro.");
      assertRule(c.trocas > 0, "swaps", "Suas trocas acabaram.");
      return { ...c, trocas: c.trocas - 1, troca: c.troca + 1 };
    case "escalar": {
      const s = sorteioDe(c);
      assertRule(s, "order", "Toque no dado primeiro.");
      assertRule(VAGAS.includes(a.vaga), "slot", "Essa vaga não existe.");
      assertRule(!c.time[a.vaga], "slot", "Essa vaga já tem dono.");
      assertRule(!cartaDe(c, a.carta)?.vetada, "veto", AVISO_VETO);
      assertRule(s.opcoes.some((x) => x.id === a.carta), "card", "Essa figurinha não está no seu sorteio.");
      return { ...c, time: { ...c.time, [a.vaga]: a.carta }, troca: 0, rolou: false };
    }
  }
}

/** Tempo esgotado: o que falta sai do próprio sorteio, sempre a primeira opção na primeira vaga. */
export function completar(c: Campanha): Campanha {
  let next = c;
  while (!completo(next)) {
    if (!next.rolou) next = reduceCampanha(next, { type: "dado" });
    next = reduceCampanha(next, { type: "escalar", carta: sorteioDe(next)!.opcoes[0]!.id, vaga: VAGAS.find((v) => !next.time[v])! });
  }
  return next;
}

/** Veto depois que a campanha começou: o texto some já, e o time escalado fica como estava. */
export const vetarNaCampanha = (c: Campanha, id: string): Campanha => ({ ...c, cartas: apagarTexto(c.cartas, id) });

/** O time na ordem das vagas, pronto para `simular`. */
export function timeDe(c: Campanha): Carta[] {
  assertRule(completo(c), "team", "Faltam vagas para completar o time.");
  return VAGAS.map((v) => cartaDe(c, c.time[v]!)!);
}

/* ---------- o que o celular pode ver ---------- */

export interface CartaVista {
  id: string;
  vetada: boolean;
  nome: string;
  piece: Amigo["piece"] | null;
  cor: Amigo["piece"] | null;
  apelido: string;
  frase: string;
  epoca: string;
  acessorios: AcessorioId[];
  /** Nulos no modo No olho, até a campanha acabar. */
  raridade: Raridade | null;
  atributos: Atributos | null;
  poder: PoderId | null;
}

export function verCarta(c: Pick<Campanha, "amigos" | "epocas">, x: Carta, aberta: boolean): CartaVista {
  const amigo = x.vetada ? undefined : c.amigos.find((a) => a.id === x.amigo);
  return {
    id: x.id,
    vetada: !!x.vetada,
    nome: x.vetada ? "" : (amigo?.name ?? "Gandula"),
    piece: amigo?.piece ?? null,
    cor: amigo?.cor ?? amigo?.piece ?? null,
    apelido: x.apelido,
    frase: x.frase,
    epoca: c.epocas.find((e) => e.id === x.epoca)?.label ?? "",
    acessorios: x.acessorios,
    raridade: aberta ? x.raridade : null,
    atributos: aberta ? x.atributos : null,
    poder: aberta ? x.poder : null,
  };
}

/** `acabou`: depois do último jogo, o modo No olho mostra tudo. */
export function verCampanha(c: Campanha, acabou = false) {
  const aberta = c.modo === "raca" || acabou;
  const s = sorteioDe(c);
  return {
    modo: c.modo,
    estrela: c.modo === "olho",
    trocas: c.trocas,
    /** Trocas já feitas na vaga de agora: cada sorteio novo tem o seu número. */
    troca: c.troca,
    completo: completo(c),
    time: VAGAS.map((vaga) => ({ vaga, carta: c.time[vaga] ? verCarta(c, cartaDe(c, c.time[vaga])!, aberta) : null })),
    sorteio: s && { epoca: s.epoca.label, opcoes: s.opcoes.map((x) => verCarta(c, x, aberta)), aviso: s.completou ? AVISO_COMPLETOU : null },
  };
}
export type CampanhaVista = ReturnType<typeof verCampanha>;
