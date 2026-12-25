import { assertRule, type PieceKind, type Rng } from "./core";
import { completo, novaCampanha, reduceCampanha, semente, timeDe, verCampanha, verCarta, type AcaoCampanha, type Campanha, type CampanhaVista, type CartaVista, type Modo, type Vaga } from "./timinho";
import { falta, fixar, soltar, type Baralho, type Epoca, type Figurinha, type Fixa } from "./timinho-baralho";
import { apagar, BARALHO_MAX, verBaralho, vestir, type BaralhoVista } from "./timinho-convocacao";
import { simular, type Resultado } from "./timinho-partida";

/**
 * Timinho na turma permanente: o baralho que não acaba com a sala, a Rodada do Dia e o ranking do mês.
 *
 * Quem é da turma vem de fora (src/engine/turma.ts, a mesma da Bolsa). Aqui só entram ids: nome e
 * peça são lidos na hora de mostrar. Amigo do baralho com conta tem o id da conta.
 *
 * O texto das figurinhas existe só em `baralho`. A rodada guarda números e ids, então apagar uma
 * figurinha apaga o texto também dos times já montados, sem mexer no resultado de ninguém.
 */
const HORA = 60 * 60_000;
/** "2026-12-25", no horário de Brasília (UTC-3, sem horário de verão desde 2019). */
export const diaDe = (now: number) => new Date(now - 3 * HORA).toISOString().slice(0, 10);
export const fimDoDia = (dia: string) => Date.parse(`${dia}T00:00:00Z`) + 27 * HORA;
const mesDe = (dia: string) => dia.slice(0, 7);
/** Com menos gente que isto, o último lugar é só o segundo. */
export const LANTERNA_MIN = 3;

export interface PessoaTurma {
  id: string;
  nickname: string;
  piece: PieceKind;
}
export interface Resumo {
  vitorias: number;
  saldo: number;
  /** Quantos dos sete jogos disputou. */
  jogos: number;
  campeao: boolean;
  perfeita: boolean;
}
export interface Tentativa {
  modo: Modo;
  time: Partial<Record<Vaga, string>>;
  trocas: number;
  troca: number;
  rolou: boolean;
  fim: Resumo | null;
}
export interface Rodada {
  dia: string;
  semente: number;
  epocas: Epoca[];
  fixas: Fixa[];
  tentativas: Record<string, Tentativa>;
}
export interface Linha {
  dias: number;
  vitorias: number;
  saldo: number;
  /** Rodadas jogadas No olho. */
  estrelas: number;
  melhor: Resumo;
}
export interface TimTurma {
  baralho: Baralho;
  /** Quem era da turma na última visita: quem sumir desta lista leva as coisas dela embora. */
  contas: string[];
  rodada: Rodada | null;
  mes: string;
  linhas: Record<string, Linha>;
  /** Quantas vezes cada figurinha foi escalada no mês. */
  convocadas: Record<string, number>;
  /** O pódio do mês passado, só com ids. */
  passado: { mes: string; primeiros: string[]; lanterna: string | null } | null;
  /** Salas que receberam uma cópia do baralho: apagar uma figurinha precisa chegar lá também. */
  salas: { codigo: string; ate: number }[];
}
export interface TimCtx {
  now: number;
  rng: Rng;
  pessoas: readonly PessoaTurma[];
}
export type AcaoTurma =
  | { type: "montar"; dia: string; modo: Modo; acao: AcaoCampanha }
  | { type: "jogar"; dia: string }
  | { type: "vetar"; id: string }
  /** Quem cuida da turma diz de quem são as figurinhas de um amigo que ainda não tinha conta. */
  | { type: "ligar"; amigo: string; pessoa: string };

export const novoTimTurma = (now: number): TimTurma => ({ baralho: { amigos: [], epocas: [], figurinhas: [] }, contas: [], rodada: null, mes: mesDe(diaDe(now)), linhas: {}, convocadas: {}, passado: null, salas: [] });

/* ---------- ranking ---------- */

const valor = (r: Resumo) => (r.perfeita ? 1000 : r.campeao ? 900 : r.jogos * 100) + r.vitorias * 10;
const melhorDe = (a: Resumo | undefined, b: Resumo) => (!a || valor(b) > valor(a) || (valor(b) === valor(a) && b.saldo > a.saldo) ? b : a);

export interface Posicao extends Linha {
  pessoa: string;
  lugar: number;
  lanterna: boolean;
}
/** Vitórias, depois saldo, depois a melhor campanha. Empate total divide o lugar. */
export function classificar(linhas: Record<string, Linha>): Posicao[] {
  const chave = (l: Linha) => [l.vitorias, l.saldo, valor(l.melhor), l.estrelas];
  const compara = (a: Linha, b: Linha) => chave(b).map((v, i) => v - chave(a)[i]!).find((d) => d !== 0) ?? 0;
  const ordem = Object.entries(linhas).sort(([ia, a], [ib, b]) => compara(a, b) || (ia < ib ? -1 : 1));
  const lugar = (i: number): number => (i > 0 && compara(ordem[i - 1]![1], ordem[i]![1]) === 0 ? lugar(i - 1) : i + 1);
  // Todo mundo empatado não tem último.
  const ultimo = ordem.length >= LANTERNA_MIN ? lugar(ordem.length - 1) : 0;
  return ordem.map(([pessoa, l], i) => ({ ...l, pessoa, lugar: lugar(i), lanterna: ultimo > 1 && lugar(i) === ultimo }));
}

/* ---------- acertos de cada visita ---------- */

/** Quem saiu da turma leva embora as figurinhas dela, a tentativa e a linha do ranking. */
export function esquecerPessoa(s: TimTurma, id: string): TimTurma {
  const sem = <T>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).filter(([k]) => k !== id));
  return {
    ...s,
    contas: s.contas.filter((c) => c !== id),
    baralho: { ...s.baralho, amigos: s.baralho.amigos.filter((a) => a.id !== id), figurinhas: s.baralho.figurinhas.filter((f) => f.amigo !== id) },
    rodada: s.rodada && { ...s.rodada, tentativas: sem(s.rodada.tentativas) },
    linhas: sem(s.linhas),
    passado: s.passado && { ...s.passado, primeiros: s.passado.primeiros.filter((p) => p !== id), lanterna: s.passado.lanterna === id ? null : s.passado.lanterna },
  };
}

/** Vira o dia e o mês, sorteia a rodada e atualiza nomes. Devolve o mesmo objeto se nada mudou. */
export function syncTimTurma(s: TimTurma, ctx: TimCtx): TimTurma {
  const dia = diaDe(ctx.now);
  const ids = ctx.pessoas.map((p) => p.id);
  let next = s.contas.filter((c) => !ids.includes(c)).reduce(esquecerPessoa, s);
  if (ids.some((id) => !next.contas.includes(id))) next = { ...next, contas: ids };
  if (mesDe(dia) !== next.mes) {
    const lista = classificar(next.linhas);
    const passado = lista.length > 0 ? { mes: next.mes, primeiros: lista.filter((l) => l.lugar === 1).map((l) => l.pessoa), lanterna: lista.find((l) => l.lanterna)?.pessoa ?? null } : null;
    next = { ...next, mes: mesDe(dia), linhas: {}, convocadas: {}, passado };
  }
  const mudou = next.baralho.amigos.some((a) => {
    const p = ctx.pessoas.find((x) => x.id === a.id);
    return p && (p.nickname !== a.name || p.piece !== a.piece);
  });
  if (mudou) {
    const amigos = next.baralho.amigos.map((a) => {
      const p = ctx.pessoas.find((x) => x.id === a.id);
      return p ? { ...a, name: p.nickname, piece: p.piece } : a;
    });
    next = { ...next, baralho: { ...next.baralho, amigos: vestir(amigos) } };
  }
  if (next.rodada?.dia !== dia && falta(next.baralho.figurinhas).pronto)
    next = { ...next, rodada: { dia, semente: Math.floor(ctx.rng() * 2 ** 32), epocas: next.baralho.epocas, fixas: fixar(next.baralho), tentativas: {} } };
  const salas = next.salas.filter((x) => x.ate > ctx.now);
  return salas.length === next.salas.length ? next : { ...next, salas };
}

/* ---------- jogar ---------- */

const fotoDe = (s: TimTurma, r: Rodada) => ({ amigos: s.baralho.amigos, epocas: r.epocas, cartas: soltar(r.fixas, s.baralho) });
const campanhaDe = (s: TimTurma, r: Rodada, t: Tentativa): Campanha => ({ ...fotoDe(s, r), seed: r.semente, modo: t.modo, time: t.time, trocas: t.trocas, troca: t.troca, rolou: t.rolou });
const resumir = (r: Resultado): Resumo => ({ vitorias: r.vitorias, saldo: r.saldo, jogos: r.jogos.length, campeao: r.campeao, perfeita: r.perfeita });
/** A sorte dos sete jogos é a mesma para todos: a diferença vem do time. */
const jogarRodada = (c: Campanha) => simular(semente(c.seed, "rodada"), timeDe(c));

export function reduceTimTurma(antes: TimTurma, me: string, a: AcaoTurma, ctx: TimCtx & { dono: boolean }): TimTurma {
  const s = syncTimTurma(antes, ctx);
  switch (a.type) {
    case "montar":
    case "jogar": {
      const r = s.rodada;
      assertRule(r && r.dia === diaDe(ctx.now), "deck", "O baralho da turma ainda está pequeno: são pelo menos 15 figurinhas de 5 amigos.");
      assertRule(r.dia === a.dia, "dia", "O dia virou, e a Rodada do Dia é outra. Bora de novo.");
      const t = r.tentativas[me];
      assertRule(!t?.fim, "uma", "Você já jogou a Rodada do Dia. Amanhã tem outra.");
      const poe = (nova: Tentativa, mais: Partial<TimTurma> = {}): TimTurma => ({ ...s, ...mais, rodada: { ...r, tentativas: { ...r.tentativas, [me]: nova } } });
      if (a.type === "montar") {
        // Quem começou termina, mesmo que o baralho encolha; campanha nova precisa do mínimo.
        const c = reduceCampanha(t ? campanhaDe(s, r, t) : novaCampanha(fotoDe(s, r), r.semente, a.modo), a.acao);
        return poe({ modo: c.modo, time: c.time, trocas: c.trocas, troca: c.troca, rolou: c.rolou, fim: null });
      }
      assertRule(t && completo(campanhaDe(s, r, t)), "team", "Faltam vagas para completar o time.");
      const fim = resumir(jogarRodada(campanhaDe(s, r, t)));
      const velha = s.linhas[me];
      const linha: Linha = { dias: (velha?.dias ?? 0) + 1, vitorias: (velha?.vitorias ?? 0) + fim.vitorias, saldo: (velha?.saldo ?? 0) + fim.saldo, estrelas: (velha?.estrelas ?? 0) + Number(t.modo === "olho"), melhor: melhorDe(velha?.melhor, fim) };
      const convocadas = { ...s.convocadas };
      for (const id of Object.values(t.time)) convocadas[id] = (convocadas[id] ?? 0) + 1;
      return poe({ ...t, fim }, { linhas: { ...s.linhas, [me]: linha }, convocadas });
    }
    case "vetar": {
      const dono = s.baralho.figurinhas.find((f) => f.id === a.id)?.amigo;
      // Amigo sem conta na turma pede para quem cuida dela.
      const porAusente = ctx.dono && !!dono && !ctx.pessoas.some((p) => p.id === dono);
      return esquecerIds({ ...s, baralho: apagar(s.baralho, { id: a.id, playerId: me, porAusente }) }, [a.id]);
    }
    case "ligar": {
      assertRule(ctx.dono, "forbidden", "Só quem cuida da turma pode fazer isso.");
      assertRule(ctx.pessoas.some((p) => p.id === a.pessoa), "person", "Essa pessoa não está na turma.");
      assertRule(s.baralho.amigos.some((x) => x.id === a.amigo) && !ctx.pessoas.some((p) => p.id === a.amigo), "person", "Esse amigo já tem conta.");
      return syncTimTurma(ligar(s, a.amigo, a.pessoa), ctx);
    }
  }
}
const esquecerIds = (s: TimTurma, ids: readonly string[]): TimTurma => ({
  ...s,
  baralho: { ...s.baralho, figurinhas: s.baralho.figurinhas.filter((f) => !ids.includes(f.id)) },
  convocadas: Object.fromEntries(Object.entries(s.convocadas).filter(([k]) => !ids.includes(k))),
});
/** Apagada na sala: some da turma sem perguntar de novo, porque a sala já conferiu quem pediu. */
export const apagarDaTurma = (s: TimTurma, id: string): TimTurma => (s.baralho.figurinhas.some((f) => f.id === id) ? esquecerIds(s, [id]) : s);

/* ---------- sala ↔ turma ---------- */

/** As figurinhas de um amigo passam a ser de outra pessoa (a mesma pessoa, agora com conta). */
export function trocarAmigo(b: Baralho, de: string, para: string): Baralho {
  if (de === para || !b.amigos.some((a) => a.id === de)) return b;
  const ja = b.amigos.some((a) => a.id === para);
  return { ...b, amigos: b.amigos.flatMap((a) => (a.id !== de ? [a] : ja ? [] : [{ ...a, id: para }])), figurinhas: b.figurinhas.map((f) => (f.amigo === de ? { ...f, amigo: para } : f)) };
}
export function ligar(s: TimTurma, de: string, para: string): TimTurma {
  const baralho = trocarAmigo(s.baralho, de, para);
  if (baralho === s.baralho) return s;
  return { ...s, baralho, rodada: s.rodada && { ...s.rodada, fixas: s.rodada.fixas.map((f) => (f.amigo === de ? { ...f, amigo: para } : f)) } };
}

/** Soma dois baralhos. Figurinha repetida (mesmo id) entra uma vez. */
export function somar(a: Baralho, b: Baralho): Baralho {
  const figurinhas: Figurinha[] = [...a.figurinhas, ...b.figurinhas.filter((f) => !a.figurinhas.some((x) => x.id === f.id))];
  assertRule(figurinhas.length <= BARALHO_MAX, "full", `O baralho da turma passaria de ${BARALHO_MAX} figurinhas. Apaguem algumas antes.`);
  const amigos = [...a.amigos, ...b.amigos.filter((x) => !a.amigos.some((y) => y.id === x.id))].filter((x) => figurinhas.some((f) => f.amigo === x.id));
  const epocas = [...a.epocas, ...b.epocas.filter((x) => !a.epocas.some((y) => y.id === x.id))].filter((e) => figurinhas.some((f) => f.epoca === e.id));
  return { amigos: vestir(amigos), epocas, figurinhas };
}

/**
 * Junta o baralho da sala com o da turma e devolve os dois iguais, cada um com os ids do seu lado.
 * `pessoas`: participante da sala → pessoa da turma. `guardadas`: o que esta sala já tinha guardado;
 * se sumiu da turma nesse meio-tempo, alguém apagou, e não volta.
 */
export function juntarComSala(s: TimTurma, daSala: Baralho | null, pessoas: Record<string, string>, guardadas: readonly string[]): { turma: TimTurma; sala: Baralho } {
  const naTurma = new Set(s.baralho.figurinhas.map((f) => f.id));
  const vindo = Object.entries(pessoas).reduce((b, [de, para]) => trocarAmigo(b, de, para), daSala ?? { amigos: [], epocas: [], figurinhas: [] });
  const novas = { ...vindo, figurinhas: vindo.figurinhas.filter((f) => naTurma.has(f.id) || !guardadas.includes(f.id)) };
  // Quem criou figurinha antes de ter conta aparece no baralho da turma com o id da sala.
  const antes = Object.entries(pessoas).reduce((t, [de, para]) => ligar(t, de, para), s);
  const baralho = somar(antes.baralho, novas);
  const sala = Object.entries(pessoas).reduce((b, [de, para]) => trocarAmigo(b, para, de), baralho);
  return { turma: { ...antes, baralho }, sala };
}

/* ---------- o que cada um vê ---------- */

export interface TimTurmaVista {
  baralho: BaralhoVista;
  /** Amigos do baralho que ainda não têm conta na turma. */
  semConta: { id: string; nome: string; quantas: number }[];
  hoje: {
    dia: string;
    fim: number;
    /** Nulo: ainda não começou. */
    minha: CampanhaVista | null;
    /** Só depois de jogar: para rever os sete jogos. */
    jogada: { semente: number; resultado: Resultado } | null;
    /** Quem já jogou. Time e resultado, só para quem também já jogou. */
    jogaram: { pessoa: string; olho: boolean; fim: (Resumo & { time: CartaVista[]; lugar: number }) | null }[];
  } | null;
  mes: string;
  ranking: Posicao[];
  convocada: { carta: CartaVista; vezes: number } | null;
  passado: TimTurma["passado"];
}

export function verTimTurma(s: TimTurma, me: string, pessoas: readonly PessoaTurma[]): TimTurmaVista {
  const r = s.rodada;
  const t = r?.tentativas[me];
  const minha = r && t ? campanhaDe(s, r, t) : null;
  // No olho: enquanto a pessoa monta, o álbum também não pode entregar os números.
  const escondido = !!t && t.modo === "olho" && !t.fim;
  const album = verBaralho(s.baralho, me);
  const nomes = new Set(pessoas.map((p) => p.id));
  const jogaram = r ? Object.entries(r.tentativas).filter(([, x]) => x.fim) : [];
  const ordem = [...jogaram].sort(([, a], [, b]) => b.fim!.vitorias - a.fim!.vitorias || b.fim!.saldo - a.fim!.saldo);
  const igual = (a: Resumo, b: Resumo) => a.vitorias === b.vitorias && a.saldo === b.saldo;
  const maisVezes = Object.entries(s.convocadas).sort(([ia, a], [ib, b]) => b - a || (ia < ib ? -1 : 1))[0];
  const estrela = maisVezes && album.cartas.find((c) => c.id === maisVezes[0]);
  return {
    baralho: escondido ? { ...album, cartas: album.cartas.map((c) => ({ ...c, raridade: null, atributos: null, poder: null })).sort((a, b) => (a.id < b.id ? -1 : 1)) } : album,
    semConta: s.baralho.amigos.filter((a) => !nomes.has(a.id)).map((a) => ({ id: a.id, nome: a.name, quantas: s.baralho.figurinhas.filter((f) => f.amigo === a.id).length })),
    hoje: r && {
      dia: r.dia,
      fim: fimDoDia(r.dia),
      minha: minha && verCampanha(minha, !!t!.fim),
      jogada: minha && t!.fim ? { semente: semente(r.semente, "narrador", me), resultado: jogarRodada(minha) } : null,
      jogaram: ordem.map(([pessoa, x]) => ({
        pessoa,
        olho: x.modo === "olho",
        fim: t?.fim ? { ...x.fim!, time: timeDe(campanhaDe(s, r, x)).map((c) => verCarta(s.baralho, c, true)), lugar: 1 + ordem.findIndex(([, y]) => igual(y.fim!, x.fim!)) } : null,
      })),
    },
    mes: s.mes,
    ranking: classificar(s.linhas),
    convocada: estrela ? { carta: escondido ? { ...estrela, raridade: null, atributos: null, poder: null } : estrela, vezes: maisVezes[1] } : null,
    passado: s.passado,
  };
}
