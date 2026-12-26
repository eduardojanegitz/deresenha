import type { CompleteState } from "@/engine/complete";
import type { Checked } from "@/engine/conferencia";
import type { Accessory, PieceKind, Player } from "@/engine/core";
import type { DesenhaState } from "@/engine/desenha";
import { pointCount, type Stroke } from "@/engine/draw";
import type { MissionEvent } from "@/engine/missoes";
import type { DicionarioState } from "@/engine/dicionario";
import { provavelTally, type ProvavelState } from "@/engine/provavel";
import type { StopState } from "@/engine/stop";
import type { TelefoneState } from "@/engine/telefone";

/**
 * Momentos para o Filme da noite. O estado de uma partida some quando a sala volta ao lobby;
 * aqui fica guardado só o que rende cena, e só depois de já ter sido revelado para a turma.
 */
export interface FilmPerson {
  name: string;
  piece: PieceKind;
  accessory?: Accessory | null;
}
type Base = { at: number; who: FilmPerson };
export type FilmMoment =
  /** `solved` e `guess` contam como foi: ninguém acertou, e um dos chutes errados. */
  | (Base & { kind: "drawing"; word: string; strokes: Stroke[]; solved: number; guess: string | null })
  | (Base & { kind: "phone"; from: string; to: string; strokes: Stroke[] })
  | (Base & { kind: "quote"; prompt: string; text: string; votes: number })
  /** Resposta que fez sucesso num jogo de escrever: `prompt` é a pergunta e `foot`, o porquê de estar no filme. */
  | (Base & { kind: "answer"; tag: string; prompt: string; text: string; foot: string; worth: number })
  | (Base & { kind: "title"; text: string; votes: number })
  | (Base & { kind: "mission"; text: string; caughtBy: string | null });

/** Quantos momentos de cada tipo a sala guarda: os desenhos pesam, então são poucos. */
const KEEP: Record<FilmMoment["kind"], number> = { drawing: 3, phone: 2, quote: 4, answer: 4, title: 4, mission: 6 };
const MAX_NUMBERS = 1600;

/** Menos pontos no mesmo desenho: some detalhe que ninguém vê num vídeo de poucos segundos. */
export function thinStrokes(strokes: readonly Stroke[], max = MAX_NUMBERS): Stroke[] {
  const step = Math.ceil(pointCount(strokes) / max);
  if (step <= 1) return [...strokes];
  return strokes.map((s) => {
    const n = s.p.length / 2;
    const p: number[] = [];
    for (let i = 0; i < n; i++) if (i % step === 0 || i === n - 1) p.push(s.p[i * 2]!, s.p[i * 2 + 1]!);
    return { ...s, p };
  });
}

const person = (players: readonly Player[], id: string): FilmPerson => {
  const p = players.find((x) => x.id === id);
  return { name: p?.name ?? "Alguém", piece: p?.piece ?? "bolota", accessory: p?.accessory ?? null };
};

/** Quanto o momento merece ficar quando a sala já tem muitos do mesmo tipo. */
function worth(m: FilmMoment): number {
  if (m.kind === "drawing") return (m.solved === 0 ? 10 : 0) + (m.guess ? 5 : 0) - m.solved;
  if (m.kind === "quote" || m.kind === "title") return m.votes;
  if (m.kind === "answer") return m.worth;
  if (m.kind === "mission") return m.caughtBy ? 1 : 2;
  return 0;
}

export function addMoments(list: readonly FilmMoment[], fresh: readonly FilmMoment[]): FilmMoment[] {
  let out = [...list, ...fresh];
  for (const kind of new Set(fresh.map((m) => m.kind))) {
    const same = out.filter((m) => m.kind === kind);
    // Empate no valor: fica o mais recente.
    const keep = new Set(same.sort((a, b) => worth(b) - worth(a) || b.at - a.at).slice(0, KEEP[kind]));
    out = out.filter((m) => m.kind !== kind || keep.has(m));
  }
  return out;
}

const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

type Match = { game: string; state: unknown } | null;
const phaseOf = (m: Match) => (m?.state as { phase?: string } | undefined)?.phase;

/** O que acabou de ser revelado entre um estado e o seguinte. */
export function momentsBetween(prev: Match, next: Match, at: number): FilmMoment[] {
  if (!next || phaseOf(prev) === phaseOf(next)) return [];
  const phase = phaseOf(next);
  if (next.game === "desenha" && phase === "reveal") {
    const s = next.state as DesenhaState;
    if (!s.word || s.strokes.length === 0) return [];
    const wrong = s.feed.filter((f) => !f.ok && f.text);
    return [{ kind: "drawing", at, who: person(s.players, s.drawerId), word: s.word, strokes: thinStrokes(s.strokes), solved: s.solved.length, guess: wrong.at(-1)?.text ?? null }];
  }
  if (next.game === "complete" && phase === "reveal") {
    const s = next.state as CompleteState;
    const tally = provavelTally(s.votes);
    const best = [...s.ballot].sort((a, b) => (tally[b.id] ?? 0) - (tally[a.id] ?? 0))[0];
    return best && tally[best.id] ? [{ kind: "quote", at, who: person(s.players, best.author), prompt: s.prompt.text, text: best.text, votes: tally[best.id]! }] : [];
  }
  if (next.game === "stop" && phase === "score") {
    // A mais aplaudida da letra que acabou de fechar.
    const s = next.state as StopState;
    const best = s.top?.find((t) => t.letter === s.letter);
    return best ? [{ kind: "answer", at, who: person(s.players, best.by), tag: `Stop com ${best.letter}`, prompt: best.category, text: best.text, foot: count(best.claps, "aplauso", "aplausos"), worth: best.claps }] : [];
  }
  if ((next.game === "quem-disse" || next.game === "pensa") && phaseOf(prev) === "reveal") {
    // A mais aplaudida da rodada que acabou de passar.
    const s = next.state as Checked & { players: Player[] };
    const round = (prev!.state as { round: number }).round;
    const best = s.top?.find((t) => t.round === round);
    return best ? [{ kind: "answer", at, who: person(s.players, best.by[0]!), tag: next.game === "pensa" ? "Pensou igual" : "Quem disse isso?", prompt: best.prompt, text: best.text, foot: count(best.claps, "aplauso", "aplausos"), worth: best.claps }] : [];
  }
  if (next.game === "dicionario" && phase === "reveal") {
    // A invenção que mais enganou.
    const s = next.state as DicionarioState;
    const tally = provavelTally(s.votes);
    const best = s.options.filter((o) => o.author && tally[o.id]).sort((a, b) => tally[b.id]! - tally[a.id]!)[0];
    return best ? [{ kind: "answer", at, who: person(s.players, best.author!), tag: "Dicionário maluco", prompt: `O que é ${s.word.word}?`, text: best.text, foot: `enganou ${count(tally[best.id]!, "pessoa", "pessoas")}`, worth: tally[best.id]! }] : [];
  }
  if (next.game === "provavel" && phase === "reveal") {
    const s = next.state as ProvavelState;
    const id = s.winners[0];
    return id ? [{ kind: "title", at, who: person(s.players, id), text: s.prompt.text, votes: provavelTally(s.votes)[id] ?? 0 }] : [];
  }
  if (next.game === "telefone" && phase === "end") {
    const s = next.state as TelefoneState;
    return s.chains
      .flatMap((c): (FilmMoment & { kind: "phone" })[] => {
        const texts = c.items.filter((i) => i.kind === "text" && i.text !== "(passou a vez)") as { by: string; text: string }[];
        const drawings = c.items.filter((i) => i.kind === "drawing" && i.strokes.length > 0) as { by: string; strokes: Stroke[] }[];
        const [from, to] = [texts[0], texts.at(-1)];
        const d = drawings.sort((a, b) => pointCount(b.strokes) - pointCount(a.strokes))[0];
        if (!from || !to || from === to || !d) return [];
        return [{ kind: "phone", at, who: person(s.players, d.by), from: from.text, to: to.text, strokes: thinStrokes(d.strokes) }];
      })
      .sort((a, b) => sameWords(a) - sameWords(b))
      .slice(0, KEEP.phone);
  }
  return [];
}

/** Parte das palavras do começo que sobreviveu até o fim: quanto menos, mais engraçado. */
function sameWords(m: { from: string; to: string }): number {
  const words = (t: string) => t.toLowerCase().split(/\s+/);
  const end = new Set(words(m.to));
  const start = words(m.from);
  return start.filter((w) => end.has(w)).length / start.length;
}

/** Missões cumpridas ou descobertas (as anuladas pela turma ficam fora). */
export function missionMoments(feed: readonly MissionEvent[], who: (id: string) => FilmPerson | null): FilmMoment[] {
  return feed.flatMap((e): FilmMoment[] => {
    const p = who(e.kind === "caught" ? e.target! : e.by);
    if (!p || !e.text || e.void || e.kind === "wrong") return [];
    return [{ kind: "mission", at: e.at, who: p, text: e.text, caughtBy: e.kind === "caught" ? (who(e.by)?.name ?? "Alguém") : null }];
  });
}
