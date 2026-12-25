import { APELIDO_MAX, FRASE_MAX, MAX_ACESSORIOS, PODER_IDS, type AcessorioId, type PoderId } from "@/content/timinho";
import { APELIDOS_SUGERIDOS, EPOCAS_PADRAO, FRASES_SUGERIDAS } from "@/content/timinho-convocacao";
import { assertRule, mean, pick, PIECE_KINDS, randInt, shuffle, type Player, type Rng } from "./core";
import { cartasDe, falta, vetar, type Amigo, type Atributos, type Baralho, type Figurinha } from "./timinho-baralho";
import { verCarta, type CartaVista } from "./timinho";

/**
 * Hora da Convocação: a turma cria o baralho do Timinho.
 *
 *   aviso → criar (60 s) → [mostrar (nota) → nota (resultado)] × figurinhas → aviso → … → end
 *
 * Quem criou cada figurinha não fica guardado em lugar nenhum: assim não tem como vazar.
 * A pessoa retratada não dá nota, mas pode apagar a figurinha a qualquer momento.
 */
export const CONV_MIN = 3;
export const RODADAS_MAX = 6;
export const EPOCAS_MIN = 3;
export const EPOCAS_MAX = 5;
export const EPOCA_MAX = 28;
/** Limite do baralho, para a sala não ficar pesada. */
export const BARALHO_MAX = 120;
export const CRIAR_MS = 60_000;
export const AVALIAR_MS = 40_000;
/** O relógio da tela zera antes do servidor: dá tempo de o celular mandar o que já foi escrito. */
export const FOLGA_MS = 3_000;
const RESULTADO_MS = 5_500;
const VETO_MS = 3_500;
/** Com poucas figurinhas a raridade não diz nada (a primeira seria sempre Lenda). */
const RARIDADE_A_PARTIR = 5;

export interface ConvConfig {
  rounds: number;
  epocas: string[];
}
export const DEFAULT_CONV_CONFIG = { rounds: 3, epocas: EPOCAS_PADRAO.join("|") };

type Rascunho = Omit<Figurinha, "nota" | "controles">;
export interface Voto extends Atributos {
  nota: number;
}
export interface ConvState {
  game: "timinho";
  config: ConvConfig;
  players: Player[];
  phase: "aviso" | "criar" | "mostrar" | "nota" | "end";
  round: number;
  baralho: Baralho;
  /** Ordem da roda e o pulo da primeira rodada, sorteados no começo. */
  roda: string[];
  pulo: number;
  /** De quem cada pessoa escreve nesta rodada. */
  tarefas: Record<string, { amigo: string; epoca: string }>;
  prontos: string[];
  /** Figurinhas desta rodada, sem o nome de quem criou. */
  fila: Rascunho[];
  vez: number;
  votos: Record<string, Voto>;
  /** A figurinha da vez foi apagada pela pessoa retratada. */
  vetada: boolean;
  /** Quem saiu da sala, na última vez que a partida andou. */
  ausentes: string[];
  deadline: number | null;
}

export type ConvAction =
  | { type: "criar"; playerId: string; apelido: string; frase: string; poder: PoderId | null; acessorios: AcessorioId[]; parcial?: boolean }
  | { type: "avaliar"; playerId: string; voto: Voto }
  | { type: "vetar"; playerId: string; id: string; porAusente?: boolean }
  | { type: "seguir" }
  | { type: "time-up" }
  | { type: "auto" };

export interface ConvEnv {
  now: number;
  absent: ReadonlySet<string>;
}

/* ---------- texto da turma ---------- */

/** Uma linha só, sem caracteres invisíveis que bagunçam a tela, e no tamanho certo. */
export const limparTexto = (raw: string, max: number) => [...raw.normalize("NFC").replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, (c) => (c === "\u200d" ? c : " ")).replace(/\s+/g, " ").trim()].slice(0, max).join("").trim();
const chave = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/** "Escola|Hoje|..." para a lista de épocas, sem repetidas nem vazias. */
export function lerEpocas(raw: string): string[] {
  const vistas = new Set<string>();
  return raw
    .split("|")
    .map((e) => limparTexto(e, EPOCA_MAX))
    .filter((e) => e && !vistas.has(chave(e)) && !!vistas.add(chave(e)));
}

/* ---------- a turma no baralho ---------- */

/** Forma da pessoa e, se outra já usa a mesma forma e cor, uma cor emprestada. */
export function vestir(amigos: Amigo[]): Amigo[] {
  const usados = new Set<string>();
  return amigos.map(({ cor, ...a }) => {
    const quer = cor ?? a.piece;
    const livre = [quer, a.piece, ...PIECE_KINDS].find((c) => !usados.has(`${a.piece}-${c}`)) ?? a.piece;
    usados.add(`${a.piece}-${livre}`);
    return livre === a.piece ? a : { ...a, cor: livre };
  });
}

function juntar(antes: Baralho | null, players: Player[], labels: string[]): Baralho {
  const usadas = antes?.figurinhas ?? [];
  const velhos = (antes?.amigos ?? []).filter((a) => players.some((p) => p.id === a.id) || usadas.some((f) => f.amigo === a.id));
  const amigos = [
    ...velhos.map((a) => {
      const p = players.find((x) => x.id === a.id);
      return p ? { ...a, name: p.name, piece: p.piece } : a;
    }),
    ...players.filter((p) => !velhos.some((a) => a.id === p.id)).map((p): Amigo => ({ id: p.id, name: p.name, piece: p.piece })),
  ];
  const epocas = (antes?.epocas ?? []).filter((e) => usadas.some((f) => f.epoca === e.id));
  for (const label of labels) if (!epocas.some((e) => e.id === chave(label))) epocas.push({ id: chave(label), label });
  return { amigos: vestir(amigos), epocas, figurinhas: usadas };
}

export function createConvocacao(config: ConvConfig, players: Player[], antes: Baralho | null, rng: Rng): ConvState {
  assertRule(players.length >= CONV_MIN, "players", `A convocação precisa de pelo menos ${CONV_MIN} pessoas.`);
  assertRule((antes?.figurinhas.length ?? 0) < BARALHO_MAX, "full", "O baralho da turma está cheio. Comece um novo ou apague algumas figurinhas.");
  return {
    game: "timinho",
    config,
    players,
    phase: "aviso",
    round: 1,
    baralho: juntar(antes, players, config.epocas),
    roda: shuffle(rng, players.map((p) => p.id)),
    pulo: randInt(rng, 0, players.length - 2),
    tarefas: {},
    prontos: [],
    fila: [],
    vez: 0,
    votos: {},
    vetada: false,
    ausentes: [],
    deadline: null,
  };
}

/* ---------- fases ---------- */

/** Numa roda, cada um escreve de quem está `pulo` lugares à frente: ninguém pega a si mesmo e todos saem uma vez. */
function abrirCriar(s: ConvState, env: ConvEnv): ConvState {
  const roda = s.roda.filter((id) => !env.absent.has(id));
  if (roda.length < 2) return { ...s, phase: "end", deadline: null };
  const pulo = 1 + ((s.pulo + s.round - 1) % (roda.length - 1));
  const epocas = s.config.epocas.map(chave);
  const tarefas: ConvState["tarefas"] = {};
  roda.forEach((quem, i) => {
    const amigo = roda[(i + pulo) % roda.length]!;
    // A época em que essa pessoa tem menos figurinhas; no empate, as vizinhas da roda pegam épocas diferentes.
    const quantas = (e: string) => s.baralho.figurinhas.filter((f) => f.amigo === amigo && f.epoca === e).length;
    const giradas = epocas.map((_, k) => epocas[(k + i + s.round) % epocas.length]!);
    const menos = Math.min(...giradas.map(quantas));
    tarefas[quem] = { amigo, epoca: giradas.find((e) => quantas(e) === menos)! };
  });
  return { ...s, phase: "criar", tarefas, prontos: [], fila: [], vez: 0, votos: {}, vetada: false, deadline: env.now + CRIAR_MS + FOLGA_MS };
}

const novoId = (rng: Rng) => Math.floor(rng() * 36 ** 8).toString(36);

function guardarCriada(s: ConvState, a: Omit<Extract<ConvAction, { type: "criar" }>, "type">, rng: Rng): ConvState {
  const t = s.tarefas[a.playerId]!;
  const jaUsado = (k: "apelido" | "frase", v: string) => [...s.fila, ...s.baralho.figurinhas].some((f) => f[k] === v);
  const sugestao = (k: "apelido" | "frase", lista: readonly string[]) => {
    const novas = lista.filter((v) => !jaUsado(k, v));
    return pick(rng, novas.length > 0 ? novas : lista);
  };
  const nova: Rascunho = {
    id: novoId(rng),
    ...t,
    apelido: limparTexto(a.apelido, APELIDO_MAX) || sugestao("apelido", APELIDOS_SUGERIDOS),
    frase: limparTexto(a.frase, FRASE_MAX) || sugestao("frase", FRASES_SUGERIDAS),
    poder: a.poder ?? pick(rng, PODER_IDS),
    acessorios: [...new Set(a.acessorios)].slice(0, MAX_ACESSORIOS),
  };
  return { ...s, prontos: [...s.prontos, a.playerId], fila: [...s.fila, nova] };
}

/** Quem não mandou nada ganha uma figurinha sugerida pelo jogo: a retratada não fica para trás. */
function fecharCriar(s: ConvState, env: ConvEnv, rng: Rng): ConvState {
  let next = s;
  for (const quem of Object.keys(s.tarefas)) if (!next.prontos.includes(quem)) next = guardarCriada(next, { playerId: quem, apelido: "", frase: "", poder: null, acessorios: [] }, rng);
  // Embaralha: a ordem de chegada entregaria quem escreveu.
  return mostrar({ ...next, fila: shuffle(rng, next.fila) }, 0, env);
}

const mostrar = (s: ConvState, vez: number, env: ConvEnv): ConvState => ({ ...s, phase: "mostrar", vez, votos: {}, vetada: false, deadline: env.now + AVALIAR_MS + FOLGA_MS });

/** Todo mundo dá nota, menos quem está na figurinha. Quem criou vota também: ficar de fora entregaria. */
export const votantes = (s: ConvState) => s.players.filter((p) => p.id !== s.fila[s.vez]?.amigo && !s.ausentes.includes(p.id)).map((p) => p.id);

function fecharNota(s: ConvState, env: ConvEnv): ConvState {
  const votos = Object.values(s.votos);
  const media = (k: keyof Voto) => (votos.length === 0 ? 5 : Math.round(mean(votos.map((v) => v[k])) * 10) / 10);
  const pronta: Figurinha = { ...s.fila[s.vez]!, nota: media("nota"), controles: { chute: media("chute"), marcacao: media("marcacao"), folego: media("folego") } };
  return { ...s, phase: "nota", baralho: { ...s.baralho, figurinhas: [...s.baralho.figurinhas, pronta] }, deadline: env.now + RESULTADO_MS };
}

function depoisDaNota(s: ConvState, env: ConvEnv): ConvState {
  if (s.vez + 1 < s.fila.length) return mostrar(s, s.vez + 1, env);
  const limpa = { ...s, tarefas: {}, prontos: [], fila: [], vez: 0, votos: {}, vetada: false, deadline: null };
  const cheio = s.baralho.figurinhas.length >= BARALHO_MAX;
  return s.round >= s.config.rounds || cheio ? { ...limpa, phase: "end" } : { ...limpa, phase: "aviso", round: s.round + 1 };
}

const voto = (v: number) => {
  assertRule(Number.isInteger(v) && v >= 0 && v <= 10, "voto", "As notas vão de 0 a 10.");
  return v;
};

function agir(s: ConvState, a: ConvAction, env: ConvEnv, rng: Rng): ConvState {
  switch (a.type) {
    case "criar": {
      assertRule(s.phase === "criar", "phase", "O tempo de criar já acabou.");
      assertRule(s.tarefas[a.playerId], "player", "Você entra na próxima rodada.");
      if (s.prontos.includes(a.playerId)) return s;
      assertRule(a.parcial || (limparTexto(a.apelido, APELIDO_MAX) && limparTexto(a.frase, FRASE_MAX)), "vazio", "Faltou o apelido ou a frase. Travou? Toque em Sugestão.");
      return guardarCriada(s, a, rng);
    }
    case "avaliar": {
      assertRule(s.phase === "mostrar", "phase", "Essa figurinha já foi avaliada.");
      assertRule(s.fila[s.vez]!.amigo !== a.playerId, "self", "Na sua figurinha, quem dá nota é a turma.");
      assertRule(s.players.some((p) => p.id === a.playerId), "player", "Só quem está na partida dá nota.");
      const { nota, chute, marcacao, folego } = a.voto;
      return { ...s, votos: { ...s.votos, [a.playerId]: { nota: voto(nota), chute: voto(chute), marcacao: voto(marcacao), folego: voto(folego) } } };
    }
    case "vetar": {
      const atual = s.phase === "mostrar" || s.phase === "nota" ? s.fila[s.vez] : undefined;
      if (atual?.id === a.id && !s.vetada) {
        assertRule(atual.amigo === a.playerId || a.porAusente, "veto", "Só quem aparece na figurinha pode apagar.");
        // Some de verdade: nem a fila guarda o texto.
        const fila = s.fila.map((f) => (f.id === a.id ? { ...f, apelido: "", frase: "", acessorios: [], poder: null } : f));
        return { ...s, phase: "nota", fila, votos: {}, vetada: true, baralho: { ...s.baralho, figurinhas: s.baralho.figurinhas.filter((f) => f.id !== a.id) }, deadline: env.now + VETO_MS };
      }
      return { ...s, baralho: apagar(s.baralho, a) };
    }
    case "seguir":
    case "time-up":
      if (s.phase === "aviso") return a.type === "seguir" ? abrirCriar(s, env) : s;
      if (s.phase === "criar") return fecharCriar(s, env, rng);
      if (s.phase === "mostrar") return fecharNota(s, env);
      return s.phase === "nota" ? depoisDaNota(s, env) : s;
    case "auto":
      return s;
  }
}

/** Apaga do baralho guardado. `porAusente`: a pessoa retratada saiu da sala e pediu a quem comanda. */
export function apagar(b: Baralho, a: { id: string; playerId: string; porAusente?: boolean }): Baralho {
  const dono = b.figurinhas.find((f) => f.id === a.id)?.amigo ?? a.playerId;
  return vetar(b, a.id, a.porAusente ? dono : a.playerId);
}

export function reduceConvocacao(atual: ConvState, a: ConvAction, env: ConvEnv, rng: Rng): ConvState {
  const s = agir({ ...atual, ausentes: atual.players.filter((p) => env.absent.has(p.id)).map((p) => p.id) }, a, env, rng);
  // Ninguém trava a rodada: assim que todos os presentes terminaram, segue.
  if (s.phase === "criar" && Object.keys(s.tarefas).every((id) => s.prontos.includes(id) || env.absent.has(id))) return fecharCriar(s, env, rng);
  if (s.phase === "mostrar" && votantes(s).every((id) => s.votos[id])) return fecharNota(s, env);
  return s;
}

/* ---------- o que cada um vê ---------- */

export interface BaralhoVista {
  cartas: CartaVista[];
  /** Figurinhas de quem está olhando: são as que ela pode apagar. */
  minhas: string[];
  /** De quem é cada figurinha, para quem comanda apagar a de quem já saiu. */
  donos: Record<string, string>;
  falta: ReturnType<typeof falta>;
}

export function verBaralho(b: Baralho, viewer: string): BaralhoVista {
  return {
    cartas: cartasDe(b.figurinhas).map((c) => verCarta(b, c, true)),
    minhas: b.figurinhas.filter((f) => f.amigo === viewer).map((f) => f.id),
    donos: Object.fromEntries(b.figurinhas.map((f) => [f.id, f.amigo])),
    falta: falta(b.figurinhas),
  };
}

export interface ConvView {
  game: "timinho";
  phase: ConvState["phase"];
  config: ConvConfig;
  players: Player[];
  round: number;
  /** Só a própria: de quem eu escrevo. */
  tarefa: Pick<CartaVista, "nome" | "piece" | "cor" | "epoca"> | null;
  prontos: string[];
  /** Quem precisa agir nesta fase. */
  esperados: string[];
  /** Figurinha na mesa. Ganha raridade depois da nota, quando já há baralho para comparar. */
  carta: CartaVista | null;
  souEu: boolean;
  vetada: boolean;
  vez: number;
  de: number;
  meuVoto: Voto | null;
  nota: number | null;
  quantas: number;
  falta: ReturnType<typeof falta>;
  /** O baralho inteiro, só no fim. */
  baralho: BaralhoVista | null;
}

export function viewConvocacaoFor(s: ConvState, viewer: string): ConvView {
  const naMesa = s.phase === "mostrar" || s.phase === "nota";
  const f = naMesa ? s.fila[s.vez] : undefined;
  const pronta = f && !s.vetada ? s.baralho.figurinhas.find((x) => x.id === f.id) : undefined;
  let carta: CartaVista | null = null;
  if (f && !s.vetada) {
    const comRaridade = pronta && s.baralho.figurinhas.length >= RARIDADE_A_PARTIR ? cartasDe(s.baralho.figurinhas).find((c) => c.id === f.id) : undefined;
    const zero = { chute: 0, marcacao: 0, folego: 0 };
    carta = verCarta(s.baralho, comRaridade ?? { ...f, nota: 0, controles: zero, atributos: zero, raridade: "bagre" }, !!comRaridade);
    // O poder não depende da nota: todo mundo pode ver já.
    carta = { ...carta, poder: f.poder };
  }
  const t = s.phase === "criar" ? s.tarefas[viewer] : undefined;
  const amigo = t && s.baralho.amigos.find((a) => a.id === t.amigo);
  return {
    game: "timinho",
    phase: s.phase,
    config: s.config,
    players: s.players,
    round: s.round,
    tarefa: t && amigo ? { nome: amigo.name, piece: amigo.piece, cor: amigo.cor ?? amigo.piece, epoca: s.baralho.epocas.find((e) => e.id === t.epoca)?.label ?? "" } : null,
    prontos: s.phase === "criar" ? s.prontos : s.phase === "mostrar" ? Object.keys(s.votos) : [],
    esperados: s.phase === "criar" ? Object.keys(s.tarefas) : s.phase === "mostrar" ? votantes(s) : [],
    carta,
    souEu: !!f && !s.vetada && f.amigo === viewer,
    vetada: s.vetada,
    vez: s.vez + 1,
    de: s.fila.length,
    meuVoto: s.phase === "mostrar" ? (s.votos[viewer] ?? null) : null,
    nota: pronta?.nota ?? null,
    quantas: s.baralho.figurinhas.length,
    falta: falta(s.baralho.figurinhas),
    baralho: s.phase === "end" ? verBaralho(s.baralho, viewer) : null,
  };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
/** "Faltam 6 figurinhas e 1 amigo", ou que já dá para jogar. */
export function textoFalta(f: BaralhoVista["falta"]) {
  if (f.pronto) return f.paraIdeal > 0 ? `Já dá time. Com mais ${f.paraIdeal}, fica no ponto.` : "Baralho completo.";
  const partes = [f.figurinhas > 0 && plural(f.figurinhas, "figurinha", "figurinhas"), f.amigos > 0 && `${plural(f.amigos, "amigo diferente", "amigos diferentes")}`].filter(Boolean);
  const um = f.figurinhas + f.amigos === 1 || (f.figurinhas === 1 && f.amigos > 0) || (f.figurinhas === 0 && f.amigos === 1);
  return `${um ? "Falta" : "Faltam"} ${partes.join(" e ")}.`;
}
