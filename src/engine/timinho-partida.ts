import { ADVERSARIOS } from "@/content/timinho";
import { assertRule, seeded, type Rng } from "./core";
import type { Atributos, Carta } from "./timinho-baralho";
import { semente } from "./timinho";

/**
 * Timinho, os sete jogos. Módulo puro: mesma semente e mesmo time dão sempre o mesmo resultado.
 * Roda no servidor.
 *
 * Cada jogo tem 6 pedaços de 15 minutos. A média de gols de cada pedaço é um sexto da média do
 * jogo, então a conta é a mesma, e o que depende do relógio (chegar atrasado, sumir no segundo
 * tempo) acontece de verdade.
 *
 * A sorte é sorteada em quantidade fixa, antes de olhar o time. Na Rodada do Dia, todos pegam a
 * mesma sorte, e a diferença vem das escolhas. O enfeite (minuto, autor do gol) tem um sorteio à
 * parte, que nunca muda placar.
 */

/** Tudo que se mexe para equilibrar. Depois de mudar, rode `npm run simular-timinho`. */
export const AJUSTE = {
  gols: 1.8,
  escala: 28,
  /** Quanto rende quem some no segundo tempo. */
  someFator: 0.6,
  finalBonus: 15,
  caixaBonus: 4,
  fominhaChute: 15,
  fominhaColegas: 5,
  areaPenalti: 0.3,
  areaExpulso: 0.12,
  juizMoral: 0.4,
  juizMoralBonus: 8,
  juizExpulso: 0.12,
  /** Eventos ruins, que podem acontecer com qualquer um (menos com quem nunca faltou). */
  imprevisto: 0.1,
  /** Quantos pedaços de 15 minutos a pessoa fica fora. */
  imprevistoPedacos: 2,
  penalti: 0.75,
};

const PEDACOS = 6;
const [GOL, ZAGA, MEIO1, MEIO2, ATAQUE] = [0, 1, 2, 3, 4] as const;

export type Fase = "grupo" | "oitavas" | "quartas" | "semifinal" | "final";
export const FASES: readonly Fase[] = ["grupo", "grupo", "grupo", "oitavas", "quartas", "semifinal", "final"];
export const PONTOS_PARA_PASSAR = 4;

export type LanceTipo = "gol" | "gol-sofrido" | "penalti-gol" | "penalti-perdido" | "expulso" | "moral" | "imprevisto" | "volta" | "chegou" | "sumiu" | "defesa" | "erro";
/** Um lance importante. `quem` é a posição no time (0 é o gol); nulo quando é do adversário. */
export interface Lance {
  min: number;
  tipo: LanceTipo;
  quem: number | null;
  /** Gol sofrido de pênalti: só muda o que o narrador diz. */
  penalti?: boolean;
}

export interface Penaltis {
  nos: number;
  eles: number;
  cobrancas: { nosso: boolean; quem: number | null; entrou: boolean }[];
}
export interface Jogo {
  adversario: string;
  fase: Fase;
  nos: number;
  eles: number;
  lances: Lance[];
  penaltis: Penaltis | null;
  /** Vitória nos pênaltis classifica, mas no placar foi empate. */
  resultado: "vitoria" | "empate" | "derrota";
}
export interface Resultado {
  jogos: Jogo[];
  vitorias: number;
  saldo: number;
  campeao: boolean;
  /** Sete vitórias, sem precisar de pênaltis. */
  perfeita: boolean;
  /** Onde a campanha acabou; nulo para quem foi campeão. */
  caiu: Fase | null;
}

/* ---------- força ---------- */

const mais = (a: Atributos, v: number): Atributos => ({ chute: a.chute + v, marcacao: a.marcacao + v, folego: a.folego + v });
const vezes = (a: Atributos, v: number): Atributos => ({ chute: a.chute * v, marcacao: a.marcacao * v, folego: a.folego * v });

export function forcas(t: readonly Atributos[]) {
  const atras = (a: Atributos) => 0.8 * a.marcacao + 0.2 * a.folego;
  const frente = 0.8 * t[ATAQUE]!.chute + 0.2 * t[ATAQUE]!.folego;
  const criar = (a: Atributos) => 0.6 * a.chute + 0.4 * a.folego;
  const fechar = (a: Atributos) => 0.6 * a.marcacao + 0.4 * a.folego;
  return {
    ataque: 0.5 * frente + 0.25 * (criar(t[MEIO1]!) + criar(t[MEIO2]!)),
    defesa: 0.35 * (atras(t[GOL]!) + atras(t[ZAGA]!)) + 0.15 * (fechar(t[MEIO1]!) + fechar(t[MEIO2]!)),
  };
}

/** Gols a partir de UM número sorteado: com a mesma sorte, time mais forte nunca faz menos gols. */
export function golsPor(u: number, media: number): number {
  let k = 0;
  let p = Math.exp(-media);
  let soma = p;
  while (u >= soma && k < 30) {
    k++;
    p *= media / k;
    soma += p;
  }
  return k;
}

/* ---------- pênaltis ---------- */

/** Cinco para cada lado, alternadas; acaba quando não dá mais para alcançar. Depois, uma a uma. */
export function baterPenaltis(rng: Rng, batedores: readonly number[], deles: readonly number[] = []): Penaltis {
  const placar = [0, 0];
  const cobrancas: Penaltis["cobrancas"] = [];
  for (let rodada = 0; ; rodada++) {
    for (const lado of [0, 1] as const) {
      const entrou = rng() < AJUSTE.penalti;
      if (entrou) placar[lado]!++;
      cobrancas.push({ nosso: lado === 0, quem: (lado === 0 ? batedores[rodada % batedores.length] : deles[rodada % Math.max(1, deles.length)]) ?? null, entrou });
      const restam = [Math.max(0, 4 - rodada), Math.max(0, 5 - rodada - lado)];
      const decidido = placar[0]! > placar[1]! + restam[1]! || placar[1]! > placar[0]! + restam[0]!;
      // Na morte súbita, os dois batem antes de decidir.
      if (decidido && (rodada < 5 || lado === 1)) return { nos: placar[0]!, eles: placar[1]!, cobrancas };
    }
  }
}

/* ---------- um jogo ---------- */

export interface Opcoes {
  /** Falso: só a conta, sem poderes nem imprevistos (para conferir o equilíbrio). */
  poderes?: boolean;
}

/** A sorte de uma pessoa num jogo, sorteada antes de olhar quem ela é. */
const sorteDe = (sorte: Rng) => ({ poder: sorte(), quando: Math.floor(sorte() * PEDACOS), cobra: sorte(), imprevisto: sorte(), hora: Math.floor(sorte() * PEDACOS) });

/** Um time em campo: os lances dos poderes e a força em cada pedaço do jogo. */
function emCampo(time: readonly Carta[], u: readonly ReturnType<typeof sorteDe>[], { poderes, final, minuto }: { poderes: boolean; final: boolean; minuto: (pedaco: number) => number }) {
  const lances: Lance[] = [];
  const tem = (i: number, p: Carta["poder"]) => poderes && time[i]!.poder === p;
  /** Pedaço a partir do qual a pessoa está expulsa. */
  const expulso = time.map(() => PEDACOS);
  const vermelhos = new Set<number>();
  const fora = time.map(() => new Set<number>());
  let moralDesde = PEDACOS;
  let gols = 0;

  if (poderes) {
    time.forEach((_, i) => {
      const s = u[i]!;
      if (tem(i, "atrasado")) {
        fora[i]!.add(0);
        lances.push({ min: 15, tipo: "chegou", quem: i });
      }
      if (tem(i, "some")) lances.push({ min: 46, tipo: "sumiu", quem: i });
      const expulsa = () => {
        // Só passa a valer no pedaço seguinte ao do cartão.
        expulso[i] = s.quando + 1;
        vermelhos.add(i);
        // O cartão sai no último minuto do pedaço: até ali a pessoa ainda joga, e pode até fazer gol.
        lances.push({ min: (s.quando + 1) * 15, tipo: "expulso", quem: i });
      };
      if (tem(i, "area")) {
        if (s.poder < AJUSTE.areaPenalti) {
          const gol = s.cobra < AJUSTE.penalti;
          if (gol) gols++;
          // Quem ainda não chegou não cava pênalti; "Cai na área" nunca é quem chega atrasado.
          lances.push({ min: minuto(s.quando), tipo: gol ? "penalti-gol" : "penalti-perdido", quem: i });
        } else if (s.poder > 1 - AJUSTE.areaExpulso) expulsa();
      }
      if (tem(i, "juiz")) {
        if (s.poder < AJUSTE.juizMoral) {
          moralDesde = Math.min(moralDesde, s.quando);
          lances.push({ min: minuto(s.quando), tipo: "moral", quem: i });
        } else if (s.poder > 1 - AJUSTE.juizExpulso) expulsa();
      }
      if (s.imprevisto < AJUSTE.imprevisto && !tem(i, "nunca") && s.hora < expulso[i]! && !fora[i]!.has(s.hora)) {
        const volta = Math.min(PEDACOS, s.hora + AJUSTE.imprevistoPedacos);
        for (let b = s.hora; b < volta; b++) fora[i]!.add(b);
        lances.push({ min: s.hora * 15 + 1, tipo: "imprevisto", quem: i });
        if (volta < Math.min(PEDACOS, expulso[i]!)) lances.push({ min: volta * 15 + 1, tipo: "volta", quem: i });
      }
    });
  }

  const noPedaco = (b: number) => {
    const presente = time.map((_, i) => b < expulso[i]! && !fora[i]!.has(b));
    const agora = time.map((c, i) => {
      if (!presente[i]) return vezes(c.atributos, 0);
      let a = c.atributos;
      if (tem(i, "final") && final) a = mais(a, AJUSTE.finalBonus);
      if (tem(i, "fominha")) a = { ...a, chute: a.chute + AJUSTE.fominhaChute };
      if (poderes) {
        time.forEach((_, j) => {
          if (j === i || !presente[j]) return;
          if (tem(j, "caixa")) a = mais(a, AJUSTE.caixaBonus);
          if (tem(j, "fominha") && !tem(i, "nunca")) a = { ...a, chute: Math.max(0, a.chute - AJUSTE.fominhaColegas) };
        });
        if (b >= moralDesde) a = mais(a, AJUSTE.juizMoralBonus);
      }
      return tem(i, "some") && b >= PEDACOS / 2 ? vezes(a, AJUSTE.someFator) : a;
    });
    // Quem fez: pesa quem ataca mais. Zagueiro e goleiro fazem gol de vez em quando.
    const pesos = agora.map((a, i) => a.chute * (i === ATAQUE ? 0.55 : i === GOL ? 0.01 : i === ZAGA ? 0.06 : 0.19));
    const total = pesos.reduce((t, p) => t + p, 0);
    const autor = (enfeite: Rng) => {
      let r = enfeite() * total;
      const i = pesos.findIndex((p) => (r -= p) < 0);
      return i < 0 ? null : i;
    };
    return { presente, forca: forcas(agora), autor };
  };
  return { lances, gols, vermelhos, noPedaco };
}

const media = (ataque: number, defesa: number) => (AJUSTE.gols * Math.exp((ataque - defesa) / AJUSTE.escala)) / PEDACOS;
const ordenar = (lances: Lance[]) => lances.sort((a, b) => a.min - b.min || Number(a.tipo === "expulso") - Number(b.tipo === "expulso"));
const quemBate = (vermelhos: ReadonlySet<number>) => [ATAQUE, MEIO2, MEIO1, ZAGA, GOL].filter((i) => !vermelhos.has(i));
const placarFinal = (nos: number, eles: number): Jogo["resultado"] => (nos > eles ? "vitoria" : nos === eles ? "empate" : "derrota");

function jogar(seed: number, g: number, time: readonly Carta[], poderes: boolean): Jogo {
  return contra(seed, g, time, ADVERSARIOS[g]!, FASES[g]!, poderes);
}

/** Um time da turma contra um time inventado, que só tem força. `g` separa a sorte de cada jogo. */
export function contra(seed: number, g: number, time: readonly Carta[], adv: { id: string; forca: number }, fase: Fase, poderes = true): Jogo {
  const sorte = seeded(semente(seed, "jogo", g));
  const enfeite = seeded(semente(seed, "enfeite", g));
  // Quantidade fixa de sorteios, aconteça o que acontecer com o time.
  const uNos = Array.from({ length: PEDACOS }, sorte);
  const uEles = Array.from({ length: PEDACOS }, sorte);
  const uJogador = time.map(() => sorteDe(sorte));
  const minuto = (pedaco: number) => pedaco * 15 + 1 + Math.floor(enfeite() * 15);
  const meu = emCampo(time, uJogador, { poderes, final: fase === "final", minuto });
  const { lances } = meu;
  let nos = meu.gols;
  let eles = 0;

  for (let b = 0; b < PEDACOS; b++) {
    const { presente, forca: f, autor } = meu.noPedaco(b);
    const pro = golsPor(uNos[b]!, media(f.ataque, adv.forca));
    const sofridos = golsPor(uEles[b]!, media(adv.forca, f.defesa));
    nos += pro;
    eles += sofridos;
    for (let k = 0; k < pro; k++) lances.push({ min: minuto(b), tipo: "gol", quem: autor(enfeite) });
    for (let k = 0; k < sofridos; k++) lances.push({ min: minuto(b), tipo: "gol-sofrido", quem: null });
    // Lances sem gol, para a narração ter do que falar.
    if (enfeite() < 0.2 && presente[GOL]) lances.push({ min: minuto(b), tipo: "defesa", quem: GOL });
    if (enfeite() < 0.2) {
      const quem = autor(enfeite);
      if (quem !== null) lances.push({ min: minuto(b), tipo: "erro", quem });
    }
  }

  ordenar(lances);
  const penaltis = fase !== "grupo" && nos === eles ? baterPenaltis(seeded(semente(seed, "penaltis", g)), quemBate(meu.vermelhos)) : null;
  return { adversario: adv.id, fase, nos, eles, lances, penaltis, resultado: placarFinal(nos, eles) };
}

/** Posição de quem joga do outro lado: as peças 5 a 9. */
export const LADO_B = 5;

/**
 * Dois times da turma, um contra o outro: os dois têm poderes, e a conta é a mesma para os dois
 * lados. Nos lances, `quem` de 0 a 4 é do primeiro time, e de 5 a 9, do segundo.
 */
export function duelo(seed: number, g: number, a: readonly Carta[], b: readonly Carta[], fase: Fase): Jogo {
  const sorte = seeded(semente(seed, "jogo", g));
  const enfeite = seeded(semente(seed, "enfeite", g));
  const uA = Array.from({ length: PEDACOS }, sorte);
  const uB = Array.from({ length: PEDACOS }, sorte);
  const minuto = (pedaco: number) => pedaco * 15 + 1 + Math.floor(enfeite() * 15);
  const opcoes = { poderes: true, final: fase === "final", minuto };
  const meu = emCampo(a, a.map(() => sorteDe(sorte)), opcoes);
  const outro = emCampo(b, b.map(() => sorteDe(sorte)), opcoes);
  let nos = meu.gols;
  let eles = outro.gols;
  const lances: Lance[] = [
    ...meu.lances,
    // Pênalti do outro lado: ou é gol sofrido, ou é defesa do nosso goleiro.
    ...outro.lances.map((l): Lance => (l.tipo === "penalti-gol" ? { ...l, tipo: "gol-sofrido", quem: l.quem! + LADO_B, penalti: true } : l.tipo === "penalti-perdido" ? { ...l, tipo: "defesa", quem: GOL } : { ...l, quem: l.quem! + LADO_B })),
  ];
  for (let t = 0; t < PEDACOS; t++) {
    const [x, y] = [meu.noPedaco(t), outro.noPedaco(t)];
    const pro = golsPor(uA[t]!, media(x.forca.ataque, y.forca.defesa));
    const sofridos = golsPor(uB[t]!, media(y.forca.ataque, x.forca.defesa));
    nos += pro;
    eles += sofridos;
    for (let k = 0; k < pro; k++) lances.push({ min: minuto(t), tipo: "gol", quem: x.autor(enfeite) });
    for (let k = 0; k < sofridos; k++) {
      const quem = y.autor(enfeite);
      lances.push({ min: minuto(t), tipo: "gol-sofrido", quem: quem === null ? null : quem + LADO_B });
    }
    for (const [lado, mais] of [[x, 0], [y, LADO_B]] as const) {
      if (enfeite() < 0.12 && lado.presente[GOL]) lances.push({ min: minuto(t), tipo: "defesa", quem: GOL + mais });
      if (enfeite() < 0.12) {
        const quem = lado.autor(enfeite);
        if (quem !== null) lances.push({ min: minuto(t), tipo: "erro", quem: quem + mais });
      }
    }
  }
  ordenar(lances);
  const penaltis = nos === eles ? baterPenaltis(seeded(semente(seed, "penaltis", g)), quemBate(meu.vermelhos), quemBate(outro.vermelhos).map((i) => i + LADO_B)) : null;
  return { adversario: "", fase, nos, eles, lances, penaltis, resultado: placarFinal(nos, eles) };
}

/** O primeiro time passou? */
export const passou = (j: Pick<Jogo, "resultado" | "penaltis">) => j.resultado === "vitoria" || (!!j.penaltis && j.penaltis.nos > j.penaltis.eles);

/** A campanha inteira. O resultado só fala de posições: nenhum nome fica guardado nele. */
export function simular(seed: number, time: readonly Carta[], { poderes = true }: Opcoes = {}): Resultado {
  assertRule(time.length === 5, "team", "O time precisa de cinco pessoas.");
  assertRule(new Set(time.map((c) => c.amigo)).size === 5, "repeat", "Cada amigo entra uma vez só.");
  const jogos: Jogo[] = [];
  let pontos = 0;
  let caiu: Fase | null = null;
  for (let g = 0; g < FASES.length && !caiu; g++) {
    const j = jogar(seed, g, time, poderes);
    jogos.push(j);
    if (j.fase === "grupo") {
      pontos += j.resultado === "vitoria" ? 3 : j.resultado === "empate" ? 1 : 0;
      if (g === 2 && pontos < PONTOS_PARA_PASSAR) caiu = "grupo";
    } else if (j.resultado === "derrota" || (j.penaltis && j.penaltis.nos < j.penaltis.eles)) caiu = j.fase;
  }
  const vitorias = jogos.filter((j) => j.resultado === "vitoria").length;
  return { jogos, vitorias, saldo: jogos.reduce((t, j) => t + j.nos - j.eles, 0), campeao: !caiu, perfeita: vitorias === FASES.length, caiu };
}
