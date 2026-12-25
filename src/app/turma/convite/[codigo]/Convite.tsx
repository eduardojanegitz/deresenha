"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PlayerCard } from "@/app/sala/PlayerCard";
import type { MesaErro } from "@/games/bolsa/mesa";
import { api } from "@/rooms/client";
import { loadProfile, saveProfile, type Profile } from "@/rooms/profile";
import { FitText } from "@/ui/FitText";
import { Barrado, Loading } from "../../parts";

/** Quem recebeu o convite: de qual turma é, escolher o boneco e entrar. */
export function Convite({ codigo }: { codigo: string }) {
  const router = useRouter();
  const [turma, setTurma] = useState<{ name: string; people: number } | null>(null);
  const [fatal, setFatal] = useState<MesaErro | null>(null);
  const [me, setMe] = useState<Profile>({ nickname: "", piece: "estrela", accessory: null });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const path = `/api/turmas/convite/${encodeURIComponent(codigo)}`;
  useEffect(() => {
    const saved = loadProfile();
    if (saved) setMe(saved);
    void api<{ name: string; people: number; id: string | null }>(path).then((r) => {
      if (!r.ok) return setFatal(r.status === 400 ? { code: "invite", message: r.message } : r);
      // Quem já está na turma e toca no convite de novo só quer entrar.
      if (r.data.id) return router.replace(`/turma/${r.data.id}`);
      setTurma(r.data);
    });
  }, [path, router]);

  if (fatal) return <Barrado error={fatal} />;
  if (!turma) return <Loading label="Abrindo o convite…" />;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me.nickname.trim()) return setErr("Escolha um apelido para os outros te reconhecerem.");
    setBusy(true);
    const r = await api<{ id: string }>(path, { method: "POST", body: JSON.stringify(me) });
    if (!r.ok) {
      setBusy(false);
      return setErr(r.message);
    }
    saveProfile(me);
    router.replace(`/turma/${r.data.id}`);
  };
  return (
    <form onSubmit={submit} className="mx-auto grid max-w-[480px] gap-5 px-4 pt-4 pb-16" noValidate>
      <div className="grid gap-1 text-center">
        <p className="muted">Te chamaram para a turma</p>
        <h1>
          <FitText text={turma.name} min={26} max={44} />
        </h1>
        <p className="text-balance">{turma.people === 1 ? "1 pessoa já está dentro." : `${turma.people} pessoas já estão dentro.`} Vocês apostam resenhas, um dinheiro de mentira, no que a turma vai aprontar.</p>
      </div>
      <PlayerCard value={me} onChange={(p) => (setMe(p), setErr(null))} error={err} />
      <button className="btn btn-gema" type="submit" disabled={busy}>
        {busy ? "Entrando…" : "Entrar na turma"}
      </button>
      <Link href="/turma/entrar" className="min-h-11 content-center justify-self-center font-semibold underline underline-offset-4">
        Já tenho conta nesta turma
      </Link>
    </form>
  );
}
