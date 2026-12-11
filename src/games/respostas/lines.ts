/**
 * Falas do Respostas Sem Perguntas. Brincam com a situação, nunca com a pessoa.
 * `line()` sorteia sem repetir até a lista acabar (por aparelho, durante a partida).
 */
export const LINES = {
  miss: [
    "A confiança veio. A resposta, não.",
    "A teoria era boa. A realidade discordou.",
    "O VAR analisou e mandou seguir.",
    "Você desbloqueou uma pergunta que nem existia.",
    "A criatividade está em dia.",
    "Quase! (Não foi quase.)",
    "Bonita pergunta. Só não é essa.",
    "O detetive seguiu a pista errada.",
    "Errou com convicção, e isso tem valor.",
    "A pergunta riu de longe.",
  ],
  leak: ["Isso é a resposta! A gente quer a pergunta.", "Você respondeu a resposta. Inverte!", "Pergunta, detetive. Pergunta!"],
  fast: [
    "Alguém verifica se essa pessoa tem acesso ao gabarito.",
    "O cérebro está trabalhando em 5G.",
    "Temos um detetive infiltrado.",
    "Isso foi assustadoramente rápido.",
    "Leu a mente da carta.",
  ],
  hit: ["Na raça!", "Demorou, mas veio.", "Deu trabalho, mas a pergunta caiu.", "Leitura de jogo impecável.", "Matou a charada."],
  slow: ["O raciocínio está carregando...", "O cérebro entrou em horário de almoço.", "Consultando os universitários?", "Pensando alto demais?", "O relógio não tem paciência."],
  timeout: ["O tempo passou e levou a vez junto.", "O cérebro entrou em horário de almoço.", "Consultando os universitários?", "Sumiu na hora H."],
  pass: ["Passou a vez com estilo.", "Estratégia ou desespero? Só o tempo dirá.", "Melhor guardar o chute."],
  // O título dessa tela já é "A pergunta venceu. A humanidade perdeu."; estas são o complemento.
  nobody: ["Nem o Google saberia.", "Placar: carta 1, turma 0.", "Essa vai para o arquivo secreto.", "Ninguém leu a mente da carta desta vez.", "A carta saiu de cabeça erguida."],
  waiting: ["Vá montando seu palpite no rascunho.", "Olho nas tarjas: cada palavra conta.", "Pense na pergunta, não na resposta."],
};
export type LineKind = keyof typeof LINES;

const used = new Map<LineKind, number[]>();
export function line(kind: LineKind): string {
  const all = LINES[kind];
  let seen = used.get(kind) ?? [];
  if (seen.length >= all.length) seen = seen.slice(-1);
  const free = all.map((_, i) => i).filter((i) => !seen.includes(i));
  const i = free[Math.floor(Math.random() * free.length)] ?? 0;
  used.set(kind, [...seen, i]);
  return all[i]!;
}
