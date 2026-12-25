import { ADVERSARIOS } from "@/content/timinho";
import { assertRule, seeded, shuffle, type Player, type Rng } from "./core";
import { completar, completo, comecarCampanha, reduceCampanha, semente, VAGAS, verCarta, type AcaoCampanha, type Campanha, type CartaVista } from "./timinho";
import { falta, fixar, soltar, type Baralho, type Carta, type Fixa } from "./timinho-baralho";
import { apagar, verBaralho, type BaralhoVista } from "./timinho-convocacao";
import { narrarConfronto } from "./timinho-narracao";
import { baterPenaltis, contra, duelo, passou, type Fase, type Jogo } from "./timinho-partida";

/**
 * Mata-mata do Timinho, na sala: todo mundo monta o time ao mesmo tempo, com o baralho da turma, e
 * os times se enfrentam um jogo por vez, no telão e nos celulares.
 *
 *   montar (2 min) → chave → jogo → chave → jogo → … → end
 *
 * Com número quebrado entram times inventados, sempre contra alguém da turma na primeira rodada. O
 * texto das figurinhas fica só em `baralho`: apagou, some daqui também, com o mesmo resultado.
 */
export const MONTAR_MS = 120_000;
export const COPA_FOLGA_MS = 3_000;
const CHAVE_MS = 9_000;
const ENTRE_MS = 6_500;
/** O jogo acabou na tela: tempo de ler o placar final. */
const DEPOIS_MS = 5_000;
export const JOGADAS_MAX = 24;
const FORCA_INVENTADO = 48;

/** Quem joga: o id de alguém da turma ou `inv:<adversário>`. */
type Lado = string;
const INV = "inv:";
export const inventado = (l: Lado) => l.startsWith(INV);
const idInventado = (l: Lado) => l.slice(INV.length);

export interface Confronto {
  a: Lado;
  b: Lado;
  jogo: Jogo | null;
}
export interface CopaState {
  game: "timinho";
  modo: "copa";
  players: Player[];
  phase: "montar" | "chave" | "jogo" | "end";
  baralho: Baralho;
  fixas: Fixa[];
  semente: number;
  /** Ids das cinco figurinhas de cada um, na ordem das vagas. */
  times: Record<string, string[]>;
  rodadas: Confronto[][];
  r: number;
  vez: number;
  scores?: Record<string, number>;
  ausentes: string[];
  deadline: number | null;
}
export type CopaAction = { type: "time"; playerId: string; jogadas: AcaoCampanha[]; parcial?: boolean } | { type: "vetar"; playerId: string; id: string; porAusente?: boolean } | { type: "seguir" } | { type: "time-up" } | { type: "auto" };
export interface CopaEnv {
  now: number;
  absent: ReadonlySet<string>;
}

export function createCopa(players: Player[], baralho: Baralho | null, env: CopaEnv, rng: Rng): CopaState {
  const f = falta(baralho?.figurinhas ?? []);
  assertRule(baralho && f.pronto, "deck", "O mata-mata usa as figurinhas da turma: são pelo menos 15, de 5 amigos. Jogue a Hora da Convocação antes.");
  return { game: "timinho", modo: "copa", players, phase: "montar", baralho, fixas: fixar(baralho), semente: Math.floor(rng() * 2 ** 32), times: {}, rodadas: [], r: 0, vez: 0, ausentes: [], deadline: env.now + MONTAR_MS + COPA_FOLGA_MS };
}

type Foto = Pick<Campanha, "amigos" | "epocas" | "cartas">;
const fotoDe = (s: CopaState): Foto => ({ amigos: s.baralho.amigos, epocas: s.baralho.epocas, cartas: soltar(s.fixas, s.baralho) });
const sorteDe = (s: CopaState, player: string) => semente(s.semente, "time", s.players.findIndex((p) => p.id === player));

/** Refaz a montagem no servidor. O que não bate com o sorteio é trocado pelo próprio sorteio. */
function montar(s: CopaState, player: string, jogadas: readonly AcaoCampanha[]): string[] {
  let c = comecarCampanha(fotoDe(s), sorteDe(s, player), "raca");
  for (const a of jogadas) {
    if (completo(c)) break;
    try {
      c = reduceCampanha(c, a);
    } catch {
      break;
    }
  }
  c = completar(c);
  return VAGAS.map((v) => c.time[v]!);
}

const semTime = (s: CopaState) => s.players.filter((p) => !s.times[p.id]);
const preencher = (s: CopaState, player: string, jogadas: readonly AcaoCampanha[]): CopaState => ({ ...s, times: { ...s.times, [player]: montar(s, player, jogadas) } });

export const cartasDoTime = (s: CopaState, player: string): Carta[] => {
  const todas = new Map(soltar(s.fixas, s.baralho).map((c) => [c.id, c]));
  return s.times[player]!.map((id) => todas.get(id) ?? gandulaDe(id));
};
/** Só entra se os vetos acabarem com todo mundo: ver `sorteioDe`. */
const gandulaDe = (id: string): Carta => ({ id, amigo: id, epoca: "", apelido: "que estava passando", frase: "só veio buscar a bola", poder: null, acessorios: [], nota: 0, controles: { chute: 5, marcacao: 5, folego: 5 }, raridade: "bagre", atributos: { chute: 43, marcacao: 43, folego: 44 } });

/* ---------- a chave ---------- */

/** Em cada jogo da primeira rodada há sempre alguém da turma do lado de lá ou de cá. */
export function primeiraRodada(ids: readonly string[], rng: Rng): Confronto[] {
  const ordem = shuffle(rng, ids);
  let tamanho = 2;
  while (tamanho < ordem.length) tamanho *= 2;
  const metade = tamanho / 2;
  const extras = shuffle(rng, ADVERSARIOS).map((a) => INV + a.id);
  return shuffle(
    rng,
    Array.from({ length: metade }, (_, i) => ({ a: ordem[i] ?? extras.pop()!, b: ordem[metade + i] ?? extras.pop()!, jogo: null })),
  );
}
export const faseDe = (jogos: number): Fase => (jogos === 1 ? "final" : jogos === 2 ? "semifinal" : jogos === 4 ? "quartas" : "oitavas");
const vencedor = (c: Confronto): Lado => (passou(c.jogo!) ? c.a : c.b);

/** Dois times inventados: ninguém viu esse jogo, só o placar chegou. */
function semPlateia(seed: number, fase: Fase, adversario: string): Jogo {
  const rng = seeded(seed);
  const [nos, eles] = [Math.floor(rng() * 4), Math.floor(rng() * 4)];
  return { adversario, fase, nos, eles, lances: [], penaltis: nos === eles ? baterPenaltis(rng, [0]) : null, resultado: nos > eles ? "vitoria" : nos === eles ? "empate" : "derrota" };
}

function jogar(s: CopaState, r: number, i: number): Jogo {
  const { a, b } = s.rodadas[r]![i]!;
  const fase = faseDe(s.rodadas[r]!.length);
  const seed = sementeDoJogo(s, r, i);
  if (inventado(a)) return semPlateia(seed, fase, idInventado(b));
  if (inventado(b)) return contra(seed, 0, cartasDoTime(s, a), { id: idInventado(b), forca: FORCA_INVENTADO }, fase);
  return duelo(seed, 0, cartasDoTime(s, a), cartasDoTime(s, b), fase);
}
const sementeDoJogo = (s: CopaState, r: number, i: number) => semente(s.semente, "confronto", r, i);

const nomeDe = (s: CopaState, l: Lado) => (inventado(l) ? ADVERSARIOS.find((a) => a.id === idInventado(l))!.name : `Time de ${s.players.find((p) => p.id === l)?.name ?? "alguém"}`);
const verTime = (s: CopaState, l: Lado): CartaVista[] => cartasDoTime(s, l).map((c) => verCarta(s.baralho, c, true));
const ladoDe = (s: CopaState, l: Lado) => ({ nome: nomeDe(s, l), time: verTime(s, l) });
/** Primeira rodada com muita gente anda mais rápido. */
const velocidade = (s: CopaState) => (s.rodadas[s.r]!.length >= 8 ? 1.7 : s.rodadas[s.r]!.length === 4 ? 1.2 : 1);

function duracao(s: CopaState, jogo: Jogo) {
  const c = s.rodadas[s.r]![s.vez]!;
  const { cenas, cobrancas } = narrarConfronto(sementeDoJogo(s, s.r, s.vez), jogo, ladoDe(s, c.a), inventado(c.b) ? null : ladoDe(s, c.b));
  return ([...cenas, ...cobrancas].reduce((t, x) => t + x.dur, 0) / velocidade(s)) * 1000;
}

const abrirChave = (s: CopaState, env: CopaEnv): CopaState => {
  const rng = seeded(semente(s.semente, "chave"));
  return { ...s, phase: "chave", rodadas: [primeiraRodada(s.players.map((p) => p.id), rng)], r: 0, vez: 0, deadline: env.now + CHAVE_MS };
};

const porJogo = (s: CopaState, r: number, i: number, jogo: Jogo): CopaState => ({ ...s, rodadas: s.rodadas.map((x, k) => (k === r ? x.map((c, j) => (j === i ? { ...c, jogo } : c)) : x)) });

function comecar(s: CopaState, env: CopaEnv): CopaState {
  const jogo = jogar(s, s.r, s.vez);
  const c = s.rodadas[s.r]![s.vez]!;
  const next = porJogo(s, s.r, s.vez, jogo);
  // Jogo sem ninguém da turma não ocupa a tela: vai direto para a chave.
  if (inventado(c.a)) return depois(next, env);
  return { ...next, phase: "jogo", deadline: env.now + duracao(next, jogo) + DEPOIS_MS };
}

function depois(s: CopaState, env: CopaEnv): CopaState {
  const rodada = s.rodadas[s.r]!;
  const chave = { ...s, phase: "chave" as const, deadline: env.now + ENTRE_MS };
  if (s.vez + 1 < rodada.length) return { ...chave, vez: s.vez + 1 };
  if (rodada.length === 1) return acabar(s);
  const v = rodada.map(vencedor);
  const proxima = Array.from({ length: v.length / 2 }, (_, i): Confronto => {
    const [a, b] = [v[i * 2]!, v[i * 2 + 1]!];
    // O time da turma fica sempre do lado de cá: é por ele que o narrador torce.
    return inventado(a) && !inventado(b) ? { a: b, b: a, jogo: null } : { a, b, jogo: null };
  });
  return { ...chave, rodadas: [...s.rodadas, proxima], r: s.r + 1, vez: 0 };
}

/** Um ponto por fase vencida. */
function acabar(s: CopaState): CopaState {
  const scores = Object.fromEntries(s.players.map((p) => [p.id, s.rodadas.flat().filter((c) => vencedor(c) === p.id).length]));
  return { ...s, phase: "end", scores, deadline: null };
}
export const campeaoDe = (s: CopaState): Lado | null => (s.phase === "end" ? vencedor(s.rodadas.at(-1)![0]!) : null);

function agir(s: CopaState, a: CopaAction, env: CopaEnv): CopaState {
  switch (a.type) {
    case "time":
      if (s.times[a.playerId]) return s;
      assertRule(s.phase === "montar", "phase", "O tempo de montar já acabou.");
      assertRule(s.players.some((p) => p.id === a.playerId), "player", "Você entra no próximo mata-mata.");
      return preencher(s, a.playerId, a.jogadas);
    case "vetar":
      return { ...s, baralho: apagar(s.baralho, a) };
    case "seguir":
    case "time-up":
      if (s.phase === "montar") return abrirChave(semTime(s).reduce((x, p) => preencher(x, p.id, []), s), env);
      if (s.phase === "chave") return comecar(s, env);
      return s.phase === "jogo" ? depois(s, env) : s;
    case "auto":
      return s;
  }
}

export function reduceCopa(atual: CopaState, a: CopaAction, env: CopaEnv): CopaState {
  const s = agir({ ...atual, ausentes: atual.players.filter((p) => env.absent.has(p.id)).map((p) => p.id) }, a, env);
  if (s.phase === "montar" && semTime(s).every((p) => env.absent.has(p.id))) return agir(s, { type: "time-up" }, env);
  return s;
}

/* ---------- o que cada um vê ---------- */

export interface LadoVista {
  /** Nulo nos times inventados. */
  dono: string | null;
  adversario: string | null;
  nome: string;
}
export interface ConfrontoVista {
  a: LadoVista;
  b: LadoVista;
  /** Só depois que o jogo acabou na tela. */
  placar: { nos: number; eles: number; penaltis: [number, number] | null; passou: "a" | "b" } | null;
  agora: boolean;
}
export interface CopaView {
  game: "timinho";
  modo: "copa";
  phase: CopaState["phase"];
  players: Player[];
  prontos: string[];
  esperados: string[];
  /** Só para quem ainda está montando: o sorteio é de cada um. */
  sorteio: { semente: number; foto: Foto } | null;
  meuTime: CartaVista[] | null;
  rodadas: ConfrontoVista[][];
  /** Quantas rodadas a chave tem ao todo. */
  total: number;
  atual: { chave: string; fase: Fase; semente: number; jogo: Jogo; casa: { nome: string; time: CartaVista[] }; fora: { nome: string; time: CartaVista[] } | null; veloz: number } | null;
  campeao: { lado: LadoVista; time: CartaVista[] | null } | null;
  scores: Record<string, number> | null;
  baralho: BaralhoVista | null;
}

export function viewCopaFor(s: CopaState, viewer: string): CopaView {
  const lado = (l: Lado): LadoVista => ({ dono: inventado(l) ? null : l, adversario: inventado(l) ? idInventado(l) : null, nome: nomeDe(s, l) });
  const joga = s.players.some((p) => p.id === viewer);
  const naTela = s.phase === "jogo" ? s.rodadas[s.r]![s.vez]! : null;
  const campeao = campeaoDe(s);
  return {
    game: "timinho",
    modo: "copa",
    phase: s.phase,
    players: s.players,
    prontos: Object.keys(s.times),
    esperados: s.phase === "montar" ? s.players.filter((p) => !s.ausentes.includes(p.id)).map((p) => p.id) : [],
    sorteio: s.phase === "montar" && joga && !s.times[viewer] ? { semente: sorteDe(s, viewer), foto: fotoDe(s) } : null,
    meuTime: joga && s.times[viewer] ? verTime(s, viewer) : null,
    rodadas: s.rodadas.map((x) =>
      x.map((c): ConfrontoVista => {
        const agora = c === s.rodadas[s.r]![s.vez] && s.phase !== "end";
        const j = agora ? null : c.jogo;
        return { a: lado(c.a), b: lado(c.b), agora, placar: j && { nos: j.nos, eles: j.eles, penaltis: j.penaltis && [j.penaltis.nos, j.penaltis.eles], passou: passou(j) ? "a" : "b" } };
      }),
    ),
    total: s.rodadas[0] ? Math.log2(s.rodadas[0].length) + 1 : 0,
    atual: naTela && { chave: `${s.r}-${s.vez}`, fase: naTela.jogo!.fase, semente: sementeDoJogo(s, s.r, s.vez), jogo: naTela.jogo!, casa: ladoDe(s, naTela.a), fora: inventado(naTela.b) ? null : ladoDe(s, naTela.b), veloz: velocidade(s) },
    campeao: campeao === null ? null : { lado: lado(campeao), time: inventado(campeao) ? null : verTime(s, campeao) },
    scores: s.phase === "end" ? (s.scores ?? {}) : null,
    baralho: joga ? verBaralho(s.baralho, viewer) : null,
  };
}
