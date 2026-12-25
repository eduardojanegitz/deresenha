"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { TIMINHO } from "@/content/timinho";
import { api } from "@/rooms/client";
import type { RoomView } from "@/rooms/room";
import { ErrorNote, Sheet } from "@/ui/play";
import type { Room } from "./RoomScreen";

/* Ligação da sala com a turma permanente: as figurinhas continuam existindo depois que a sala fecha. */

const ligar = (view: RoomView, room: Room, turma?: string) => api<{ ok: boolean }>(`/api/rooms/${view.code}/turma`, { method: "POST", token: room.creds?.token, body: JSON.stringify({ turma }) });

/** Quem é da turma e está na sala se identifica sozinho, com o próprio cookie: assim as figurinhas dela ficam no nome dela. */
export function useLigarTurma(view: RoomView | null, room: Room) {
  const feito = useRef<string | null>(null);
  const id = view?.turma && !view.turma.eu && view.status !== "playing" ? view.turma.id : null;
  const agora = useRef({ view, room });
  agora.current = { view, room };
  useEffect(() => {
    if (!id || feito.current === id) return;
    // Cada um num momento: a sala inteira descobre a turma no mesmo instante.
    const t = window.setTimeout(() => {
      feito.current = id;
      void ligar(agora.current.view!, agora.current.room);
    }, Math.random() * 2500);
    return () => window.clearTimeout(t);
  }, [id]);
}

/** Vale mostrar? Só com figurinhas na sala, com o Timinho escolhido ou com a turma já ligada. */
export const cabeTurma = (view: RoomView) => !!view.turma || (view.me === view.hostId && (!!view.baralho || view.game === "timinho"));
export const resumoTurma = (view: RoomView) => (view.turma ? `Na turma ${view.turma.nome}` : "Sem uma turma, elas somem com a sala");

interface MinhaTurma {
  id: string;
  name: string;
  people: number;
}

export function TurmaSheet({ open, onClose, view, room }: { open: boolean; onClose: () => void; view: RoomView; room: Room }) {
  const [turmas, setTurmas] = useState<MinhaTurma[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [indo, setIndo] = useState<string | null>(null);
  const ligada = view.turma;
  const busca = useCallback(async () => {
    setErro(null);
    const r = await api<{ turmas: MinhaTurma[] }>("/api/turmas");
    if (r.ok) setTurmas(r.data.turmas);
    else {
      setTurmas([]);
      setErro(r.message);
    }
  }, []);
  useEffect(() => {
    if (open && !ligada) void busca();
  }, [open, ligada, busca]);
  const escolher = async (id: string) => {
    setIndo(id);
    setErro(null);
    const r = await ligar(view, room, id);
    setIndo(null);
    if (!r.ok) setErro(r.message);
  };
  return (
    <Sheet open={open} onClose={onClose} title={ligada ? "Figurinhas guardadas" : "Guardar as figurinhas"} piece={<Piece kind="bolota" mood="happy" size={44} />}>
      {ligada ? (
        <>
          <p className="[overflow-wrap:anywhere]">
            As figurinhas desta sala ficam na turma <b>{ligada.nome}</b>. As novas vão para lá sozinhas, e quem apagar a sua apaga nos dois lugares.
          </p>
          {ligada.eu ? (
            <Link className="btn btn-gema" href={`/turma/${ligada.id}/timinho`}>
              Abrir o {TIMINHO.name} da turma
            </Link>
          ) : (
            <p className="text-[15px] text-[var(--fg-2)]">Você ainda não está nessa turma. Peça o convite para quem comanda, para jogar a Rodada do Dia.</p>
          )}
        </>
      ) : (
        <>
          <p>Escolha a turma. As figurinhas da sala vão para lá, e as que já existem lá entram aqui. Todo mundo da turma pode ver.</p>
          {turmas === null && <p className="muted">Procurando suas turmas…</p>}
          {turmas?.map((t) => (
            <button key={t.id} className="flex min-h-16 items-center gap-3 rounded-[20px] border-[2.5px] border-[var(--line)] bg-[var(--card)] px-4 text-left" disabled={indo !== null} onClick={() => escolher(t.id)}>
              <span className="min-w-0 flex-1">
                <b className="font-display block text-[19px] leading-tight font-extrabold [overflow-wrap:anywhere]">{t.name}</b>
                <span className="text-[14px] text-[var(--fg-2)]">{t.people === 1 ? "Só você" : `${t.people} pessoas`}</span>
              </span>
              <span className="font-semibold">{indo === t.id ? "Guardando…" : "Guardar"}</span>
            </button>
          ))}
          <ErrorNote message={erro} />
          {turmas && !erro && (
            <Link className={`btn ${turmas.length ? "btn-ghost" : "btn-gema"}`} href="/turma">
              Criar uma turma
            </Link>
          )}
          {turmas?.length === 0 && !erro && <p className="text-[15px] text-[var(--fg-2)]">Leva um minuto. Depois, volte para esta sala: ela continua aberta.</p>}
        </>
      )}
      <button className="btn btn-ghost" onClick={onClose}>
        Fechar
      </button>
    </Sheet>
  );
}

/** No fim da convocação: o lembrete de guardar, ou onde elas ficaram. */
export function GuardarNaTurma({ view, room }: { view: RoomView; room: Room }) {
  const [open, setOpen] = useState(false);
  const fechar = useCallback(() => setOpen(false), []);
  if (!cabeTurma(view)) return null;
  return (
    <>
      <button className="flex min-h-16 w-full items-center gap-3 rounded-[22px] bg-[var(--color-gema-t)] px-4 py-2.5 text-left text-[var(--color-tinta)]" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Piece kind="bolota" mood={view.turma ? "happy" : "sus"} size={42} />
        <span className="min-w-0 leading-tight">
          <b className="font-display block text-[18px] font-extrabold">{view.turma ? "Figurinhas guardadas" : "Guardar as figurinhas"}</b>
          <span className="text-[15px] [overflow-wrap:anywhere]">{resumoTurma(view)}</span>
        </span>
      </button>
      <TurmaSheet open={open} onClose={fechar} view={view} room={room} />
    </>
  );
}
