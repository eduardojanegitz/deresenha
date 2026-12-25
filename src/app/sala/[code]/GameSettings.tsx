"use client";

import { useEffect, useMemo, useState } from "react";
import { themeLabel } from "@/content/library";
import { sortLimiteThemes } from "@/content/limite";
import { sortMentiraThemes } from "@/content/mentira";
import { useGameContent } from "@/content/useGameContent";
import { customThemeId, loadSets, validateSet, type CustomSet } from "@/custom/customSets";
import { modeOf } from "@/engine/infiltrado";
import { MODE_INFO, ModePicker } from "@/games/infiltrado/InfiltradoGame";
import { EXTRA_THEMES, isExtraGame } from "@/rooms/extra";
import { customGameFor, type RoomView } from "@/rooms/room";
import { ChipGroup, Stepper, Toggle } from "@/ui/play";
import { EXTRA_UI } from "./ExtraRooms";
import type { Room } from "./RoomScreen";
import { StopFields } from "./StopRoom";
import { EpocasFields } from "./TiminhoRoom";

/** Ajustes do jogo escolhido no lobby (temas, rodadas, tempo) e o resumo deles em uma frase. */

export type GameSetup = ReturnType<typeof useGameSetup>;

/** Temas do jogo da vez: os oficiais, os pacotes da turma e quais estão marcados. */
export function useGameSetup(view: RoomView) {
  const amHost = view.me === view.hostId;
  const notaContent = useGameContent("nota");
  const infContent = useGameContent("infiltrado");
  const quizContent = useGameContent("quiz");
  const prefContent = useGameContent("voce-prefere");
  const limContent = useGameContent("limite");
  const menContent = useGameContent("mentira");
  const quemContent = useGameContent("quem-sou-eu");
  const allThemes = useMemo(() => {
    const ids = (kind: "secreta" | "avaliacao") => {
      const used = new Set(notaContent.challenges.filter((c) => c.kind === kind).map((c) => c.theme));
      return notaContent.themes.filter((t) => used.has(t.id)).map((t) => t.id);
    };
    // Temas da turma ficam no aparelho e não chegam ao servidor: em sala, só os oficiais.
    const official = (list: { id: string }[]) => list.map((t) => t.id).filter((id) => !id.startsWith("meu-"));
    return { secreta: official(ids("secreta").map((id) => ({ id }))), avaliacao: official(ids("avaliacao").map((id) => ({ id }))), infiltrado: official(infContent.themes), quiz: official(quizContent.themes), "voce-prefere": official(prefContent.themes), limite: sortLimiteThemes(official(limContent.themes)), mentira: sortMentiraThemes(official(menContent.themes)), "quem-sou-eu": official(quemContent.themes), ...EXTRA_THEMES };
  }, [notaContent.challenges, notaContent.themes, infContent.themes, quizContent.themes, prefContent.themes, limContent.themes, menContent.themes, quemContent.themes]);
  const nc = view.config.nota;
  // Pacotes da turma: os que já estão na sala e, para quem comanda, os do próprio celular.
  const customKind = customGameFor(view.game, nc.mode);
  const [localSets, setLocalSets] = useState<CustomSet[]>([]);
  useEffect(() => {
    const load = () => setLocalSets(loadSets());
    load();
    window.addEventListener("deresenha:temas", load);
    return () => window.removeEventListener("deresenha:temas", load);
  }, []);
  const mySets = amHost && customKind ? localSets.filter((x) => x.game === customKind && !validateSet(x)) : [];
  const roomCustom = view.customThemes.filter((c) => c.game === customKind);
  const customIds = customKind ? [...new Set([...roomCustom.map((c) => c.id), ...mySets.map((x) => customThemeId(x))])] : [];
  const customName = (id: string) => roomCustom.find((c) => c.id === id)?.name ?? mySets.find((x) => customThemeId(x) === id)?.name ?? id;
  const gameThemes = [...(view.game === "nota" ? allThemes[nc.mode] : allThemes[view.game]), ...customIds];
  const current = view.themes[view.game];
  const selected = current.filter((t) => gameThemes.includes(t));
  return { allThemes, gameThemes, current, selected, mySets, customName };
}

/** "6 perguntas, 15 s cada": o que está combinado para a partida, sem os temas. */
export function rulesSummary(view: RoomView): string {
  const { nota: nc, infiltrado: ic, quiz: qc, prefere: pc, limite: lc, mentira: mc, quem: qsc } = view.config;
  return view.game === "nota"
    ? `${nc.rounds} ${nc.rounds === 1 ? "rodada" : "rodadas"}${nc.mode === "secreta" && nc.timerSec ? `, ${nc.timerSec} s por etapa` : ""}`
    : view.game === "quiz"
      ? `${qc.questions} perguntas, ${qc.seconds} s cada${qc.speed ? ", rapidez conta pontos" : ""}`
      : view.game === "voce-prefere"
        ? `${pc.rounds} ${pc.rounds === 1 ? "dilema" : "dilemas"}${pc.scoreMajority ? ", ficar com a maioria pontua" : ""}`
      : isExtraGame(view.game)
        ? EXTRA_UI[view.game].summary(view.config.extra?.[view.game] ?? {})
      : view.game === "quem-sou-eu"
        ? qsc.source === "amigos"
          ? "a turma escreve os personagens, sem limite de tempo"
          : "o app sorteia os personagens, sem limite de tempo"
      : view.game === "mentira"
        ? `${mc.turns} ${mc.turns === 1 ? "história" : "histórias"} por pessoa`
      : view.game === "limite"
        ? `${lc.rounds} ${lc.rounds === 1 ? "pergunta" : "perguntas"}, quem chegar mais perto leva`
      : `${MODE_INFO[modeOf(ic)].label}, ${ic.rounds} ${ic.rounds === 1 ? "rodada" : "rodadas"}, ${ic.hintRounds} ${ic.hintRounds === 1 ? "volta" : "voltas"} de dicas`;
}

export function themesSummary(setup: GameSetup): string {
  const { selected, gameThemes, customName } = setup;
  if (gameThemes.length < 2 || selected.length === 0) return "";
  if (selected.length === gameThemes.length) return "Todos os temas";
  const names = selected.slice(0, 3).map((id) => (id.startsWith("meu-") ? customName(id) : themeLabel(id)));
  return `Temas: ${names.join(", ")}${selected.length > 3 ? ` e mais ${selected.length - 3}` : ""}`;
}

export function GameSettings({ view, room, setup }: { view: RoomView; room: Room; setup: GameSetup }) {
  const { allThemes, gameThemes, current, selected, mySets, customName } = setup;
  const { nota: nc, infiltrado: ic, quiz: qc, prefere: pc, limite: lc, mentira: mc, quem: qsc } = view.config;
  const copa = view.game === "timinho" && view.config.extra?.timinho?.modo === "copa";
  const opcoes = isExtraGame(view.game)
    ? EXTRA_UI[view.game].options?.map((o) => (
        <ChipGroup
          key={o.key}
          label={o.label}
          options={o.values}
          value={[String(view.config.extra?.[view.game as "truco"]?.[o.key] ?? o.values[0]!.value)]}
          onToggle={(v) => room.act({ type: "configure", extra: { [o.key]: v } }, { quiet: true })}
        />
      ))
    : null;
  return (
    <div className="grid gap-6">
      {view.game === "nota" && (
        <div className="grid gap-2.5">
          <span className="label" id="modo">
            Modo
          </span>
          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-labelledby="modo">
            {(
              [
                ["secreta", "Nota Secreta"],
                ["avaliacao", "Avaliação"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} role="radio" aria-checked={nc.mode === id} className="chip justify-center py-3.5 text-base" onClick={() => room.act({ type: "configure", config: { mode: id }, themes: [...new Set([...current, ...allThemes[id]])] })}>
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {view.game === "quem-sou-eu" && (
        <div className="grid gap-2.5">
          <span className="label" id="quem-fonte">
            Quem escolhe os personagens
          </span>
          <div className="grid gap-2" role="radiogroup" aria-labelledby="quem-fonte">
            {(
              [
                ["amigos", "A turma escreve", "Cada um escreve em segredo o personagem de outra pessoa sorteada. Vale famoso, desenho ou alguém que vocês conhecem."],
                ["app", "O app sorteia", "Personagens dos temas abaixo. Começa na hora."],
              ] as const
            ).map(([id, title, detail]) => (
              <button
                key={id}
                role="radio"
                aria-checked={qsc.source === id}
                onClick={() => room.act({ type: "configure", quem: { source: id } }, { quiet: true })}
                className={`grid gap-0.5 rounded-[20px] border-[2.5px] bg-[var(--card)] px-4 py-3 text-left ${qsc.source === id ? "border-[var(--color-tinta)] shadow-[inset_0_0_0_1.5px_var(--color-tinta)]" : "border-[var(--line)]"}`}
              >
                <b className="font-display text-lg font-extrabold">{title}</b>
                <span className="text-[14.5px] text-[var(--fg-2)]">{detail}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {!(isExtraGame(view.game) && EXTRA_UI[view.game].noThemes) && (
      <ChipGroup
        label={view.game === "quem-sou-eu" && qsc.source === "amigos" ? "Temas, se o app precisar sortear" : "Temas"}
        multi
        options={gameThemes.map((id) => ({ value: id, label: id.startsWith("meu-") ? `★ ${customName(id)}` : themeLabel(id) }))}
        value={selected}
        onToggle={async (id) => {
          const nextSel = current.includes(id) ? selected.filter((x) => x !== id) : [...selected, id];
          // Pacote do celular de quem comanda: sobe para a sala antes de entrar nos temas.
          const local = mySets.find((x) => customThemeId(x) === id);
          if (local && !current.includes(id)) {
            const ok = await room.act({ type: "upload-custom", set: { id: local.id, name: local.name, game: local.game, lines: local.lines } }, { quiet: true });
            if (!ok) return;
          }
          if (nextSel.length === 0) return;
          const others = current.filter((x) => !gameThemes.includes(x));
          room.act({ type: "configure", themes: [...others, ...nextSel] }, { quiet: true });
        }}
      />
      )}
      {isExtraGame(view.game) ? (
        <>
          {EXTRA_UI[view.game].presets && (
            <div className="grid gap-2.5">
              <span className="label" id="atalhos">
                Jeitos de jogar
              </span>
              <div className="grid grid-cols-2 gap-2" role="group" aria-labelledby="atalhos">
                {EXTRA_UI[view.game].presets!.map((p) => {
                  const cur = view.config.extra?.[view.game as "respostas"] ?? {};
                  const on = Object.entries(p.config).every(([k, v]) => String(cur[k]) === String(v));
                  return (
                    <button
                      key={p.label}
                      aria-pressed={on}
                      onClick={() => room.act({ type: "configure", extra: p.config }, { quiet: true })}
                      className={`grid gap-0.5 rounded-[18px] border-[2.5px] bg-[var(--card)] px-3 py-2.5 text-left ${on ? "border-[var(--color-tinta)] shadow-[inset_0_0_0_1.5px_var(--color-tinta)]" : "border-[var(--line)]"}`}
                    >
                      <b className="font-display text-[16px] font-extrabold">{p.label}</b>
                      <span className="text-[13.5px] text-[var(--fg-2)]">{p.hint}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {view.game === "timinho" && opcoes}
          {copa && !view.baralho?.falta.pronto && <p className="text-[15px]">O mata-mata usa as figurinhas da turma: são pelo menos 15, de 5 amigos. Jogue a Hora da Convocação antes.</p>}
          {EXTRA_UI[view.game].max > 0 && !copa && (
            <Stepper
              label={EXTRA_UI[view.game].roundsLabel}
              value={Number(view.config.extra?.[view.game]?.rounds ?? EXTRA_UI[view.game].min)}
              min={EXTRA_UI[view.game].min}
              max={EXTRA_UI[view.game].max}
              onChange={(rounds) => room.act({ type: "configure", extra: { rounds } }, { quiet: true })}
            />
          )}
          {view.game === "stop" && <StopFields view={view} room={room} />}
          {view.game === "timinho" && !copa && <EpocasFields view={view} room={room} />}
          {view.game !== "timinho" && opcoes}
          {EXTRA_UI[view.game].seconds && (
            <ChipGroup
              label={EXTRA_UI[view.game].secondsLabel ?? "Tempo"}
              options={EXTRA_UI[view.game].seconds!.map((v) => ({ value: v, label: v ? `${v} s` : "Sem tempo" }))}
              value={[Number(view.config.extra?.[view.game]?.seconds ?? 0)]}
              onToggle={(seconds) => room.act({ type: "configure", extra: { seconds } }, { quiet: true })}
            />
          )}
        </>
      ) : view.game === "nota" ? (
        <>
          <Stepper label="Rodadas" value={nc.rounds} min={1} max={12} onChange={(rounds) => room.act({ type: "configure", config: { rounds } }, { quiet: true })} />
          {nc.mode === "secreta" ? (
            <>
              <ChipGroup label="Tempo para responder e chutar" options={[30, 45, 60, 0].map((v) => ({ value: v, label: v ? `${v} s` : "Sem tempo" }))} value={[nc.timerSec]} onToggle={(timerSec) => room.act({ type: "configure", config: { timerSec } }, { quiet: true })} />
              <Toggle checked={nc.tellerBonus} onChange={(tellerBonus) => room.act({ type: "configure", config: { tellerBonus } }, { quiet: true })}>
                Quem dá a dica ganha metade da média da turma
              </Toggle>
            </>
          ) : (
            <Toggle checked={nc.scoreAvaliacao} onChange={(scoreAvaliacao) => room.act({ type: "configure", config: { scoreAvaliacao } }, { quiet: true })}>
              Pontuar quem chegar mais perto da média da turma
            </Toggle>
          )}
        </>
      ) : view.game === "voce-prefere" ? (
        <>
          <Stepper label="Dilemas" value={pc.rounds} min={1} max={20} onChange={(rounds) => room.act({ type: "configure", prefere: { rounds } }, { quiet: true })} />
          <Toggle checked={pc.scoreMajority} onChange={(scoreMajority) => room.act({ type: "configure", prefere: { scoreMajority } }, { quiet: true })}>
            Dar 1 ponto para quem ficar com a maioria
          </Toggle>
        </>
      ) : view.game === "mentira" ? (
        <Stepper label="Histórias por pessoa" value={mc.turns} min={1} max={3} onChange={(turns) => room.act({ type: "configure", mentira: { turns } }, { quiet: true })} />
      ) : view.game === "limite" ? (
        <Stepper label="Perguntas" value={lc.rounds} min={1} max={20} onChange={(rounds) => room.act({ type: "configure", limite: { rounds } }, { quiet: true })} />
      ) : view.game === "quiz" ? (
        <>
          <Stepper label="Perguntas" value={qc.questions} min={3} max={20} onChange={(questions) => room.act({ type: "configure", quiz: { questions } }, { quiet: true })} />
          <ChipGroup label="Tempo por pergunta" options={[10, 15, 20, 30].map((v) => ({ value: v, label: `${v} s` }))} value={[qc.seconds]} onToggle={(seconds) => room.act({ type: "configure", quiz: { seconds } }, { quiet: true })} />
          <Toggle checked={qc.speed} onChange={(speed) => room.act({ type: "configure", quiz: { speed } }, { quiet: true })}>
            Responder mais rápido vale mais pontos
          </Toggle>
        </>
      ) : (
        <>
          <ModePicker value={modeOf(ic)} onChange={(mode) => room.act({ type: "configure", infiltrado: { mode } }, { quiet: true })} />
          <Stepper label="Rodadas" value={ic.rounds} min={1} max={10} onChange={(rounds) => room.act({ type: "configure", infiltrado: { rounds } }, { quiet: true })} />
          <Stepper label="Voltas de dicas antes de votar" value={ic.hintRounds} min={1} max={3} onChange={(hintRounds) => room.act({ type: "configure", infiltrado: { hintRounds } }, { quiet: true })} />
        </>
      )}
    </div>
  );
}
