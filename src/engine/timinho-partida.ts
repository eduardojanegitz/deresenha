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
export function baterPenaltis(rng: Rng, batedores: readonly number[]): Penaltis {
  const placar = [0, 0];
  const cobrancas: Penaltis["cobrancas"] = [];
  for (let rodada = 0; ; rodada++) {
    for (const lado of [0, 1] as const) {
      const entrou = rng() < AJUSTE.penalti;
      if (entrou) placar[lado]!++;
      cobrancas.push({ nosso: lado === 0, quem: lado === 0 ? (batedores[rodada % batedores.length] ?? null) : null, entrou });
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

function jogar(seed: number, g: number, time: readonly Carta[], poderes: boolean): Jogo {
  const adv = ADVERSARIOS[g]!;
  const fase = FASES[g]!;
  const sorte = seeded(semente(seed, "jogo", g));
  const enfeite = seeded(semente(seed, "enfeite", g));
  // Quantidade fixa de sorteios, aconteça o que acontecer com o time.
  const uNos = Array.from({ length: PEDACOS }, sorte);
  const uEles = Array.from({ length: PEDACOS }, sorte);
  const uJogador = time.map(() => ({ poder: sorte(), quando: Math.floor(sorte() * PEDACOS), cobra: sorte(), imprevisto: sorte(), hora: Math.floor(sorte() * PEDACOS) }));

  const minuto = (pedaco: number) => pedaco * 15 + 1 + Math.floor(enfeite() * 15);
  const lances: Lance[] = [];
  const tem = (i: number, p: Carta["poder"]) => poderes && time[i]!.poder === p;

  /** Pedaço a partir do qual a pessoa está expulsa. */
  const expulso = time.map(() => PEDACOS);
  const vermelhos = new Set<number>();
  const fora = time.map(() => new Set<number>());
  let moralDesde = PEDACOS;
  let nos = 0;
  let eles = 0;

  if (poderes) {
    time.forEach((_, i) => {
      const u = uJogador[i]!;
      if (tem(i, "atrasado")) {
        fora[i]!.add(0);
        lances.push({ min: 15, tipo: "chegou", quem: i });
      }
      if (tem(i, "some")) lances.push({ min: 46, tipo: "sumiu", quem: i });
      const expulsa = () => {
        // Só passa a valer no pedaço seguinte ao do cartão.
        expulso[i] = u.quando + 1;
        vermelhos.add(i);
        // O cartão sai no último minuto do pedaço: até ali a pessoa ainda joga, e pode até fazer gol.
        lances.push({ min: (u.quando + 1) * 15, tipo: "expulso", quem: i });
      };
      if (tem(i, "area")) {
        if (u.poder < AJUSTE.areaPenalti) {
          const gol = u.cobra < AJUSTE.penalti;
          if (gol) nos++;
          // Quem ainda não chegou não cava pênalti; "Cai na área" nunca é quem chega atrasado.
          lances.push({ min: minuto(u.quando), tipo: gol ? "penalti-gol" : "penalti-perdido", quem: i });
        } else if (u.poder > 1 - AJUSTE.areaExpulso) expulsa();
      }
      if (tem(i, "juiz")) {
        if (u.poder < AJUSTE.juizMoral) {
          moralDesde = Math.min(moralDesde, u.quando);
          lances.push({ min: minuto(u.quando), tipo: "moral", quem: i });
        } else if (u.poder > 1 - AJUSTE.juizExpulso) expulsa();
      }
      if (u.imprevisto < AJUSTE.imprevisto && !tem(i, "nunca") && u.hora < expulso[i]! && !fora[i]!.has(u.hora)) {
        const volta = Math.min(PEDACOS, u.hora + AJUSTE.imprevistoPedacos);
        for (let b = u.hora; b < volta; b++) fora[i]!.add(b);
        lances.push({ min: u.hora * 15 + 1, tipo: "imprevisto", quem: i });
        if (volta < Math.min(PEDACOS, expulso[i]!)) lances.push({ min: volta * 15 + 1, tipo: "volta", quem: i });
      }
    });
  }

  for (let b = 0; b < PEDACOS; b++) {
    const emCampo = time.map((_, i) => b < expulso[i]! && !fora[i]!.has(b));
    const agora = time.map((c, i) => {
      if (!emCampo[i]) return vezes(c.atributos, 0);
      let a = c.atributos;
      if (tem(i, "final") && g === 6) a = mais(a, AJUSTE.finalBonus);
      if (tem(i, "fominha")) a = { ...a, chute: a.chute + AJUSTE.fominhaChute };
      if (poderes) {
        time.forEach((_, j) => {
          if (j === i || !emCampo[j]) return;
          if (tem(j, "caixa")) a = mais(a, AJUSTE.caixaBonus);
          if (tem(j, "fominha") && !tem(i, "nunca")) a = { ...a, chute: Math.max(0, a.chute - AJUSTE.fominhaColegas) };
        });
        if (b >= moralDesde) a = mais(a, AJUSTE.juizMoralBonus);
      }
      return tem(i, "some") && b >= PEDACOS / 2 ? vezes(a, AJUSTE.someFator) : a;
    });
    const f = forcas(agora);
    const pro = golsPor(uNos[b]!, (AJUSTE.gols * Math.exp((f.ataque - adv.forca) / AJUSTE.escala)) / PEDACOS);
    const contra = golsPor(uEles[b]!, (AJUSTE.gols * Math.exp((adv.forca - f.defesa) / AJUSTE.escala)) / PEDACOS);
    nos += pro;
    eles += contra;

    // Quem fez: pesa quem ataca mais. Zagueiro e goleiro fazem gol de vez em quando.
    const pesos = agora.map((a, i) => a.chute * (i === ATAQUE ? 0.55 : i === GOL ? 0.01 : i === ZAGA ? 0.06 : 0.19));
    const total = pesos.reduce((t, p) => t + p, 0);
    const autor = () => {
      let r = enfeite() * total;
      const i = pesos.findIndex((p) => (r -= p) < 0);
      return i < 0 ? null : i;
    };
    for (let k = 0; k < pro; k++) lances.push({ min: minuto(b), tipo: "gol", quem: autor() });
    for (let k = 0; k < contra; k++) lances.push({ min: minuto(b), tipo: "gol-sofrido", quem: null });
    // Lances sem gol, para a narração ter do que falar.
    if (enfeite() < 0.2 && emCampo[GOL]) lances.push({ min: minuto(b), tipo: "defesa", quem: GOL });
    if (enfeite() < 0.2) {
      const quem = autor();
      if (quem !== null) lances.push({ min: minuto(b), tipo: "erro", quem });
    }
  }

  lances.sort((a, b) => a.min - b.min || Number(a.tipo === "expulso") - Number(b.tipo === "expulso"));
  const mataMata = fase !== "grupo";
  const batedores = [ATAQUE, MEIO2, MEIO1, ZAGA, GOL].filter((i) => !vermelhos.has(i));
  const penaltis = mataMata && nos === eles ? baterPenaltis(seeded(semente(seed, "penaltis", g)), batedores) : null;
  return { adversario: adv.id, fase, nos, eles, lances, penaltis, resultado: nos > eles ? "vitoria" : nos === eles ? "empate" : "derrota" };
}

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
