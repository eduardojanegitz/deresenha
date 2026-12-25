"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Piece } from "@/brand/Piece";
import { api, saveCreds } from "@/rooms/client";
import { loadProfile, saveProfile, type Profile } from "@/rooms/profile";
import { getGame } from "@/games/registry";
import { ROOM_GAMES, type RoomGame } from "@/rooms/room";
import { newId } from "@/rooms/id";
import { CodeEntry } from "../CodeEntry";
import { BackToRoom } from "../BackToRoom";
import { PlayerCard } from "./PlayerCard";

/** Criar ou entrar numa sala: o caminho mais curto até o lobby. */
export function SalaHome() {
  const router = useRouter();
  const [me, setMe] = useState<Profile>({ nickname: "", piece: "bolota", accessory: null });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Veio da página de um jogo: a sala já abre com ele escolhido.
  const [game, setGame] = useState<RoomGame | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("jogo");
    setGame(ROOM_GAMES.find((g) => g === id) ?? null);
    const saved = loadProfile();
    if (saved) setMe(saved);
  }, []);

  const create = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!me.nickname.trim()) {
      e.currentTarget.querySelector("input")?.focus();
      return setErr("Escolha um apelido para os outros te reconhecerem.");
    }
    setBusy(true);
    const res = await api<{ code: string; token: string; playerId: string }>("/api/rooms", { method: "POST", body: JSON.stringify(me) });
    if (!res.ok) {
      setBusy(false);
      return setErr(res.message);
    }
    // Se falhar, a sala abre com o jogo padrão e dá para trocar no lobby.
    if (game) await api(`/api/rooms/${res.data.code}/actions`, { method: "POST", token: res.data.token, body: JSON.stringify({ id: newId(), action: { type: "set-game", game } }) });
    saveProfile(me);
    saveCreds(res.data.code, { token: res.data.token, playerId: res.data.playerId });
    router.push(`/sala/${res.data.code}`);
  };

  return (
    <div className="mx-auto max-w-[1000px] px-4 pt-5 pb-16">
      <h1>Jogar em sala</h1>
      <div className="mt-4 grid max-w-[420px] empty:hidden">
        <BackToRoom />
      </div>

      <div className="mt-5 grid gap-x-12 gap-y-7 lg:grid-cols-2">
        <section data-tone="noite" className="grid self-start rounded-[32px] bg-[var(--color-noite-2)] px-5 pt-6 pb-4 text-[var(--fg)] shadow-[0_7px_0_var(--color-noite-3)]" aria-label="Entrar numa sala">
          <CodeEntry />
        </section>

        <form id="criar" onSubmit={create} className="grid scroll-mt-24 content-start gap-4 lg:row-span-2" noValidate>
          <div>
            <h2 className="text-[clamp(23px,5.5vw,30px)] font-black">Criar uma sala</h2>
            {game && (
              <p className="mt-1">
                Vocês vão jogar <b>{getGame(game)?.name}</b>. Dá para trocar depois.
              </p>
            )}
          </div>
          <PlayerCard value={me} onChange={(p) => (setMe(p), setErr(null))} error={err} />
          <button className="btn btn-gema" type="submit" disabled={busy}>
            {busy ? "Criando…" : "Criar sala"}
          </button>
        </form>

        <section className="grid content-start gap-5" aria-labelledby="como">
          <h2 id="como">Como funciona</h2>
          <ol className="grid gap-3">
            {["Uma pessoa cria a sala. Ela comanda a noite.", "A turma entra pelo código, pelo link ou pelo QR Code. Ninguém precisa de cadastro.", `Escolham entre ${ROOM_GAMES.length} jogos e troquem quando quiserem. O placar vale a noite toda.`].map((t, i) => (
              <li key={i} className="grid grid-cols-[34px_minmax(0,1fr)] items-start gap-3">
                <span className="num grid size-[34px] place-items-center rounded-xl bg-[var(--color-tinta)] text-base text-white">{i + 1}</span>
                <span className="pt-1">{t}</span>
              </li>
            ))}
          </ol>
          <Link href="/tv" className="flex items-center gap-3 border-t-2 border-[var(--line)] pt-5">
            <Piece kind="estrela" mood="happy" size={48} />
            <span>
              <b className="font-display block text-lg leading-tight font-extrabold">Pôr uma sala na TV</b>
              <span className="text-[15px] text-[var(--fg-2)]">A TV ou o notebook vira o telão da festa.</span>
            </span>
          </Link>
        </section>
      </div>
    </div>
  );
}
