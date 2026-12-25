"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PlayerCard } from "@/app/sala/PlayerCard";
import { Gangorra } from "@/games/bolsa/Gangorra";
import type { MesaErro } from "@/games/bolsa/mesa";
import { api } from "@/rooms/client";
import { loadProfile, saveProfile, type Profile } from "@/rooms/profile";
import { clearAtalho } from "@/turma/atalho";
import { ErrorNote } from "@/ui/play";
import { Barrado, Loading } from "./parts";

export interface MinhaTurma {
  id: string;
  name: string;
  people: number;
  nickname: string;
}

/** Minhas turmas, criar uma e voltar para uma conta que já existe. */
export function TurmaHome() {
  const [turmas, setTurmas] = useState<MinhaTurma[] | null>(null);
  const [fatal, setFatal] = useState<MesaErro | null>(null);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    void api<{ turmas: MinhaTurma[] }>("/api/turmas").then((r) => {
      if (!r.ok) return setFatal(r);
      setTurmas(r.data.turmas);
      if (r.data.turmas.length === 0) clearAtalho();
    });
  }, []);

  if (fatal?.code === "not-ready") return <Barrado error={fatal} />;
  if (!turmas && !fatal) return <Loading label="Procurando suas turmas…" />;
  const mine = turmas ?? [];
  const form = mine.length === 0 || creating;
  return (
    <div className="mx-auto grid max-w-[1000px] gap-x-12 gap-y-7 px-4 pt-5 pb-16 lg:grid-cols-2">
      <div className="grid content-start gap-6">
        <div>
          <h1>Bolsa da Turma</h1>
          <p className="mt-2 max-w-[46ch]">A turma aposta resenhas, um dinheiro de mentira, no que cada um vai aprontar durante a semana. Todo mês sai um campeão.</p>
        </div>
        {fatal && <ErrorNote message={fatal.message} />}
        {mine.length > 0 ? (
          <ul className="grid gap-3" aria-label="Minhas turmas">
            {mine.map((t) => (
              <li key={t.id}>
                <Link href={`/turma/${t.id}`} data-tone="noite" className="flex min-h-[84px] items-center gap-4 rounded-[24px] bg-[var(--color-noite-2)] px-5 py-4 text-[var(--fg)] shadow-[0_5px_0_var(--color-noite-3)] active:translate-y-[3px] active:shadow-[0_2px_0_var(--color-noite-3)]">
                  <span className="min-w-0 flex-1">
                    <b className="font-display block text-[22px] leading-tight font-black [overflow-wrap:anywhere]">{t.name}</b>
                    <span className="text-[15px] text-[var(--fg-2)]">
                      {t.people === 1 ? "Só você" : `${t.people} pessoas`}, você é {t.nickname}
                    </span>
                  </span>
                  <span className="btn btn-gema btn-small pointer-events-none shrink-0">Entrar</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div data-tone="noite" className="overflow-hidden rounded-[28px] bg-[var(--bg)] px-5 pt-5 pb-5 text-[var(--fg)]">
            <p className="font-display text-center text-[21px] leading-tight font-black text-balance">“Caio vai furar o próximo rolê?”</p>
            <div className="mx-auto mt-4 max-w-[330px]">
              <Gangorra chance={71} riders={EXAMPLE} label={false} still />
            </div>
          </div>
        )}
        <Link href="/turma/entrar" className="min-h-11 content-center justify-self-start font-semibold underline underline-offset-4">
          Já tenho conta em uma turma
        </Link>
      </div>
      {form ? (
        <CreateTurma />
      ) : (
        <button className="btn btn-ghost self-start" onClick={() => setCreating(true)}>
          Criar outra turma
        </button>
      )}
    </div>
  );
}
const EXAMPLE = [
  { n: 1, side: "vai" as const, piece: "bolota" as const, amount: 200, real: null },
  { n: 2, side: "vai" as const, piece: "capsula" as const, amount: 80, real: null },
  { n: 3, side: "nao" as const, piece: "tijolo" as const, amount: 50, real: null },
];

function CreateTurma() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [me, setMe] = useState<Profile>({ nickname: "", piece: "bolota", accessory: null });
  const [err, setErr] = useState<{ at: "name" | "me" | "all"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const saved = loadProfile();
    if (saved) setMe(saved);
  }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setErr({ at: "name", text: "Dê um nome para a turma." });
    if (!me.nickname.trim()) return setErr({ at: "me", text: "Escolha um apelido para os outros te reconhecerem." });
    setBusy(true);
    const r = await api<{ id: string }>("/api/turmas", { method: "POST", body: JSON.stringify({ name, ...me }) });
    if (!r.ok) {
      setBusy(false);
      return setErr({ at: "all", text: r.message });
    }
    saveProfile(me);
    router.push(`/turma/${r.data.id}`);
  };
  return (
    <form onSubmit={submit} className="grid content-start gap-4" noValidate>
      <h2 className="text-[clamp(23px,5.5vw,30px)] font-black">Criar uma turma</h2>
      <label className="grid gap-1.5">
        <span className="label">Nome da turma</span>
        <input className="input" value={name} maxLength={30} autoComplete="off" placeholder="Os de sempre" aria-invalid={err?.at === "name"} onChange={(e) => (setName(e.target.value), setErr(null))} />
        {err?.at === "name" && (
          <span role="alert" className="text-[15px] font-semibold text-[var(--color-erro)]">
            {err.text}
          </span>
        )}
      </label>
      <PlayerCard value={me} onChange={(p) => (setMe(p), setErr(null))} error={err?.at === "me" ? err.text : null} />
      <ErrorNote message={err?.at === "all" ? err.text : null} />
      <button className="btn btn-gema" type="submit" disabled={busy}>
        {busy ? "Criando…" : "Criar turma"}
      </button>
    </form>
  );
}
