import { shuffle, type Rng } from "@/engine/core";
import type { ExtraConfig } from "./extra";
import type { RoomGame, RoomState } from "./room";

/**
 * Noite no automático: quem comanda diz o clima e quanto tempo a turma tem, e a sala emenda
 * um jogo no outro até a grande final. Aqui fica só o planejamento (puro): que jogos entram,
 * em que ordem, com que tamanho e com que temas. Quem troca de fase é a sala (./room.ts).
 */
export const AUTO_MOODS = ["familia", "amigos", "casal", "ousado"] as const;
export type AutoMood = (typeof AUTO_MOODS)[number];
export const AUTO_MINUTES = [30, 60, 90, 120, 180];

/** Tempo na tela do próximo jogo, no resultado, e no resultado com prenda para pagar. */
export const INTRO_MS = 20_000;
export const RESULT_MS = 25_000;
export const PENALTY_MS = 45_000;
/** Prazo vencido há mais que isto: ninguém estava olhando, então a contagem recomeça. */
export const STALE_MS = 60_000;

export interface AutoStep {
  game: RoomGame;
  /** Duração estimada para a turma de agora. */
  minutes: number;
  final: boolean;
}

export interface AutoNight {
  mood: AutoMood;
  minutes: number;
  steps: AutoStep[];
  i: number;
  /** review: quem comanda confere a sequência; over: acabou e o lobby mostra quem ganhou. */
  stage: "review" | "intro" | "play" | "result" | "over";
  /** Quando a sala segue sozinha (epoch ms). Nulo = parada, esperando alguém. */
  nextAt: number | null;
  /** Hora combinada para acabar; só existe depois que a noite começa. */
  endsAt: number | null;
  /** O que estava escolhido no lobby, para devolver no fim. */
  before?: Pick<RoomState, "game" | "config" | "themes">;
}

export type AutoAction =
  | { type: "plan"; mood: AutoMood; minutes: number }
  | { type: "go" }
  | { type: "hold"; on: boolean }
  | { type: "skip" }
  | { type: "swap"; index: number }
  | { type: "finale" }
  | { type: "stop" }
  /** Qualquer celular avisa que o prazo passou; o servidor confere a hora. */
  | { type: "tick" };

type Kind = "papo" | "saber" | "escrita" | "voz" | "desenho";
interface Entry {
  kind: Kind;
  min: number;
  moods: AutoMood[];
  /** Bom para quebrar o gelo. */
  opener?: boolean;
  /** Placar que decide: serve de grande final. */
  finale?: boolean;
  /** Rodadas para `n` pessoas (quando o jogo tem) e minutos estimados. */
  size(n: number): { rounds?: number; minutes: number };
}
const ALL: AutoMood[] = [...AUTO_MOODS];
const fixed = (rounds: number, minutes: number) => () => ({ rounds, minutes });

/**
 * Só jogos que qualquer turma entende em 20 segundos. Ficam de fora os que pedem gosto
 * específico, equipamento ou uma partida longa: Truco, futebol, guitarra, DJ e Quem Sou Eu?.
 */
export const AUTO_CATALOG: Partial<Record<RoomGame, Entry>> = {
  provavel: { kind: "papo", min: 3, moods: ["familia", "amigos", "ousado"], opener: true, size: fixed(8, 6) },
  "eu-nunca": { kind: "papo", min: 2, moods: ["amigos", "casal", "ousado"], opener: true, size: fixed(10, 5) },
  "voce-prefere": { kind: "papo", min: 2, moods: ["familia", "amigos", "casal"], opener: true, size: fixed(6, 4) },
  concordo: { kind: "papo", min: 3, moods: ["familia", "amigos", "ousado"], opener: true, size: fixed(8, 6) },
  termometro: { kind: "papo", min: 3, moods: ["familia", "amigos", "ousado"], size: fixed(8, 7) },
  sexo: { kind: "papo", min: 2, moods: ["amigos", "casal", "ousado"], opener: true, size: fixed(10, 5) },
  quiz: { kind: "saber", min: 2, moods: ALL, opener: true, finale: true, size: fixed(10, 6) },
  limite: { kind: "saber", min: 2, moods: ALL, finale: true, size: fixed(8, 7) },
  fakefato: { kind: "saber", min: 2, moods: ALL, finale: true, size: fixed(10, 6) },
  emoji: { kind: "saber", min: 2, moods: ALL, finale: true, size: fixed(8, 6) },
  respostas: { kind: "saber", min: 2, moods: ["familia", "amigos", "casal"], size: fixed(6, 9) },
  complete: { kind: "escrita", min: 3, moods: ["familia", "amigos", "ousado"], size: fixed(5, 8) },
  "quem-disse": { kind: "escrita", min: 3, moods: ["familia", "amigos", "ousado"], size: fixed(4, 8) },
  dicionario: { kind: "escrita", min: 3, moods: ["familia", "amigos"], size: fixed(5, 9) },
  pensa: { kind: "escrita", min: 3, moods: ["familia", "amigos"], size: fixed(8, 7) },
  stop: { kind: "escrita", min: 2, moods: ALL, size: fixed(3, 9) },
  digita: { kind: "escrita", min: 2, moods: ["familia", "amigos", "casal"], size: fixed(3, 4) },
  bomba: { kind: "voz", min: 3, moods: ["familia", "amigos"], size: fixed(5, 5) },
  tabu: { kind: "voz", min: 3, moods: ["familia", "amigos"], size: (n) => ({ rounds: 1, minutes: Math.ceil(n * 1.4) }) },
  nota: { kind: "voz", min: 3, moods: ["familia", "amigos", "ousado"], size: fixed(5, 8) },
  infiltrado: { kind: "voz", min: 4, moods: ["familia", "amigos"], size: (n) => ({ rounds: 2, minutes: 5 + Math.ceil(n / 2) }) },
  mentira: { kind: "voz", min: 3, moods: ["amigos", "ousado"], size: (n) => ({ rounds: 1, minutes: n * 2 }) },
  verdade: { kind: "voz", min: 2, moods: ["amigos", "casal", "ousado"], size: (n) => ({ rounds: n <= 4 ? 2 : 1, minutes: Math.ceil(n * (n <= 4 ? 2 : 1) * 1.3) }) },
  desenha: { kind: "desenho", min: 2, moods: ALL, size: (n) => ({ rounds: n <= 3 ? 2 : 1, minutes: Math.ceil(n * (n <= 3 ? 2 : 1) * 1.5) }) },
  telefone: { kind: "desenho", min: 3, moods: ["familia", "amigos", "ousado"], size: (n) => ({ minutes: Math.ceil(Math.min(n, 8) * 1.2 + n * 0.6) }) },
};

/** Temas que não entram na noite em família, mesmo que estejam marcados na sala. */
const NOT_FAMILY = ["role", "amor", "confissoes", "relacionamentos", "vd-ousado"];
/** Temas que têm a ver com o clima; o jogo que não tiver nenhum usa os que já estavam marcados. */
const PREFER: Partial<Record<AutoMood, string[]>> = {
  casal: ["amor", "relacionamentos", "confissoes", "micos", "viagem", "cotidiano", "comida", "vd-leve"],
  ousado: ["amor", "relacionamentos", "confissoes", "role", "micos", "vd-leve", "vd-ousado"],
};

export function themesForMood(mood: AutoMood, chosen: readonly string[], all: readonly string[]): string[] {
  // Pacotes da turma foram escolhidos a dedo: ficam sempre.
  const mine = chosen.filter((t) => t.startsWith("meu-"));
  const ok = (list: readonly string[]) => list.filter((t) => !t.startsWith("meu-") && (mood !== "familia" || !NOT_FAMILY.includes(t)));
  // No Ousado vale também o que começa desligado (a carta Ousado do Verdade ou desafio).
  const wanted = (mood === "ousado" ? all : ok(chosen)).filter((t) => PREFER[mood]?.includes(t));
  const base = wanted.length > 0 ? wanted : ok(chosen).length > 0 ? ok(chosen) : ok(all);
  return [...new Set([...mine, ...base])];
}

/** Só as rodadas mudam; tempo, pontuação e modo continuam como quem comanda deixou. */
export function roundsPatch(game: RoomGame, n: number, final: boolean): { rounds?: number; extra: ExtraConfig } {
  const rounds = AUTO_CATALOG[game]?.size(n).rounds;
  return { rounds: rounds && final && game === "quiz" ? 12 : rounds, extra: rounds ? { rounds } : {} };
}

const fits = (g: RoomGame, mood: AutoMood, n: number) => {
  const e = AUTO_CATALOG[g];
  return !!e && e.moods.includes(mood) && n >= e.min;
};
const step = (game: RoomGame, n: number, final = false): AutoStep => ({ game, minutes: AUTO_CATALOG[game]!.size(n).minutes, final });

/** Um jogo que ainda não está na noite; de preferência, de um tipo diferente dos vizinhos. */
export function pickGame(mood: AutoMood, n: number, used: readonly RoomGame[], rng: Rng, o: { near?: (RoomGame | undefined)[]; opener?: boolean; finale?: boolean; maxMinutes?: number } = {}): AutoStep | null {
  const all = shuffle(rng, (Object.keys(AUTO_CATALOG) as RoomGame[]).filter((g) => fits(g, mood, n) && !used.includes(g)));
  const kinds = (o.near ?? []).map((g) => g && AUTO_CATALOG[g]?.kind);
  const list = all.filter((g) => (!o.finale || AUTO_CATALOG[g]!.finale) && (!o.maxMinutes || step(g, n).minutes <= o.maxMinutes));
  const best = list.find((g) => (!o.opener || AUTO_CATALOG[g]!.opener) && !kinds.includes(AUTO_CATALOG[g]!.kind)) ?? list[0];
  return best ? step(best, n, !!o.finale) : null;
}

/** Entre um jogo e outro: resultado, prenda e a tela do próximo. */
const GAP_MIN = 1.5;
const cost = (steps: readonly AutoStep[]) => steps.reduce((t, x) => t + x.minutes + GAP_MIN, 0);

export function planNight(mood: AutoMood, minutes: number, n: number, rng: Rng): AutoStep[] {
  const final = pickGame(mood, n, [], rng, { finale: true });
  if (!final) return [];
  const steps: AutoStep[] = [];
  for (;;) {
    const room = minutes - cost([...steps, final]) - GAP_MIN;
    const next = pickGame(mood, n, [...steps.map((x) => x.game), final.game], rng, { opener: steps.length === 0, near: [steps.at(-1)?.game], maxMinutes: Math.max(room, steps.length === 0 ? 99 : 1) });
    if (!next || (steps.length > 0 && room < 4)) break;
    steps.push(next);
  }
  return [...steps, final];
}

/**
 * Acerta o que falta antes de cada jogo: troca o que não serve mais para a turma de agora,
 * corta do meio se a noite atrasou e põe mais um se sobrou tempo. A final nunca sai.
 */
export function refit(a: AutoNight, n: number, now: number, rng: Rng): AutoStep[] {
  const done = a.steps.slice(0, a.i + 1);
  const left = a.endsAt === null ? Infinity : (a.endsAt - now) / 60_000;
  let rest: AutoStep[] = [];
  const planned = a.steps.map((x) => x.game);
  for (const x of a.steps.slice(a.i + 1)) {
    const same = n >= (AUTO_CATALOG[x.game]?.min ?? 99) ? step(x.game, n, x.final) : pickGame(a.mood, n, [...planned, ...rest.map((y) => y.game)], rng, { finale: x.final });
    if (same) rest.push(same);
  }
  while (rest.length > 1 && cost(rest) > left + 4) rest = rest.slice(1);
  if (rest.length === 1 && Number.isFinite(left)) {
    const extra = pickGame(a.mood, n, [...planned, ...rest.map((x) => x.game)], rng, { near: [done.at(-1)?.game], maxMinutes: left - cost(rest) - GAP_MIN });
    if (extra && left - cost(rest) >= 6) rest = [extra, ...rest];
  }
  return [...done, ...rest];
}
