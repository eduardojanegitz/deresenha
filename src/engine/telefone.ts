import { assertRule, shuffle, type Player, type Rng } from "./core";
import { pointCount, type Stroke, MAX_POINTS_PER_DRAWING } from "./draw";

/**
 * Telefone sem fio desenhado: cada um escreve uma frase. Ela passa para o próximo, que
 * desenha; o seguinte vê só o desenho e descreve; e assim por diante. No fim, a turma vê
 * cada sequência do começo ao fim, da frase original ao absurdo.
 */
export const TELEFONE_MIN = 3;
export const TELEFONE_MAX_STEPS = 8;
export const TELEFONE_TEXT_MAX = 80;

export type ChainItem = { by: string; kind: "text"; text: string } | { by: string; kind: "drawing"; strokes: Stroke[] };

export interface TelefoneState {
  game: "telefone";
  players: Player[];
  /** Ordem da roda: na etapa k, a pessoa i trabalha na sequência (i - k) da roda. */
  order: string[];
  steps: number;
  step: number;
  phase: "play" | "show" | "end";
  chains: { owner: string; items: ChainItem[] }[];
  /** Quem já entregou a etapa atual. */
  submitted: string[];
  /** Ponteiro da apresentação: sequência e quantos itens dela já apareceram. */
  show: { chain: number; item: number };
}

export type TelefoneAction =
  | { type: "submit"; playerId: string; text?: string; strokes?: Stroke[] }
  | { type: "skip-missing" }
  | { type: "show-next" };

export const kindAt = (step: number): ChainItem["kind"] => (step % 2 === 0 ? "text" : "drawing");
const mod = (a: number, n: number) => ((a % n) + n) % n;
export const chainFor = (s: Pick<TelefoneState, "order">, playerId: string, step: number) => mod(s.order.indexOf(playerId) - step, s.order.length);

export function createTelefone(players: Player[], rng: Rng): TelefoneState {
  assertRule(players.length >= TELEFONE_MIN, "players", `Precisa de pelo menos ${TELEFONE_MIN} pessoas.`);
  const order = shuffle(rng, players.map((p) => p.id));
  return {
    game: "telefone",
    players,
    order,
    steps: Math.min(players.length, TELEFONE_MAX_STEPS),
    step: 0,
    phase: "play",
    chains: order.map((owner) => ({ owner, items: [] })),
    submitted: [],
    show: { chain: 0, item: 1 },
  };
}

function put(s: TelefoneState, playerId: string, item: ChainItem): TelefoneState {
  const idx = chainFor(s, playerId, s.step);
  const chains = s.chains.map((c, i) => (i === idx ? { ...c, items: [...c.items.slice(0, s.step), item] } : c));
  const submitted = s.submitted.includes(playerId) ? s.submitted : [...s.submitted, playerId];
  return { ...s, chains, submitted };
}

/** Quando todo mundo entregou, passa para a próxima etapa ou para a apresentação. */
function maybeAdvance(s: TelefoneState): TelefoneState {
  if (s.submitted.length < s.order.length) return s;
  if (s.step + 1 >= s.steps) return { ...s, phase: "show", submitted: [], show: { chain: 0, item: 1 } };
  return { ...s, step: s.step + 1, submitted: [] };
}

export function reduceTelefone(s: TelefoneState, a: TelefoneAction): TelefoneState {
  switch (a.type) {
    case "submit": {
      assertRule(s.phase === "play", "phase", "As etapas já acabaram.");
      assertRule(s.order.includes(a.playerId), "forbidden", "Você não está nesta partida.");
      const kind = kindAt(s.step);
      if (kind === "text") {
        const text = (a.text ?? "").trim().replace(/\s+/g, " ");
        assertRule(text.length >= 1, "empty", "Escreva alguma coisa.");
        assertRule(text.length <= TELEFONE_TEXT_MAX, "long", `Use até ${TELEFONE_TEXT_MAX} letras.`);
        return maybeAdvance(put(s, a.playerId, { by: a.playerId, kind, text }));
      }
      const strokes = a.strokes ?? [];
      assertRule(strokes.length > 0, "empty", "Desenhe alguma coisa antes de mandar.");
      assertRule(pointCount(strokes) <= MAX_POINTS_PER_DRAWING, "full", "O desenho ficou grande demais.");
      return maybeAdvance(put(s, a.playerId, { by: a.playerId, kind, strokes }));
    }
    case "skip-missing": {
      assertRule(s.phase === "play", "phase", "As etapas já acabaram.");
      let next = s;
      for (const id of s.order.filter((x) => !s.submitted.includes(x))) {
        const kind = kindAt(s.step);
        next = put(next, id, kind === "text" ? { by: id, kind, text: "(passou a vez)" } : { by: id, kind, strokes: [] });
      }
      return maybeAdvance(next);
    }
    case "show-next": {
      assertRule(s.phase === "show", "phase", "Ainda não é hora de mostrar.");
      const chain = s.chains[s.show.chain]!;
      if (s.show.item < chain.items.length) return { ...s, show: { ...s.show, item: s.show.item + 1 } };
      if (s.show.chain + 1 < s.chains.length) return { ...s, show: { chain: s.show.chain + 1, item: 1 } };
      return { ...s, phase: "end" };
    }
  }
}

/** Quem ainda não entregou e está na sala. */
export const telefonePending = (s: TelefoneState, absent: Set<string>) => s.order.filter((id) => !s.submitted.includes(id) && !absent.has(id));

export function viewTelefoneFor(s: TelefoneState, viewerId: string) {
  const mine = s.order.includes(viewerId) ? chainFor(s, viewerId, s.step) : -1;
  const prompt = s.phase === "play" && s.step > 0 && mine >= 0 ? (s.chains[mine]!.items[s.step - 1] ?? null) : null;
  // Na apresentação, só o que já foi mostrado. No fim, tudo.
  const chains =
    s.phase === "end"
      ? s.chains
      : s.phase === "show"
        ? s.chains.slice(0, s.show.chain + 1).map((c, i) => (i < s.show.chain ? c : { ...c, items: c.items.slice(0, s.show.item) }))
        : [];
  return {
    game: "telefone" as const,
    phase: s.phase,
    players: s.players,
    order: s.order,
    step: s.step,
    steps: s.steps,
    task: s.phase === "play" ? { kind: kindAt(s.step), prompt } : null,
    submitted: s.submitted,
    iSubmitted: s.submitted.includes(viewerId),
    chains,
    show: s.show,
    chainLength: s.steps,
  };
}
export type TelefoneView = ReturnType<typeof viewTelefoneFor>;
