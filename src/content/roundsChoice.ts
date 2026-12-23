/** Rodadas valendo agora: a escolha da pessoa, senão o padrão do painel (que chega depois), senão o do jogo. */
export function activeRounds(initial: number, panel: number | undefined, choice: number | null): number {
  return choice ?? panel ?? initial;
}
