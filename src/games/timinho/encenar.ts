import { seeded, type Rng } from "@/engine/core";
import type { Cena, CobrancaCena } from "@/engine/timinho-narracao";
import type { Jogo } from "@/engine/timinho-partida";
import { COMPRIDO, LARGO, px, type Fisica } from "./fisica";
import { SONS } from "./sons";

/**
 * Transforma cada cena do roteiro em petelecos, passes e pulos. Peças 0 a 4: nosso time, na ordem
 * das vagas; 5 a 9: o adversário. O placar e o narrador só mudam quando a bola chega (`revela`).
 */
export const FORMACAO: readonly (readonly [number, number])[] = [
  [0.5, 0.95], [0.42, 0.77], [0.19, 0.57], [0.81, 0.58], [0.41, 0.36],
  [0.5, 0.05], [0.58, 0.22], [0.81, 0.41], [0.19, 0.4], [0.6, 0.63],
];
const ELES = 5;

export type Som = keyof typeof SONS;
export interface Palco {
  som: (s: Som) => void;
  /** Mostra a frase e o placar da cena. */
  revela: () => void;
  /** Quem está em destaque (o nome aparece embaixo dela) e o balão por cima. */
  destaca: (i: number | null, balao?: Balao) => void;
  /** Quem está feliz ou triste agora. */
  clima: (lado: "nos" | "eles" | null, quem?: number | null) => void;
}
export type Balao = "cartao" | "telefone" | "relogio" | "zzz" | "exclama";

/** Quem está em campo naquele minuto, pelos lances do jogo (inclusive os que não viram cena). */
export function ausentesEm(jogo: Jogo, min: number): Set<number> {
  const fora = new Set<number>();
  for (const l of jogo.lances) if (l.tipo === "chegou" && l.quem !== null && min < l.min) fora.add(l.quem);
  for (const l of jogo.lances) {
    if (l.min > min || l.quem === null) continue;
    // No minuto do próprio cartão, a pessoa ainda está em campo.
    if (l.tipo === "imprevisto" || (l.tipo === "expulso" && l.min < min)) fora.add(l.quem);
    if (l.tipo === "volta") fora.delete(l.quem);
  }
  return fora;
}
/** De quem sumiu no segundo tempo, só o corpo continua em campo. */
export const dormindoEm = (jogo: Jogo, min: number) => new Set(jogo.lances.filter((l) => l.tipo === "sumiu" && l.min <= min).map((l) => l.quem!));

const lado = (x: number) => (x < LARGO / 2 ? -46 : LARGO + 46);

function sai(m: Fisica, i: number, dur: number) {
  const d = m.discos[i]!;
  m.pula(i, lado(d.x), d.y + 14, 0, dur, 0);
  m.em(dur + 0.02, () => (d.fora = true));
}
function entra(m: Fisica, i: number) {
  const d = m.discos[i]!;
  Object.assign(d, { x: lado(d.casa.x), y: d.casa.y, z: 0, torto: 0, fora: false, preso: false });
  m.peteleco(i, d.casa.x, d.casa.y);
}

/** Põe e tira peças conforme o minuto. Quem é assunto da cena sai ou entra dentro dela. */
function presenca(m: Fisica, ausentes: Set<number>, menos: number | null) {
  for (let i = 0; i < 2 * ELES; i++) {
    if (i === menos) continue;
    const d = m.discos[i]!;
    if (ausentes.has(i) && !d.fora) sai(m, i, 0.5);
    else if (!ausentes.has(i) && d.fora) entra(m, i);
  }
}

const vivos = (m: Fisica, de: number) => [0, 1, 2, 3, 4].map((i) => de + i).filter((i) => !m.discos[i]!.fora);

/** As peças empilham em cima de quem fez o gol. */
function empilha(m: Fisica, autor: number, de: number, u: number, v: number, s: number) {
  const c = px(u, v);
  m.pula(autor, c.x, c.y, 0, 0.28 * s, 22);
  const lugares = [[-25, 3, 9, -13], [26, 4, 9, 12], [-3, 2, 34, 6], [5, 3, 62, -9]] as const;
  vivos(m, de)
    .filter((i) => i !== autor)
    .forEach((i, k) => {
      const [x, y, z, torto] = lugares[k]!;
      m.em((0.24 + k * 0.13) * s, () => m.pula(i, c.x + x, c.y + y, z, 0.32 * s, 46, torto));
    });
}

function gol(m: Fisica, p: Palco, autor: number, dur: number, rng: Rng, duelo: boolean) {
  const nosso = autor < ELES;
  const s = dur / 3.6;
  const v = (x: number) => (nosso ? x : 1 - x);
  const [de, goleiro] = nosso ? [0, ELES] : [ELES, 0];
  const canto = rng() < 0.5 ? 0.41 : 0.59;
  const chute = px(0.34 + rng() * 0.32, v(0.27));
  const outros = vivos(m, de).filter((i) => i !== autor && i !== de);
  const passador = outros[Math.floor(rng() * outros.length)] ?? autor;
  const rapido = dur < 2;

  if (!rapido) {
    const a = m.discos[passador]!;
    p.som("toque");
    m.chuta(a.x + 14, a.y - 16, 0.34 * s);
    m.em(0.42 * s, () => {
      p.som("toque");
      m.peteleco(passador, m.bola.x, m.bola.y);
      m.chuta(chute.x, chute.y, 0.42 * s, { arco: 14 });
      const atras = v(0.4);
      m.peteleco(autor, chute.x + (rng() - 0.5) * 20, atras * COMPRIDO);
    });
    // Um marcador tenta chegar e tromba com alguém.
    const zagueiro = nosso ? 6 : 1;
    if (!m.discos[zagueiro]!.fora) m.em(0.55 * s, () => m.peteleco(zagueiro, chute.x + (nosso ? 48 : -48), chute.y));
  } else {
    m.poeBola(chute.x, chute.y);
    m.peteleco(autor, chute.x, v(0.36) * COMPRIDO);
  }

  const bate = rapido ? 0.12 : 0.98 * s;
  const voo = rapido ? 0.26 : 0.72 * s;
  m.em(bate, () => {
    p.som("chute");
    p.destaca(nosso || duelo ? autor : null);
    m.peteleco(autor, chute.x, chute.y + (nosso ? -6 : 6));
    if (!rapido) {
      m.lento = 0.22;
      m.olha(1.24, 0.5, v(0.08));
    }
    const alvo = px(canto, v(-0.035));
    m.chuta(alvo.x, alvo.y, voo, { arco: 12, z: 8, fim: () => dentro() });
    // O goleiro vai para o outro lado.
    if (!m.discos[goleiro]!.fora) m.peteleco(goleiro, LARGO * (canto < 0.5 ? 0.68 : 0.32), m.discos[goleiro]!.y);
  });
  const dentro = () => {
    m.lento = 1;
    m.estica(nosso ? 0 : 1, canto);
    m.chuta(px(canto, v(-0.02)).x, px(0, v(-0.02)).y, 0.3, { arco: 5 });
    p.som("rede");
    p.som(nosso || duelo ? "gol" : "golDeles");
    p.revela();
    p.clima(nosso ? "nos" : "eles", autor);
    if (rapido) return vivos(m, de).forEach((i, k) => m.em(k * 0.05, () => m.pulinho(i)));
    m.em(0.34 * s, () => {
      if (nosso || duelo) {
        m.olha(1.13, 0.5, v(0.3));
        empilha(m, autor, de, canto < 0.5 ? 0.28 : 0.72, v(0.27), s);
      } else {
        // O maior momento da tela é o nosso: o deles é só um pulinho.
        m.olha(1);
        vivos(m, de).forEach((i, k) => m.em(k * 0.07, () => m.pulinho(i, 22)));
      }
    });
  };
}

function penalti(m: Fisica, p: Palco, quem: number, entrou: boolean, dur: number, rng: Rng, veloz = false) {
  const nosso = quem < ELES;
  const goleiro = nosso ? ELES : 0;
  const s = dur / 3.4;
  const bola = px(0.5, 0.2);
  m.poeBola(bola.x, bola.y);
  if (!veloz) {
    // Todo mundo abre a área para assistir.
    for (let i = 1; i < 10; i++) if (i !== quem && i !== goleiro && !m.discos[i]!.fora) m.peteleco(i, m.discos[i]!.casa.x, Math.max(m.discos[i]!.casa.y, 0.42 * COMPRIDO));
    p.destaca(quem);
  }
  const atras = px(0.42 + rng() * 0.16, 0.36);
  m.peteleco(quem, atras.x, atras.y);
  const canto = rng() < 0.5 ? 0.4 : 0.6;
  const modo = entrou ? "gol" : rng() < 0.55 ? "pegou" : "fora";
  m.em(veloz ? 0.5 : 1.25 * s, () => {
    p.som("chute");
    m.peteleco(quem, bola.x, bola.y + 14);
    m.lento = veloz ? 0.5 : 0.25;
    m.olha(veloz ? 1.12 : 1.24, 0.5, 0.08);
    const voo = veloz ? 0.3 : 0.62 * s;
    const vai = modo === "pegou" ? canto : 1 - canto;
    m.peteleco(goleiro, (modo === "pegou" ? 0.5 + (vai - 0.5) * 0.9 : vai) * LARGO, m.discos[goleiro]!.casa.y);
    const alvo = modo === "fora" ? px(canto < 0.5 ? 0.22 : 0.78, -0.1) : px(canto, modo === "gol" ? -0.035 : 0.06);
    m.chuta(alvo.x, alvo.y, voo, {
      arco: modo === "fora" ? 34 : 10,
      z: modo === "fora" ? 46 : 8,
      fim: () => {
        m.lento = 1;
        p.revela();
        if (modo === "gol") {
          m.estica(0, canto);
          p.som("rede");
          p.som(nosso ? "gol" : "golDeles");
          m.pulinho(quem, 26);
        } else {
          p.som(nosso ? "poxa" : "defesa");
          if (modo === "pegou") {
            m.chuta(canto < 0.5 ? LARGO * 0.12 : LARGO * 0.88, COMPRIDO * 0.2, 0.5, { arco: 20 });
            m.pulinho(goleiro, 24);
          }
        }
        p.clima((modo === "gol") === nosso ? "nos" : "eles", quem);
        if (!veloz) m.em(0.4 * s, () => m.olha(1));
      },
    });
  });
}

/** Encena uma cena do jogo. `seed` só muda o enfeite. */
export function encenar(m: Fisica, p: Palco, c: Cena, jogo: Jogo, seed: number, duelo = false) {
  const rng = seeded(seed);
  const s = c.dur / 2.8;
  m.limpa();
  p.destaca(null);
  p.clima(null);
  const doAssunto = c.quem !== null && ["expulso", "imprevisto", "volta", "chegou"].includes(c.tipo) ? c.quem : null;
  const ausentes = ausentesEm(jogo, c.min);
  // Quem faz o lance está em campo, mesmo que tenha voltado do telefone só para isso.
  if (c.quem !== null && !doAssunto) ausentes.delete(c.quem);
  presenca(m, ausentes, doAssunto);
  if (c.tipo !== "inicio") m.arruma();
  const q = c.quem ?? 4;
  const eu = m.discos[q]!;
  const centro = px(0.5, 0.5);
  // Entre dois times da turma, defesa e erro também acontecem do outro lado: o campo espelha.
  const daqui = q < ELES;
  const v = (x: number) => (daqui ? x : 1 - x);
  const frente = daqui ? 1 : -1;

  switch (c.tipo) {
    case "inicio": {
      const ausentes = ausentesEm(jogo, 0);
      m.poeBola(centro.x, centro.y);
      m.discos.forEach((d, i) => {
        const fora = ausentes.has(i);
        Object.assign(d, { x: d.casa.x, y: d.casa.y, z: fora ? 0 : 260, vx: 0, vy: 0, torto: 0, preso: !fora, fora });
        if (fora) return;
        // Chovem peças: caem da mão de quem arrumou a mesa.
        m.em(0.04 + i * 0.055, () => {
          m.pula(i, d.casa.x, d.casa.y, 0, 0.26, 0);
          m.em(0.26, () => i % 2 === 0 && p.som("trombada"));
        });
      });
      m.em(0.2, p.revela);
      m.em(0.95 * s, () => {
        p.som("apito");
        m.pulinho(4, 10);
        m.chuta(centro.x - 40, centro.y + 30, 0.4, {});
      });
      return;
    }
    case "gol":
      return gol(m, p, q, c.dur, rng, duelo);
    case "gol-sofrido":
      return gol(m, p, c.quem ?? 9 - (rng() < 0.35 ? 1 + Math.floor(rng() * 2) : 0), c.dur, rng, duelo);
    case "penalti-gol":
    case "penalti-perdido":
      return penalti(m, p, q, c.tipo === "penalti-gol", c.dur, rng);
    case "defesa": {
      const canto = rng() < 0.5 ? 0.4 : 0.6;
      const rival = daqui ? 9 : 4;
      const de = px(0.5 + (rng() - 0.5) * 0.3, v(0.68));
      p.som("toque");
      m.chuta(de.x, de.y, 0.4 * s, { arco: 8 });
      m.peteleco(rival, de.x, de.y - 34 * frente);
      m.em(0.62 * s, () => {
        p.som("chute");
        m.lento = 0.3;
        m.olha(1.15, 0.5, v(0.94));
        m.peteleco(rival, de.x, de.y);
        m.peteleco(q, canto * LARGO, v(0.93) * COMPRIDO);
        m.chuta(canto * LARGO, v(0.95) * COMPRIDO - 10 * frente, 0.5 * s, {
          arco: 14,
          z: 10,
          fim: () => {
            m.lento = 1;
            p.som("defesa");
            p.destaca(q);
            p.revela();
            p.clima(daqui ? "nos" : "eles", q);
            m.pulinho(q, 26);
            m.chuta(canto < 0.5 ? 10 : LARGO - 10, v(0.72) * COMPRIDO, 0.55 * s, { arco: 30 });
            m.em(0.3, () => m.olha(1));
          },
        });
      });
      return;
    }
    case "erro": {
      const de = px(0.36 + rng() * 0.28, v(0.3));
      m.chuta(de.x, de.y, 0.42 * s, { arco: 10 });
      m.peteleco(q, de.x + 6, de.y + 44 * frente);
      m.em(0.66 * s, () => {
        p.som("chute");
        p.destaca(q);
        m.peteleco(q, de.x, de.y - 2 * frente);
        const x = rng() < 0.5 ? 0.1 : 0.9;
        const furou = rng() < 0.3;
        m.chuta(furou ? de.x + 22 : x * LARGO, furou ? de.y + 26 * frente : v(-0.09) * COMPRIDO, 0.5 * s, {
          arco: furou ? 4 : 52,
          z: furou ? 0 : 40,
          fim: () => {
            p.som("poxa");
            p.revela();
            p.clima(daqui ? "eles" : "nos", q);
            eu.torto = rng() < 0.5 ? -9 : 9;
          },
        });
      });
      return;
    }
    case "expulso":
      m.em(0.2 * s, () => {
        p.som("cartao");
        p.destaca(q, "cartao");
        p.revela();
        p.clima(daqui ? "eles" : "nos", q);
        m.pulinho(q, 20);
      });
      m.em(1.2 * s, () => {
        p.som("arrasta");
        sai(m, q, 1.1 * s);
      });
      return;
    case "imprevisto":
      m.em(0.2 * s, () => {
        p.som("recado");
        p.destaca(q, "telefone");
        p.revela();
      });
      m.em(0.95 * s, () => sai(m, q, 0.9 * s));
      return;
    case "volta":
    case "chegou":
      m.em(0.25 * s, () => {
        if (eu.fora) entra(m, q);
        p.som("recado");
        p.destaca(q, "relogio");
        p.revela();
      });
      m.em(1.1 * s, () => m.pulinho(q, 14));
      return;
    case "sumiu":
      m.em(0.2 * s, () => {
        p.destaca(q, "zzz");
        p.revela();
        eu.torto = 10;
        m.peteleco(q, eu.casa.x < LARGO / 2 ? 14 : LARGO - 14, eu.casa.y + 26);
      });
      return;
    case "moral":
      m.em(0.2 * s, () => {
        p.som("recado");
        p.destaca(q, "exclama");
        p.revela();
        p.clima(daqui ? "nos" : "eles", q);
        vivos(m, daqui ? 0 : ELES).forEach((i, k) => m.em(0.35 + k * 0.08, () => m.pulinho(i, 24)));
      });
      return;
    case "apito": {
      p.som("fimDeJogo");
      m.em(0.25, p.revela);
      const dif = c.nos - c.eles;
      if (dif === 0) return;
      p.clima(dif > 0 ? "nos" : "eles");
      const festa = vivos(m, dif > 0 ? 0 : ELES);
      for (let v = 0; v < 2; v++) festa.forEach((i, k) => m.em(0.5 + v * 0.5 + k * 0.06, () => m.pulinho(i, 26)));
      return;
    }
    case "meio":
    default: {
      // Bate-rebate no meio: dois petelecos que se encontram e uma bola perdida.
      const rival = (daqui ? 7 : 2) + Math.floor(rng() * 3);
      const ponto = px(0.38 + rng() * 0.24, 0.46 + rng() * 0.1);
      p.som("toque");
      m.chuta(ponto.x, ponto.y, 0.4 * s, { arco: 16 });
      m.em(0.1 * s, p.revela);
      m.em(0.45 * s, () => {
        p.destaca(q);
        if (!eu.fora) m.peteleco(q, ponto.x, ponto.y);
        m.peteleco(rival, ponto.x, ponto.y);
      });
      m.em(0.85 * s, () => {
        p.som("chute");
        m.chuta(rng() * LARGO, (0.3 + rng() * 0.45) * COMPRIDO, 0.6 * s, { arco: 34 });
      });
      return;
    }
  }
}

/** Disputa de pênaltis: os times ficam em fila no meio, e todos batem no gol do fundo. */
export function prepararPenaltis(m: Fisica, jogo: Jogo) {
  m.limpa();
  const fora = ausentesEm(jogo, 91);
  // Só quem foi expulso fica de fora; quem estava no telefone volta correndo.
  const expulsos = new Set(jogo.lances.filter((l) => l.tipo === "expulso").map((l) => l.quem));
  m.discos.forEach((d, i) => {
    const nosso = i < ELES;
    const k = i % ELES;
    if (fora.has(i) && expulsos.has(i)) {
      d.fora = true;
      return;
    }
    d.casa = k === 0 ? px(nosso ? 0.12 : 0.88, 0.3) : px((nosso ? 0.02 : 0.58) + ((k - 1) % 2) * 0.18 + 0.1, 0.62 + Math.floor((k - 1) / 2) * 0.17);
    if (d.fora) entra(m, i);
  });
  m.arruma();
}
export function cobrar(m: Fisica, p: Palco, c: CobrancaCena, vez: number, seed: number) {
  m.limpa();
  p.clima(null);
  const rng = seeded(seed);
  const goleiro = c.nosso ? ELES : 0;
  const quem = c.quem ?? ELES + 4 - (Math.floor(vez / 2) % 4);
  p.destaca(c.nosso || c.quem !== null ? quem : 0);
  m.arruma(m.discos.map((_, i) => i).filter((i) => i !== goleiro && i !== quem));
  const g = m.discos[goleiro]!;
  const casa = g.casa;
  // O goleiro da vez vai para o gol do fundo; o outro espera de lado.
  g.casa = px(0.5, 0.05);
  if (Math.hypot(g.x - g.casa.x, g.y - g.casa.y) > 9) m.pula(goleiro, g.casa.x, g.casa.y, 0, 0.34, 14);
  penalti(m, p, quem, c.entrou, c.dur, rng, true);
  m.em(c.dur - 0.02, () => (g.casa = casa));
}
