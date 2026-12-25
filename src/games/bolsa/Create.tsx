"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Piece } from "@/brand/Piece";
import { fillTemplate } from "@/content/bolsa";
import { TEXT_MAX } from "@/engine/bolsa";
import { newId } from "@/rooms/id";
import { ErrorNote, Sheet } from "@/ui/play";
import type { BolsaMesa } from "./mesa";

const NOBODY = "ninguem";
const ABSENT = "ausente";
const CUSTOM = "escolher";

/** Folha de palpite novo, por cima do pregão ou da página da turma. */
export function CreateSheet({ mesa, open, onClose, onDone }: { mesa: BolsaMesa; open: boolean; onClose: () => void; onDone: () => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  // Fora da página, para a folha branca não herdar o tom escuro.
  return createPortal(
    <Sheet open={open} onClose={onClose} title="Novo palpite" tall piece={<Piece kind="pino" mood="wow" size={40} />}>
      <Create mesa={mesa} onDone={onDone} />
    </Sheet>,
    document.body,
  );
}

function Create({ mesa, onDone }: { mesa: BolsaMesa; onDone: () => void }) {
  const { novo } = mesa;
  const people = novo.alvos;
  const [who, setWho] = useState<string>(people[0]?.id ?? NOBODY);
  const [absent, setAbsent] = useState("");
  const [text, setText] = useState("");
  const [prazo, setPrazo] = useState(novo.prazo);
  const [time, setTime] = useState("");
  const [page, setPage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ticket = useRef(newId());

  const name = who === ABSENT ? absent.trim() : (people.find((p) => p.id === who)?.name ?? "");
  // Os modelos começam em um ponto diferente a cada abertura, para a noite não repetir os mesmos.
  const [start] = useState(() => Math.floor(Math.random() * 30));
  const pool = who === NOBODY ? novo.general : novo.about;
  const models = Array.from({ length: 4 }, (_, i) => pool[(start + page * 4 + i) % pool.length]!);

  const submit = async () => {
    const now = mesa.serverNow();
    const closesAt = prazo === CUSTOM ? novo.custom.at(time, now) : (novo.prazos.find((t) => t.id === prazo)?.at(now) ?? null);
    if (!text.trim()) return setError("Escolha um palpite pronto ou escreva o seu.");
    if (who === ABSENT && !name) return setError("Escreva o nome de quem ainda não chegou.");
    if (closesAt === null) return setError(novo.custom.missing);
    const wrong = novo.check(closesAt, now);
    if (wrong) return setError(wrong);
    setBusy(true);
    setError(null);
    const alvo = who === NOBODY ? null : who === ABSENT ? { name } : { id: who };
    const ok = await novo.send({ text: text.trim(), closesAt, alvo }, { quiet: true, id: ticket.current, onError: (e) => setError(e.message) });
    setBusy(false);
    if (ok) onDone();
  };
  const pickWho = (id: string) => {
    // A frase pronta acompanha a troca de pessoa; a escrita à mão fica como está.
    const next = id === ABSENT ? absent.trim() : (people.find((p) => p.id === id)?.name ?? "");
    const used = novo.about.find((m) => name && fillTemplate(m.text, name) === text) ?? novo.general.find((m) => m.text === text);
    if (used) setText(next && used.text.includes("[Nome]") ? fillTemplate(used.text, next) : "");
    setWho(id);
  };

  return (
    <div className="grid gap-5 pb-2">
      <div className="grid gap-2.5">
        <span className="label" id="bolsa-quem">
          Sobre quem?
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="bolsa-quem">
          {people.map((p) => (
            <button key={p.id} className="chip max-w-full min-h-11" aria-pressed={who === p.id} onClick={() => pickWho(p.id)}>
              <Piece kind={p.piece} size={24} />
              <span className="truncate">{p.name}</span>
            </button>
          ))}
          {novo.absent && (
            <button className="chip min-h-11" aria-pressed={who === ABSENT} onClick={() => pickWho(ABSENT)}>
              Quem ainda não chegou
            </button>
          )}
          <button className="chip min-h-11" aria-pressed={who === NOBODY} onClick={() => pickWho(NOBODY)}>
            Ninguém em especial
          </button>
        </div>
        {who === ABSENT && <input className="input" value={absent} maxLength={20} placeholder="Nome da pessoa" aria-label="Nome de quem ainda não chegou" onChange={(e) => setAbsent(e.target.value)} />}
      </div>

      <div className="grid gap-2.5">
        <label className="label" htmlFor="bolsa-texto">
          Qual é o palpite?
        </label>
        <textarea id="bolsa-texto" className="input h-auto resize-none py-3" rows={2} maxLength={TEXT_MAX} value={text} placeholder="Escreva algo que dê para responder com Vai ou Não vai" onChange={(e) => setText(e.target.value)} />
        <ul className="grid gap-1.5">
          {models.map((m) => {
            const full = fillTemplate(m.text, name || "Fulano");
            return (
              <li key={m.id}>
                <button
                  className={`w-full rounded-2xl px-4 py-2.5 text-left leading-snug font-semibold ${text === full ? "bg-[var(--color-tinta)] text-white" : "bg-[var(--color-sup-2)]"}`}
                  aria-pressed={text === full}
                  disabled={who === ABSENT && !name}
                  onClick={() => {
                    setText(full);
                    setPrazo(novo.prazos.some((t) => t.id === m.prazo) ? m.prazo : novo.prazo);
                  }}
                >
                  {full}
                </button>
              </li>
            );
          })}
        </ul>
        <button className="min-h-11 justify-self-start text-[15px] font-semibold underline underline-offset-4" onClick={() => setPage((n) => n + 1)}>
          Ver outros
        </button>
      </div>

      <div className="grid gap-2.5">
        <span className="label" id="bolsa-prazo">
          {mesa.slow ? "Até quando dá para apostar?" : "As apostas fecham em"}
        </span>
        <div className="flex flex-wrap gap-2" role="group" aria-labelledby="bolsa-prazo">
          {novo.prazos.map((t) => (
            <button key={t.id} className="chip min-h-11" aria-pressed={prazo === t.id} onClick={() => setPrazo(t.id)}>
              {t.label}
            </button>
          ))}
          <button className="chip min-h-11" aria-pressed={prazo === CUSTOM} onClick={() => setPrazo(CUSTOM)}>
            {novo.custom.label}
          </button>
        </div>
        {prazo === CUSTOM && <input className="input max-w-[180px]" type={novo.custom.type} min={novo.custom.min} max={novo.custom.max} value={time} aria-label={novo.custom.aria} onChange={(e) => setTime(e.target.value)} />}
      </div>

      <div className="sticky bottom-[-20px] grid gap-2 bg-white pt-2 pb-5">
        {who !== NOBODY && <p className="text-center text-[15px] font-semibold">Só vale se o alvo também for rir.</p>}
        <ErrorNote message={error} />
        <button className="btn btn-gema" disabled={busy} onClick={submit}>
          Abrir as apostas
        </button>
      </div>
    </div>
  );
}
