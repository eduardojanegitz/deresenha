"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Piece } from "@/brand/Piece";
import type { Accessory, PieceKind } from "@/engine/core";
import { api, saveCreds } from "@/rooms/client";
import { getGame } from "@/games/registry";
import { ROOM_GAMES, type RoomGame } from "@/rooms/room";
import { CodeEntry } from "../CodeEntry";
import { PiecePicker } from "./PiecePicker";

/** Criar ou entrar numa sala: o caminho mais curto até o lobby. */
export function SalaHome() {
  const router = useRouter();
  const [nickname, setNickname] = useState("");
  const [piece, setPiece] = useState<PieceKind>("bolota");
  const [accessory, setAccessory] = useState<Accessory | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // Veio da página de um jogo: a sala já abre com ele escolhido.
  const [game, setGame] = useState<RoomGame | null>(null);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("jogo");
    setGame(ROOM_GAMES.find((g) => g === id) ?? null);
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim()) return setErr("Escolha um apelido para os outros te reconhecerem.");
    setBusy(true);
    const res = await api<{ code: string; token: string; playerId: string }>("/api/rooms", { method: "POST", body: JSON.stringify({ nickname, piece, accessory }) });
    if (!res.ok) {
      setBusy(false);
      return setErr(res.message);
    }
    // Se falhar, a sala abre com o jogo padrão e dá para trocar no lobby.
    if (game) await api(`/api/rooms/${res.data.code}/actions`, { method: "POST", token: res.data.token, body: JSON.stringify({ id: crypto.randomUUID(), action: { type: "set-game", game } }) });
    saveCreds(res.data.code, { token: res.data.token, playerId: res.data.playerId });
    router.push(`/sala/${res.data.code}`);
  };

  return (
    <div className="mx-auto grid max-w-[960px] gap-6 px-4 pt-2 pb-16 md:grid-cols-2">
      <div className="md:col-span-2">
        <h1>Cada um no seu celular</h1>
        <p className="muted mt-2 max-w-[52ch]">Uma pessoa cria a sala e a turma entra pelo código, pelo link ou pelo QR Code. Sem cadastro. Dá para jogar {ROOM_GAMES.length} jogos assim, do Quiz Relâmpago ao Truco, com reações ao vivo e placar da noite.</p>
      </div>

      <section data-tone="noite" className="grid self-start rounded-[28px] bg-[var(--color-noite-2)] px-5 py-7 text-[var(--fg)] shadow-[0_7px_0_var(--color-noite-3)]" aria-label="Entrar numa sala">
        <CodeEntry />
      </section>

      <form id="criar" onSubmit={create} className="card scroll-mt-24 flex flex-col gap-4 rounded-[28px] p-5" noValidate>
        <div className="flex items-center gap-3">
          <Piece kind="tijolo" mood="happy" size={48} />
          <h2>Criar uma sala</h2>
        </div>
        {game && (
          <p className="-mt-1">
            Vocês vão jogar <b>{getGame(game)?.name}</b>. Dá para trocar depois.
          </p>
        )}
        <label className="grid gap-2">
          <span className="label">Seu apelido</span>
          <input className="input" value={nickname} onChange={(e) => (setNickname(e.target.value), setErr(null))} maxLength={24} autoComplete="nickname" placeholder="Como a turma te chama" />
        </label>
        <PiecePicker value={piece} onChange={setPiece} accessory={accessory} onAccessory={setAccessory} />
        <p role="alert" className="text-[15px] font-semibold text-[var(--color-erro)] empty:hidden">
          {err}
        </p>
        <button className="btn btn-gema mt-auto" type="submit" disabled={busy}>
          {busy ? "Criando…" : "Criar sala"}
        </button>
      </form>

      <Link href="/tv" className="card flex items-center gap-3 rounded-[24px] px-5 py-4 md:col-span-2">
        <Piece kind="estrela" mood="happy" size={44} />
        <span>
          <b className="font-display block text-lg font-extrabold">Pôr uma sala na TV</b>
          <span className="muted text-[15px]">A TV ou o notebook vira o telão da festa, com QR Code, placar e pódio.</span>
        </span>
      </Link>
    </div>
  );
}
