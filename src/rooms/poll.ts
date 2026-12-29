/**
 * De quanto em quanto tempo perguntar "mudou algo?". Cada pergunta acorda o banco, que cobra por
 * tempo acordado e só dorme depois de alguns minutos sem ninguém. Em jogo, é rápido; numa sala
 * parada ou numa aba esquecida, vai espaçando até parar.
 */
const MIN = 60_000;

export interface PollState {
  /** Tela à vista? */
  visible: boolean;
  /** Há quanto tempo a tela está escondida. */
  hiddenFor: number;
  /** Há quanto tempo nada muda na sala nem ninguém toca na tela. */
  idleFor: number;
  failures: number;
  /** O telão não tem quem toque nele para acordar: nunca para. */
  tv?: boolean;
}

/** Espera em ms, ou nulo para parar até a pessoa voltar para a tela ou tocar nela. */
export function pollDelay({ visible, hiddenFor, idleFor, failures, tv = false }: PollState): number | null {
  if (failures > 0) return failures > 8 ? 30_000 : Math.min(5_000, 1_000 * 2 ** failures);
  if (idleFor > 60 * MIN) return tv ? MIN : null;
  if (!visible && !tv) return hiddenFor < 5 * MIN ? 5_000 : idleFor < 20 * MIN ? 15_000 : null;
  if (idleFor > 10 * MIN) return 4_000;
  if (idleFor > 2 * MIN) return 1_500;
  return tv ? 900 : 700;
}
