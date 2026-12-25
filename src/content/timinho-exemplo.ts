import type { Baralho, Figurinha } from "@/engine/timinho-baralho";
import type { AcessorioId, PoderId } from "./timinho";

/**
 * Baralho de exemplo: uma turma inventada, para jogar sem criar nada. Também é a régua do humor:
 * a graça é o que a pessoa FEZ, nunca corpo, saúde, dinheiro, traição ou sexo (o teste cobra).
 */
const AMIGOS: Baralho["amigos"] = [
  { id: "leo", name: "Léo", piece: "bolota" },
  { id: "bia", name: "Bia", piece: "estrela" },
  { id: "tonho", name: "Tonho", piece: "tijolo" },
  { id: "carol", name: "Carol", piece: "capsula" },
  { id: "juninho", name: "Juninho", piece: "pino" },
  { id: "nanda", name: "Nanda", piece: "meialua" },
  { id: "rafa", name: "Rafa", piece: "bolota", cor: "capsula" },
  { id: "dede", name: "Dedé", piece: "tijolo", cor: "pino" },
];

const EPOCAS: Baralho["epocas"] = [
  { id: "escola", label: "Escola" },
  { id: "churrasco", label: "Churrasco de 2022" },
  { id: "emprego", label: "Primeiro emprego" },
  { id: "hoje", label: "Hoje" },
];

/** `controles`: chute, marcação e fôlego, de 0 a 10. A frase completa "Lá vem Fulano, que ...". */
const f = (amigo: string, epoca: string, apelido: string, frase: string, poder: PoderId, nota: number, controles: [number, number, number], acessorios: AcessorioId[] = []): Figurinha => ({
  id: `ex-${amigo}-${epoca}`,
  amigo,
  epoca,
  apelido,
  frase,
  poder,
  nota,
  controles: { chute: controles[0], marcacao: controles[1], folego: controles[2] },
  acessorios,
});

const FIGURINHAS: Figurinha[] = [
  f("leo", "escola", "representante de sala", "prometeu churrasco na campanha e entregou uma rifa", "juiz", 6.1, [4, 7, 5], ["gravata"]),
  f("bia", "escola", "da última carteira", "dormiu na prova e tirou a maior nota", "fominha", 7.0, [9, 3, 4], ["olheira"]),
  f("tonho", "escola", "goleiro do recreio", "defendeu tudo, menos o próprio lanche", "nunca", 7.2, [1, 9, 5]),
  f("carol", "escola", "do trabalho em grupo", "fez tudo sozinha e ainda botou o nome dos seis", "nunca", 9.1, [6, 8, 9]),
  f("juninho", "escola", "transferido", "chegou em agosto e em setembro já era o assunto", "atrasado", 5.2, [7, 3, 6]),
  f("dede", "escola", "fugindo da quadra", "entregou bilhete da mãe com a própria letra", "some", 3.4, [3, 5, 1]),

  f("leo", "churrasco", "da churrasqueira", "disse “tá quase” às duas e serviu às seis", "atrasado", 8.2, [5, 8, 6], ["avental"]),
  f("nanda", "churrasco", "da caixinha de som", "tocou a mesma música nove vezes e aplaudiu todas", "caixa", 7.8, [6, 4, 9], ["fone"]),
  f("rafa", "churrasco", "só uma passadinha", "foi o último a ir embora e levou o pote errado", "final", 9.4, [8, 4, 10], ["escuros"]),
  f("tonho", "churrasco", "do pão de alho", "escondeu cinco e negou de boca cheia", "juiz", 6.7, [3, 9, 3], ["avental"]),
  f("dede", "churrasco", "na piscina", "pulou de roupa e só depois perguntou do celular", "area", 5.8, [8, 2, 5], ["escuros"]),
  f("bia", "churrasco", "da maionese", "defendeu a receita como se fosse pênalti", "fominha", 4.6, [6, 7, 3], ["avental"]),

  f("carol", "emprego", "estagiária", "chegou antes do porteiro e saiu depois da faxina", "nunca", 7.5, [4, 7, 10], ["gravata"]),
  f("juninho", "emprego", "do crachá novo", "usou o crachá até no aniversário da avó", "final", 6.4, [6, 5, 6], ["gravata"]),
  f("rafa", "emprego", "em reunião", "falou doze minutos com o microfone desligado", "juiz", 5.5, [5, 5, 7], ["fone", "gravata"]),
  f("nanda", "emprego", "de home office", "abriu a câmera de camisa social e pantufa", "some", 6.9, [7, 6, 2], ["fone"]),
  f("dede", "emprego", "do cafezinho", "passou café para vinte e esqueceu o pó", "area", 4.1, [4, 4, 6], ["avental"]),
  f("leo", "emprego", "sem dormir", "deu bom dia para a geladeira e esperou resposta", "some", 3.8, [5, 3, 1], ["olheira"]),

  f("bia", "hoje", "chegando em cinco minutos", "mandou “tô na esquina” ainda escolhendo a meia", "atrasado", 6.6, [8, 4, 5], ["escuros"]),
  f("tonho", "hoje", "do áudio de seis minutos", "contou a história inteira e terminou com “enfim”", "fominha", 5.0, [6, 6, 8], ["fone"]),
  f("carol", "hoje", "da planilha", "fez três abas para escolher o sabor da pizza", "caixa", 7.6, [3, 8, 6], ["gravata"]),
  f("nanda", "hoje", "da saideira", "se despediu quatro vezes e pediu mais uma porção", "final", 8.0, [7, 5, 9]),
  f("juninho", "hoje", "dono da bola", "leva a bola, os coletes e a reclamação", "area", 4.4, [9, 2, 4]),
  f("rafa", "hoje", "da carona", "sentou no banco de trás e assumiu a música", "caixa", 5.9, [5, 6, 5], ["fone"]),
];

export const TIMINHO_EXEMPLO: Baralho = { amigos: AMIGOS, epocas: EPOCAS, figurinhas: FIGURINHAS };
