import { ADVERSARIOS, TIMINHO, limpaFrase } from "@/content/timinho";
import { MANCHETES, NARRACAO, NARRACAO_DUELO, type Assunto } from "@/content/timinho-narracao";
import { pick, seeded, shuffle, type Rng } from "./core";
import { semente, type CartaVista } from "./timinho";
import { LADO_B, passou, type Fase, type Jogo, type LanceTipo, type Resultado } from "./timinho-partida";

/**
 * Timinho, o roteiro das partidas: escolhe os lances que aparecem, quanto cada um dura e o que o
 * narrador diz. Não muda placar nenhum. A mesma semente dá sempre o mesmo roteiro, então, se uma
 * figurinha for apagada no meio, é só refazer: os lances ficam, e o texto dela some.
 */
export type CenaTipo = "inicio" | "meio" | "apito" | LanceTipo;
export interface Cena {
  tipo: CenaTipo;
  min: number;
  quem: number | null;
  /** Segundos na velocidade normal. */
  dur: number;
  /** Placar no fim da cena. */
  nos: number;
  eles: number;
  /** Nulo: lance rápido, sem narração. */
  texto: string | null;
}
export interface CobrancaCena {
  nosso: boolean;
  quem: number | null;
  entrou: boolean;
  dur: number;
  nos: number;
  eles: number;
  texto: string | null;
}
export interface Roteiro {
  cenas: Cena[];
  cobrancas: CobrancaCena[];
  /** A última palavra depois dos pênaltis. */
  veredito: string | null;
}

/** Segundos de cada jogo, na velocidade normal, sem contar os pênaltis. */
export const DURACAO = { jogo: { min: 12, max: 18 }, final: { min: 22, max: 28 } } as const;
const RAPIDO = 1.15;
const COBRANCA = 1.7;

export const placarDe = (a: number, b: number) => `${Math.max(a, b)} a ${Math.min(a, b)}`;

interface Contexto {
  carta: CartaVista;
  /** Contra quem joga a pessoa da frase, e quem manda lá. */
  adv: { name: string; cap: string };
  placar: string;
}
function preencher(modelo: string, { carta, adv, placar }: Contexto): string {
  const nome = carta.vetada ? "Reserva" : carta.nome;
  const valores: Record<string, string> = {
    nome,
    quem: carta.vetada ? "Reserva sem crachá" : `${nome} ${carta.apelido}`.trim(),
    frase: carta.vetada ? "a CBF não liberou" : limpaFrase(carta.frase),
    epoca: carta.epoca || "sei lá quando",
    adv: adv.name,
    cap: adv.cap,
    placar,
  };
  // Um passe só: chaves escritas pela turma ("{nome}") saem como texto.
  return modelo.replace(/\{(\w+)\}/g, (tudo, k: string) => valores[k] ?? tudo);
}

/** Cada frase sai uma vez. Acabaram as do assunto, tenta o próximo; acabaram todas, fica sem. */
function narrador(rng: Rng, frases: (a: Assunto) => readonly string[] = (a) => NARRACAO[a]) {
  const pilhas = new Map<Assunto, string[]>();
  return (...assuntos: Assunto[]): string | null => {
    for (const a of assuntos) {
      if (!pilhas.has(a)) pilhas.set(a, shuffle(rng, frases(a)));
      const frase = pilhas.get(a)!.pop();
      if (frase) return frase;
    }
    return null;
  };
}

const EH_GOL = new Set<CenaTipo>(["gol", "gol-sofrido", "penalti-gol"]);
export const ehGol = (t: CenaTipo) => EH_GOL.has(t);
/** Quanto menor, mais merece aparecer. */
const VEZ: Partial<Record<LanceTipo, number>> = { "penalti-perdido": 0, expulso: 0, moral: 1, imprevisto: 1, erro: 1.2, defesa: 1.4, chegou: 1.5, sumiu: 1.5 };

type Rascunho = Omit<Cena, "dur" | "texto"> & { rapido?: boolean; assuntos: Assunto[] };

function escolher(jogo: Jogo, rng: Rng, fixo: number, duelo: boolean): Rascunho[] {
  const { min, max } = DURACAO[jogo.fase === "final" ? "final" : "jogo"];
  let [nos, eles] = [0, 0];
  let [perdeu, ganhou] = [false, false];
  const gols: Rascunho[] = [];
  const todos = jogo.lances.map((l): Rascunho => {
    if (!ehGol(l.tipo)) return { ...l, nos, eles, assuntos: [] };
    const nosso = l.tipo !== "gol-sofrido";
    const empatado = nos === eles;
    if (nosso) nos++;
    else eles++;
    const assuntos: Assunto[] = nosso ? (l.tipo === "penalti-gol" ? ["penaltiGol"] : []) : [];
    if (nosso) {
      if (nos === eles) assuntos.push("empate");
      else if (empatado && perdeu) assuntos.push("virada");
      else if (nos - eles >= 3) assuntos.push("goleada");
      assuntos.push("gol");
    } else if (duelo) {
      // Entre dois times da turma, o narrador vibra com os dois.
      if (l.penalti) assuntos.push("penaltiGol");
      if (nos === eles) assuntos.push("empate");
      else if (empatado && ganhou) assuntos.push("virada");
      else if (eles - nos >= 3) assuntos.push("goleada");
      assuntos.push("gol");
    } else {
      if (empatado && ganhou) assuntos.push("viradaDeles");
      else if (eles - nos >= 3) assuntos.push("goleadaDeles");
      assuntos.push("sofrido");
    }
    perdeu ||= nos < eles;
    ganhou ||= nos > eles;
    const cena = { ...l, nos, eles, assuntos };
    gols.push(cena);
    return cena;
  });

  // Todo gol aparece. Com gol demais, alguns viram lance rápido: primeiro os deles.
  const tempo = () => fixo + gols.reduce((t, g) => t + (g.rapido ? RAPIDO : 3.2), 0);
  const fila = [...gols].sort((a, b) => a.assuntos.length - b.assuntos.length || (duelo ? 0 : Number(a.tipo !== "gol-sofrido") - Number(b.tipo !== "gol-sofrido")) || b.min - a.min);
  for (const g of fila) if (tempo() > max) g.rapido = true;

  const usados = new Set<Rascunho>(gols);
  let total = tempo();
  const resto = todos
    .filter((c) => VEZ[c.tipo as LanceTipo] !== undefined)
    .map((c) => ({ c, peso: VEZ[c.tipo as LanceTipo]! + rng() }))
    .sort((a, b) => a.peso - b.peso);
  for (const { c } of resto) {
    if (total + 2.8 > max || usados.size - gols.length >= (jogo.fase === "final" ? 5 : 3)) break;
    c.assuntos = [({ "penalti-perdido": "penaltiPerdido" } as Partial<Record<CenaTipo, Assunto>>)[c.tipo] ?? (c.tipo as Assunto)];
    usados.add(c);
    total += 2.8;
  }
  const cenas = todos.filter((c) => usados.has(c));
  // Jogo sem lances: o narrador enche linguiça.
  while (total < min) {
    const m = 5 + Math.floor(rng() * 82);
    const i = cenas.findIndex((c) => c.min > m);
    const antes = i === 0 ? null : cenas[(i < 0 ? cenas.length : i) - 1];
    cenas.splice(i < 0 ? cenas.length : i, 0, { tipo: "meio", min: m, quem: 1 + Math.floor(rng() * 4) + (duelo && rng() < 0.5 ? LADO_B : 0), nos: antes?.nos ?? 0, eles: antes?.eles ?? 0, assuntos: ["meio"] });
    total += 2.8;
  }
  return cenas;
}

const arredonda = (v: number) => Math.round(v * 100) / 100;

/** `rivais`: contra quem joga cada lado. O segundo só existe entre dois times da turma. */
function roteiroDe(jogo: Jogo, final: boolean, time: readonly CartaVista[], rivais: readonly Contexto["adv"][], rng: Rng, frase: ReturnType<typeof narrador>): Roteiro {
  const duelo = rivais.length > 1;
  const { min, max } = DURACAO[jogo.fase === "final" ? "final" : "jogo"];
  const alguem = () => Math.floor(rng() * time.length);
  const fala = (modelo: string | null, quem: number, placar: string) => modelo && preencher(modelo, { carta: time[quem]!, adv: rivais[quem < LADO_B ? 0 : 1]!, placar });
  const dura = (t: string | null) => (t === null ? RAPIDO : Math.min(3.9, Math.max(2.3, 1.2 + t.length / 38)));

  /** Alguém de quem ganhou o jogo: o fim de um duelo é contado por esse lado. */
  const doVencedor = () => (passou(jogo) ? 0 : LADO_B) + Math.floor(rng() * LADO_B);

  const cenas: Cena[] = [];
  const poe = (c: Omit<Cena, "dur" | "texto">, assuntos: Assunto[]) => {
    // Gol sofrido não tem autor: a conta vai para o goleiro ou para a zaga.
    const citado = c.quem ?? (c.tipo === "gol-sofrido" ? (duelo ? LADO_B : 0) + Math.floor(rng() * 2) : c.tipo === "apito" && duelo ? doVencedor() : alguem());
    const texto = assuntos.length === 0 ? null : fala(frase(...assuntos), citado, placarDe(c.nos, c.eles));
    cenas.push({ ...c, texto, dur: dura(texto) + (ehGol(c.tipo) && texto ? 0.5 : 0) });
  };

  poe({ tipo: "inicio", min: 0, quem: null, nos: 0, eles: 0 }, ["abertura"]);
  for (const c of escolher(jogo, rng, 5.8, duelo)) {
    let { quem } = c;
    let assuntos = c.rapido ? [] : c.assuntos;
    if (c.tipo === "meio" && rng() < 0.45) {
      // O poder de alguém também rende assunto.
      const com = (p: CartaVista["poder"]) => time.findIndex((x) => x.poder === p);
      const [dono, a] = final && com("final") >= 0 ? [com("final"), "aparece" as const] : com("caixa") >= 0 ? [com("caixa"), "caixa" as const] : [com("fominha"), "fominha" as const];
      if (dono >= 0) [quem, assuntos] = [dono, [a, "meio"]];
    }
    const { rapido: _r, assuntos: _a, ...cena } = c;
    poe({ ...cena, quem }, assuntos);
  }
  const dif = jogo.nos - jogo.eles;
  const fim: Assunto[] = jogo.penaltis ? ["paraPenaltis", "empateFinal"] : dif === 0 ? ["empateFinal"] : dif >= 3 || (duelo && dif <= -3) ? ["vitoriaGorda", "vitoria"] : dif > 0 || duelo ? ["vitoria"] : dif <= -3 ? ["derrotaFeia", "derrota"] : ["derrota", "derrotaFeia"];
  poe({ tipo: "apito", min: 90, quem: null, nos: jogo.nos, eles: jogo.eles }, fim);

  // Acerta a soma: dentro do tempo do jogo, sem mexer na ordem.
  const soma = cenas.reduce((t, c) => t + c.dur, 0);
  const k = Math.min(max, Math.max(min, soma)) / soma;
  for (const c of cenas) c.dur = arredonda(c.dur * k);

  const cobrancas: CobrancaCena[] = [];
  let [nos, eles] = [0, 0];
  for (const c of jogo.penaltis?.cobrancas ?? []) {
    if (c.entrou) c.nosso ? nos++ : eles++;
    const assunto: Assunto = c.nosso || duelo ? (c.entrou ? "cobrou" : "perdeu") : c.entrou ? "cobrouDeles" : "perdeuDeles";
    cobrancas.push({ ...c, nos, eles, dur: COBRANCA, texto: fala(frase(assunto), c.quem ?? 0, "") });
  }
  const p = jogo.penaltis;
  return { cenas, cobrancas, veredito: p ? fala(frase(p.nos > p.eles || duelo ? "passou" : "caiuPenaltis"), duelo ? doVencedor() : alguem(), placarDe(p.nos, p.eles)) : null };
}

/** O roteiro dos jogos da campanha. `time` na ordem das vagas, com tudo aberto. */
export function narrar(seed: number, time: readonly CartaVista[], r: Resultado): Roteiro[] {
  const frase = narrador(seeded(semente(seed, "frases")));
  return r.jogos.map((j, g) => roteiroDe(j, g === 6, time, [rivalDe(j)], seeded(semente(seed, "roteiro", g)), frase));
}
const rivalDe = (j: Jogo) => {
  const adv = ADVERSARIOS.find((a) => a.id === j.adversario)!;
  return { name: adv.name, cap: adv.capitao.name };
};

/** Uma partida do mata-mata. Sem `rival`, o adversário é um time inventado. */
export function narrarConfronto(seed: number, jogo: Jogo, casa: { nome: string; time: readonly CartaVista[] }, rival: { nome: string; time: readonly CartaVista[] } | null): Roteiro {
  const rng = seeded(semente(seed, "roteiro", 0));
  const final = jogo.fase === "final";
  if (!rival) return roteiroDe(jogo, final, casa.time, [rivalDe(jogo)], rng, narrador(seeded(semente(seed, "frases"))));
  const chefe = (t: readonly CartaVista[]) => (t[4]!.vetada ? "o atacante" : t[4]!.nome);
  const rivais = [{ name: rival.nome, cap: chefe(rival.time) }, { name: casa.nome, cap: chefe(casa.time) }];
  return roteiroDe(jogo, final, [...casa.time, ...rival.time], rivais, rng, narrador(seeded(semente(seed, "frases")), frasesDuelo));
}
/** Entre dois times da turma não existe "o nosso": saem as frases que torcem só para um lado. */
const TORCE = /\bnoss[oa]s?\b|\ba gente\b|\bganhamos\b|\beles\b/i;
const frasesDuelo = (a: Assunto): readonly string[] => NARRACAO_DUELO[a] ?? NARRACAO[a].filter((f) => !TORCE.test(f));

/* ---------- jornal ---------- */

const PESO: Partial<Record<CenaTipo, number>> = { "penalti-perdido": 6, expulso: 5, erro: 4, imprevisto: 3, sumiu: 2, chegou: 1 };
const total = (c: CartaVista) => (c.atributos ? c.atributos.chute + c.atributos.marcacao + c.atributos.folego : 0);

export interface Jornal {
  manchete: string;
  /** Posição de quem fez a pior jogada; o narrador conta em `pior`. */
  culpado: number;
  pior: string;
  craque: number;
}

const ONDE: Record<Fase, string> = { grupo: "no grupo", oitavas: "nas oitavas", quartas: "nas quartas", semifinal: "na semifinal", final: "na final" };

export function jornalDe(seed: number, time: readonly CartaVista[], r: Resultado, roteiros: readonly Roteiro[]): Jornal {
  const rng = seeded(semente(seed, "jornal"));
  const pisadas = roteiros
    .flatMap((x) => [...x.cenas, ...x.cobrancas.filter((c) => c.nosso && !c.entrou).map((c) => ({ tipo: "penalti-perdido" as const, quem: c.quem, texto: c.texto }))])
    .filter((c) => c.texto && c.quem !== null && PESO[c.tipo])
    .sort((a, b) => PESO[b.tipo]! - PESO[a.tipo]! || total(time[a.quem!]!) - total(time[b.quem!]!));
  const maisFraco = time.map((c, i) => ({ i, t: total(c) })).sort((a, b) => a.t - b.t)[0]!.i;
  const culpado = pisadas[0]?.quem ?? maisFraco;

  const gols = time.map(() => 0);
  for (const j of r.jogos) for (const l of j.lances) if (l.quem !== null && (l.tipo === "gol" || l.tipo === "penalti-gol")) gols[l.quem]!++;
  const craque = gols.indexOf(Math.max(...gols));

  const ultimo = r.jogos.at(-1)!;
  const grupo = r.perfeita ? "perfeita" : r.campeao ? "campeao" : r.caiu === "grupo" ? "grupo" : ultimo.penaltis ? "penaltis" : r.caiu === "final" ? "final" : "mata";
  const nome = (i: number) => (time[i]!.vetada ? "Reserva" : time[i]!.nome);
  const valores: Record<string, string> = { timinho: TIMINHO.name, culpado: nome(culpado), craque: nome(craque), adv: ADVERSARIOS.find((a) => a.id === ultimo.adversario)!.name, fase: r.caiu ? ONDE[r.caiu] : "" };
  return {
    manchete: pick(rng, MANCHETES[grupo]).replace(/\{(\w+)\}/g, (tudo, k: string) => valores[k] ?? tudo),
    culpado,
    pior: pisadas[0]?.texto ?? "Nenhuma. A redação conferiu duas vezes e não acreditou.",
    craque,
  };
}
