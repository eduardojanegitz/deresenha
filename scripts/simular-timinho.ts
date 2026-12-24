/**
 * Confere o equilíbrio do Timinho com milhares de campanhas, usando o mesmo motor do jogo.
 * Uso: npm run simular-timinho            (6 mil por cenário)
 *      npm run simular-timinho -- 20000   (mais preciso, mais demorado)
 * Semente fixa: rodar de novo dá o mesmo resultado. Sai com erro se passar das metas.
 */
import { PODER_IDS, PODERES, type PoderId } from "@/content/timinho";
import { TIMINHO_EXEMPLO } from "@/content/timinho-exemplo";
import { pick, seeded, type Rng } from "@/engine/core";
import { cartasDe, type Carta, type Figurinha } from "@/engine/timinho-baralho";
import { fotografar, novaCampanha, reduceCampanha, sorteioDe, timeDe, VAGAS, type Campanha, type Vaga } from "@/engine/timinho";
import { AJUSTE, simular } from "@/engine/timinho-partida";

const N = Math.max(500, Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 6000));
const META = { perfeitaMin: 4, perfeitaMax: 8, poder: 0.6 };

/* ---------- baralhos ---------- */

const EPOCAS = ["a", "b", "c", "d"].map((id) => ({ id, label: id }));
const AMIGOS = Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, piece: "bolota" as const }));

/** 24 figurinhas de 8 amigos em 4 épocas, com notas, controles e poderes ao acaso. */
function baralhoAoAcaso(rng: Rng) {
  const figurinhas = Array.from({ length: 24 }, (_, i): Figurinha => ({
    id: `f${i}`,
    amigo: `p${i % 8}`,
    epoca: EPOCAS[Math.floor(i / 6)]!.id,
    apelido: "",
    frase: "",
    poder: pick(rng, PODER_IDS),
    acessorios: [],
    nota: rng() * 10,
    controles: { chute: rng() * 10, marcacao: rng() * 10, folego: rng() * 10 },
  }));
  return { amigos: AMIGOS, epocas: EPOCAS, cartas: cartasDe(figurinhas) };
}

/* ---------- quem escolhe ---------- */

/** Quanto a carta acrescenta naquela vaga, acima de um jogador comum. */
function valor(c: Carta, vaga: Vaga, usaPoder: boolean): number {
  const { chute, marcacao, folego } = c.atributos;
  const base =
    vaga === "ataque"
      ? 0.5 * (0.8 * chute + 0.2 * folego - 55)
      : vaga === "gol" || vaga === "zaga"
        ? 0.35 * (0.8 * marcacao + 0.2 * folego - 55)
        : 0.25 * (0.6 * chute + 0.4 * folego) + 0.15 * (0.6 * marcacao + 0.4 * folego) - 20;
  if (!usaPoder) return base;
  // Palpite de quem leu os poderes: caixa de som ajuda, sumir e atrasar atrapalham, fominha é do ataque.
  const peso: Record<PoderId, number> = { some: -4, atrasado: -3, area: 1, final: 1, caixa: 4, juiz: 1, fominha: vaga === "ataque" ? 4 : -2, nunca: 0.5 };
  return base + (c.poder ? peso[c.poder] : 0);
}

function escalar(foto: Pick<Campanha, "amigos" | "epocas" | "cartas">, seed: number, bem: boolean, rng: Rng, usaPoder: boolean): Carta[] {
  let c = novaCampanha(foto, seed, "raca");
  for (let n = 0; n < VAGAS.length; n++) {
    c = reduceCampanha(c, { type: "dado" });
    for (;;) {
      const livres = VAGAS.filter((v) => !c.time[v]);
      const opcoes = sorteioDe(c)!.opcoes;
      let melhor = { v: -Infinity, carta: pick(rng, opcoes).id, vaga: pick(rng, livres) as Vaga };
      if (bem) for (const o of opcoes) for (const vaga of livres) if (valor(o, vaga, usaPoder) > melhor.v) melhor = { v: valor(o, vaga, usaPoder), carta: o.id, vaga };
      if (bem && c.trocas > 0 && melhor.v < (n < 3 ? 6 : 3)) {
        c = reduceCampanha(c, { type: "trocar" });
        continue;
      }
      c = reduceCampanha(c, { type: "escalar", carta: melhor.carta, vaga: melhor.vaga });
      break;
    }
  }
  return timeDe(c);
}

/* ---------- contas ---------- */

interface Conta {
  media: number;
  campeao: number;
  perfeita: number;
}
function contar(times: readonly { seed: number; time: Carta[] }[], poderes: boolean): Conta {
  let v = 0;
  let c = 0;
  let p = 0;
  for (const t of times) {
    const r = simular(t.seed, t.time, { poderes });
    v += r.vitorias;
    if (r.campeao) c++;
    if (r.perfeita) p++;
  }
  return { media: v / times.length, campeao: (100 * c) / times.length, perfeita: (100 * p) / times.length };
}

const num = (v: number, casas = 2) => v.toFixed(casas).replace(".", ",");
const linha = (nome: string, c: Conta) => console.log(`${nome.padEnd(40)}${num(c.media).padStart(9)}${`${num(c.campeao, 1)}%`.padStart(11)}${`${num(c.perfeita)}%`.padStart(15)}`);

const rng = seeded(2026);
const seeds = Array.from({ length: N }, () => Math.floor(rng() * 2 ** 32));
const fotos = seeds.map(() => baralhoAoAcaso(rng));
const montar = (bem: boolean, usaPoder: boolean) => seeds.map((seed, i) => ({ seed, time: escalar(fotos[i]!, seed, bem, rng, usaPoder) }));

const bemSem = montar(true, false);
const bemCom = montar(true, true);
const acaso = montar(false, false);
const exemplo = fotografar(TIMINHO_EXEMPLO);

console.log(`\nTiminho: ${N.toLocaleString("pt-BR")} campanhas por cenário\n`);
console.log(`${"".padEnd(40)}${"vitórias".padStart(9)}${"campeão".padStart(11)}${"sete vitórias".padStart(15)}`);
linha("Escolhendo bem, sem poderes", contar(bemSem, false));
const principal = contar(bemCom, true);
linha("Escolhendo bem, COM poderes", principal);
linha("Ao acaso, sem poderes", contar(acaso, false));
linha("Ao acaso, COM poderes", contar(acaso, true));
linha("Baralho de exemplo, escolhendo bem", contar(seeds.map((seed) => ({ seed, time: escalar(exemplo, seed, true, rng, true) })), true));
linha("Baralho de exemplo, ao acaso", contar(seeds.map((seed) => ({ seed, time: escalar(exemplo, seed, false, rng, false) })), true));

/* ---------- de turma para turma: o baralho é um só e fica ---------- */

const porTurma = Array.from({ length: 60 }, () => {
  const foto = baralhoAoAcaso(rng);
  return contar(seeds.slice(0, 400).map((seed) => ({ seed, time: escalar(foto, seed, true, rng, true) })), true).perfeita;
}).sort((a, b) => a - b);
console.log(`\nDe turma para turma (60 baralhos, escolhendo bem), sete vitórias: metade das turmas entre ${num(porTurma[15]!, 1)}% e ${num(porTurma[45]!, 1)}%; extremos ${num(porTurma[0]!, 1)}% e ${num(porTurma[59]!, 1)}%.`);

/* ---------- cada poder, com o mesmo time e a mesma sorte ---------- */

const comPoder = (time: Carta[], vaga: number, poder: PoderId | null) => time.map((c, i) => ({ ...c, poder: i === vaga ? poder : null }));
const base = contar(bemSem.map((t) => ({ ...t, time: comPoder(t.time, -1, null) })), true).media;
console.log(`\nQuanto cada poder muda a média de vitórias (de ${num(base)}), por vaga de quem tem o poder\n`);
console.log(`${"".padEnd(26)}${["Gol", "Zaga", "Meio", "Meio", "Ataque", "média"].map((v) => v.padStart(8)).join("")}`);
const problemas: string[] = [];
for (const poder of PODER_IDS) {
  const difs = VAGAS.map((_, vaga) => contar(bemSem.map((t) => ({ ...t, time: comPoder(t.time, vaga, poder) })), true).media - base);
  const media = difs.reduce((t, d) => t + d, 0) / difs.length;
  console.log(`${PODERES[poder].name.padEnd(26)}${[...difs, media].map((d) => `${d >= 0 ? "+" : "−"}${num(Math.abs(d))}`.padStart(8)).join("")}`);
  const pior = Math.max(...difs.map(Math.abs));
  if (pior > META.poder) problemas.push(`${PODERES[poder].name} muda ${num(pior)} vitória em alguma vaga (o limite é ${num(META.poder, 1)}).`);
}

if (principal.perfeita < META.perfeitaMin || principal.perfeita > META.perfeitaMax) problemas.push(`Sete vitórias em ${num(principal.perfeita)}% (a meta é de ${META.perfeitaMin}% a ${META.perfeitaMax}%).`);
console.log(problemas.length > 0 ? `\nFORA DA META:\n- ${problemas.join("\n- ")}\n` : "\nTudo dentro da meta.\n");
if (process.argv.includes("--ajuste")) console.log(AJUSTE);
process.exitCode = problemas.length > 0 ? 1 : 0;
