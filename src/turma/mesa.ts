import { TURMA_ABOUT, TURMA_GENERAL } from "@/content/bolsa";
import { BOLSA_MIN } from "@/engine/bolsa";
import type { BolsaMesa, Quem } from "@/games/bolsa/mesa";
import type { Turma, TurmaScreenView } from "./client";
import { checkPrazo, dateLimits, dateToPrazo, nextMonthName, prazosDaTurma } from "./prazos";

/** `crown` falso: ainda falta ver o pódio, e a coroa contaria quem ganhou. */
export const whoInTurma = (view: TurmaScreenView, crown: boolean): Quem => (conta) => {
  const p = view.people.find((x) => x.id === conta);
  return p && { name: p.nickname, piece: p.piece, accessory: crown && view.crowned.includes(p.id) ? "coroa" : p.accessory };
};
export const missingPeople = (view: TurmaScreenView) => Math.max(0, BOLSA_MIN - view.people.length);

/** O mesmo pregão da sala, montado com a turma. */
export function mesaDaTurma(view: TurmaScreenView, turma: Turma, who: Quem): BolsaMesa {
  const now = turma.serverNow();
  const { betsEnd, key } = view.season;
  const prazos = prazosDaTurma(now, betsEnd);
  const missing = missingPeople(view);
  return {
    b: { ...view.bolsa, me: view.me },
    who,
    serverNow: turma.serverNow,
    pending: turma.pending,
    error: turma.error,
    act: (action, opts) => turma.act({ type: "bolsa", action }, opts),
    slow: true,
    novo: {
      blocked:
        missing > 0
          ? `${missing === 1 ? "Falta 1 pessoa" : `Faltam ${missing} pessoas`} para abrir o pregão.`
          : prazos.length === 0
            ? `A temporada está fechando as contas. Palpite novo, só em ${nextMonthName(key)}.`
            : null,
      alvos: view.people.filter((p) => p.id !== view.me).map((p) => ({ id: p.id, name: p.nickname, piece: p.piece })),
      absent: false,
      about: TURMA_ABOUT,
      general: TURMA_GENERAL,
      prazos,
      prazo: (prazos.find((p) => p.id === "amanha") ?? prazos[0])?.id ?? "",
      custom: { label: "Escolher o dia", aria: "Último dia para apostar", type: "date", missing: "Escolha o último dia para apostar.", ...dateLimits(now, betsEnd), at: (value) => dateToPrazo(value, betsEnd) },
      check: (at, t) => checkPrazo(at, t, betsEnd),
      send: ({ text, closesAt, alvo }, opts) => turma.act({ type: "bolsa", action: { type: "create", text, closesAt, target: alvo && "id" in alvo ? { conta: alvo.id } : null } }, opts),
    },
  };
}
