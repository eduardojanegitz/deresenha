import { chanceOf, type Side } from "@/engine/bolsa-preco";
import type { BolsaEvent } from "@/engine/bolsa";

/**
 * Bolsa da Resenha: palpites prontos e as manchetes do letreiro.
 * Os modelos não falam de corpo, saúde, dinheiro, traição ou sexo (o teste cobra), e a resposta
 * precisa ser algo que a turma consegue ver acontecer. `[Nome]` vira o apelido do alvo.
 */
export interface BolsaTemplate {
  id: string;
  text: string;
  /** Prazo sugerido, em minutos. */
  minutes: number;
}

const t = (id: string, text: string, minutes = 60): BolsaTemplate => ({ id: `bp-${id}`, text, minutes });

export const BOLSA_ABOUT: BolsaTemplate[] = [
  t("atrasado", "[Nome] vai chegar atrasado?"),
  t("caminho", "[Nome] vai dizer “tô chegando” sem ter saído de casa?"),
  t("ex", "[Nome] vai falar do ex antes da meia-noite?", 120),
  t("cedo", "[Nome] vai ser quem vai embora primeiro?", 180),
  t("saideira", "[Nome] vai dizer “só mais uma” e ficar?", 180),
  t("cochilo", "[Nome] vai cochilar no sofá?", 180),
  t("bateria", "[Nome] vai pedir carregador emprestado?", 90),
  t("audio", "[Nome] vai mandar áudio de mais de um minuto?", 90),
  t("historia", "[Nome] vai contar uma história que todo mundo já conhece?"),
  t("chefe", "[Nome] vai reclamar do trabalho?"),
  t("foto", "[Nome] vai pedir para refazer a foto?"),
  t("story", "[Nome] vai postar a noite antes de ela acabar?", 120),
  t("musica", "[Nome] vai pedir para trocar a música?"),
  t("canta", "[Nome] vai cantar alto a música errada?", 90),
  t("danca", "[Nome] vai dançar sem ninguém pedir?", 90),
  t("derruba", "[Nome] vai derrubar alguma coisa?", 90),
  t("perde", "[Nome] vai perder o celular dentro da própria casa?", 90),
  t("chave", "[Nome] vai perguntar onde deixou a chave?", 120),
  t("regra", "[Nome] vai reclamar da regra do jogo?", 30),
  t("culpa", "[Nome] vai perder e botar a culpa na internet?", 30),
  t("revanche", "[Nome] vai pedir revanche?", 30),
  t("nome", "[Nome] vai trocar o nome de alguém?"),
  t("piada", "[Nome] vai rir da própria piada antes do fim?", 30),
  t("spoiler", "[Nome] vai contar o final de uma série?", 90),
  t("pet", "[Nome] vai mostrar foto do bicho de estimação?"),
  t("viagem", "[Nome] vai prometer uma viagem que nunca sai?", 90),
  t("mae", "A mãe do [Nome] vai ligar?", 120),
  t("ultimo", "[Nome] vai pegar o último pedaço?"),
  t("fome", "[Nome] vai perguntar que horas sai a comida?", 30),
  t("lavar", "[Nome] vai sumir na hora de arrumar a bagunça?", 180),
];

/** Sem alvo: servem para qualquer noite. */
export const BOLSA_GENERAL: BolsaTemplate[] = [
  t("chuva", "Vai chover antes de alguém ir embora?", 180),
  t("campainha", "Vai aparecer alguém que ninguém convidou?", 120),
  t("vizinho", "O vizinho vai reclamar do barulho?", 180),
  t("comida", "O pedido de comida vai chegar errado?", 60),
  t("entrega", "A comida vai chegar no horário prometido?", 60),
  t("gelo", "O gelo vai acabar?", 90),
  t("internet", "A internet vai cair?", 90),
  t("grupo", "Alguém vai mandar mensagem no grupo errado?", 120),
  t("copo", "Um copo vai quebrar hoje?", 120),
  t("discussao", "Vai ter discussão sobre a regra de um jogo?", 60),
  t("karaoke", "A noite vai virar karaokê?", 120),
  t("marcar", "A turma vai marcar a próxima antes de ir embora?", 180),
];

/* ---------- Bolsa da Turma: palpites do dia a dia, para quem não está junto ---------- */

export type TurmaPrazo = "hoje" | "amanha" | "domingo" | "semana";
export interface TurmaTemplate {
  id: string;
  text: string;
  prazo: TurmaPrazo;
}
const d = (id: string, text: string, prazo: TurmaPrazo = "semana"): TurmaTemplate => ({ id: `bt-${id}`, text, prazo });

export const TURMA_ABOUT: TurmaTemplate[] = [
  d("furar", "[Nome] vai furar o próximo rolê?"),
  d("chego", "[Nome] vai dizer “semana que vem eu vou” e não ir?"),
  d("audio3", "[Nome] vai mandar áudio de mais de três minutos no grupo?"),
  d("sumir", "[Nome] vai sumir do grupo por um dia inteiro?"),
  d("visto", "[Nome] vai deixar o grupo no visto hoje?", "hoje"),
  d("figurinha", "[Nome] vai responder só com figurinha hoje?", "hoje"),
  d("bomdia", "[Nome] vai mandar bom dia antes das oito?", "amanha"),
  d("soneca", "[Nome] vai perder a hora amanhã?", "amanha"),
  d("academia", "[Nome] vai cumprir a promessa que fez no grupo?"),
  d("serie", "[Nome] vai terminar aquela série até domingo?", "domingo"),
  d("episodio", "[Nome] vai dizer “só mais um episódio” e virar a noite?", "domingo"),
  d("delivery", "[Nome] vai pedir delivery no lugar de cozinhar?", "domingo"),
  d("receita", "[Nome] vai postar foto de comida feita em casa?", "domingo"),
  d("perfil", "[Nome] vai trocar a foto de perfil?"),
  d("foto-velha", "[Nome] vai mandar uma foto antiga da turma?"),
  d("apagada", "[Nome] vai apagar uma mensagem e fingir que nada aconteceu?", "domingo"),
  d("corretor", "[Nome] vai passar vergonha por causa do corretor?", "domingo"),
  d("grupo-errado", "[Nome] vai mandar no grupo uma mensagem que era para outra pessoa?"),
  d("segunda", "[Nome] vai reclamar da segunda-feira?"),
  d("reuniao", "[Nome] vai reclamar de uma reunião que podia ser mensagem?"),
  d("ferias", "[Nome] vai falar de férias no grupo?"),
  d("onibus", "[Nome] vai perder o ônibus ou errar o caminho?"),
  d("guarda-chuva", "[Nome] vai esquecer o guarda-chuva em algum lugar?"),
  d("celular", "[Nome] vai deixar a bateria acabar bem na hora?", "domingo"),
  d("time", "[Nome] vai sumir se o time perder?", "domingo"),
  d("juiz", "[Nome] vai botar a culpa no juiz?", "domingo"),
  d("ex-grupo", "[Nome] vai citar o ex no grupo?"),
  d("marcar", "[Nome] vai marcar o próximo encontro da turma?"),
  d("mudar", "[Nome] vai mudar de ideia em cima da hora?"),
  d("planta", "[Nome] vai deixar uma planta passar sede?"),
];

export const TURMA_GENERAL: TurmaTemplate[] = [
  d("encontro", "A turma vai conseguir se encontrar até domingo?", "domingo"),
  d("data", "Vai sair uma data para o próximo rolê?"),
  d("remarcar", "O próximo encontro vai ser remarcado?"),
  d("chove", "Vai chover no fim de semana?", "domingo"),
  d("silencio", "O grupo vai passar um dia inteiro em silêncio?"),
  d("cem", "O grupo vai passar de cem mensagens hoje?", "hoje"),
  d("nome-grupo", "Alguém vai trocar o nome do grupo?"),
  d("enquete", "Vai ter enquete no grupo que ninguém responde?"),
  d("novela", "Vai ter fofoca boa no grupo até domingo?", "domingo"),
  d("almoco", "Alguém vai mandar foto do almoço hoje?", "hoje"),
];

export const fillTemplate = (text: string, name: string) => text.replaceAll("[Nome]", name);

const SIDE: Record<Side, string> = { vai: "Vai", nao: "Não vai" };

export interface HeadlineInfo {
  text: string;
  /** Nome do alvo, se houver. */
  who: string | null;
  d: number;
}

/** As falas sobre o alvo são brincadeira de telejornal e nunca contam uma aposta. */
const ABOUT = [
  "Pânico no mercado: [Nome] mandou “tô saindo de casa”.",
  "Fontes próximas a [Nome] preferem não comentar.",
  "[Nome] nega tudo. O mercado não acredita em nada.",
  "Especialistas divergem sobre [Nome]. Um deles saiu chorando.",
  "Urgente: [Nome] foi visto olhando para o relógio.",
  "[Nome] promete surpreender. A turma já ouviu isso antes.",
];
const QUIET = ["Pregão calmo. Calmo demais.", "Investidor pede água e perde a cadeira.", "Analista muda de ideia pela quarta vez hoje.", "Economistas recomendam cautela e petisco."];

const pickBy = <T,>(list: readonly T[], n: number) => list[n % list.length]!;

/** A frase vai entre aspas: as aspas de dentro viram simples. */
const inner = (text: string) => text.replaceAll("“", "‘").replaceAll("”", "’");

/** Manchete de um acontecimento. Sai igual em todas as telas, porque depende só do número dele. */
export function headline(e: BolsaEvent, p: HeadlineInfo | null, name: string | null, slow = false): string {
  const about = inner(p?.text ?? "");
  switch (e.kind) {
    case "novo":
      return pickBy([`Novo papel na praça: “${about}”`, `Abre o pregão: “${about}”`, `O mercado quer saber: “${about}”`], e.n);
    case "aposta": {
      const big = (e.amount ?? 0) >= 200;
      const side = SIDE[e.side!];
      return big
        ? pickBy([`Mão pesada: alguém botou ${e.amount} no ${side}!`, `Corre-corre! Entraram ${e.amount} no ${side}.`, `Gritaria no pregão: ${e.amount} no ${side}!`], e.n)
        : pickBy([`Alguém botou ${e.amount} no ${side}.`, `Investidor misterioso põe ${e.amount} no ${side}.`, `Mais ${e.amount} no ${side}. O pregão cochicha.`], e.n);
    }
    case "fora":
      return pickBy([`Alguém pulou fora do ${SIDE[e.side!]}.`, `Fuga no ${SIDE[e.side!]}: tem gente saindo de fininho.`], e.n);
    case "virada":
      return pickBy([`Virada! Agora a turma acha que ${e.side === "vai" ? "vai" : "não vai"}.`, `Reviravolta no pregão: o ${SIDE[e.side!]} passou na frente!`], e.n);
    case "aviso":
      return `Plantão: dizem que já aconteceu. “${about}”`;
    case "reabriu":
      return "Alarme falso! As apostas voltaram.";
    case "apuracao":
      return `Acabou o prazo. E aí, turma: “${about}”`;
    case "votacao":
      return `Confusão no pregão! A turma tem ${slow ? "um dia" : "30 segundos"} para decidir.`;
    case "resultado":
      return `Fechou em ${SIDE[e.side!]}! “${about}”`;
    case "anulado":
      return "Saiu do ar. Todo mundo recebeu de volta.";
    case "proxima":
      return pickBy(["Quem ganha a próxima? Façam suas apostas!", "Mercado aquecido: quem leva a próxima partida?"], e.n);
    case "placar":
      return pickBy(["Placar fechado. O pregão já fez as contas da partida.", "Acabou a partida: tem gente rica e gente triste."], e.n);
    case "vale-pedido":
      return `${name ?? "Alguém"} quebrou e pediu o Vale-Resenha.`;
    case "vale-pago":
      return `${name ?? "Alguém"} pagou o mico e voltou ao pregão!`;
  }
}

/**
 * Manchete para o telão. No meio de um jogo, o resultado só é anunciado: a queda da gangorra é o
 * grande momento e fica guardada para depois, no telão e nos celulares.
 */
export function liveHeadline(e: BolsaEvent, p: HeadlineInfo | null, name: string | null, playing: boolean): string {
  if (e.kind === "resultado" && playing) return `Saiu resultado: “${inner(p?.text ?? "")}” A gangorra cai depois do jogo.`;
  return headline(e, p, name);
}

/** Para o letreiro não parar quando nada acontece. */
export function filler(p: HeadlineInfo | null, n: number): string {
  if (!p) return pickBy(QUIET, n);
  if (p.who && n % 2 === 0) return fillTemplate(pickBy(ABOUT, n / 2), p.who);
  return `“${inner(p.text)}”: ${Math.round(chanceOf(p.d))}% acham que vai.`;
}
