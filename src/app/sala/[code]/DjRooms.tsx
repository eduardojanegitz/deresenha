"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { bestDjSet, DJ_REQUEST_MAX, type DjBattleView, type DjCheer, type DjSet } from "@/engine/batalha-dj";
import { DjMode, type DjSource } from "@/games/guitarra/DjMode";
import { hostAudio } from "@/games/guitarra/host";
import { useTone } from "@/ui/play";
import { Shell, type Common } from "./ExtraRooms";
import { EndScreen, finder } from "./FestaRooms";
import { useGame, useRoomClock } from "./RitmoRooms";

/* Batalha de DJ (motor em src/engine/batalha-dj.ts). Quem é o DJ da vez abre a Mesa de DJ no
   próprio aparelho (o som sai só dali, numa caixa de som); o celular do resto da turma vira o
   controle da galera: 🔥, 🍅, "SOLTA O DROP!" e pedidos de música. No fim, a galera dá estrelas. */

const secs = (ms: number) => Math.max(0, Math.ceil(ms / 1000));
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function DjBattleRoom({ view, room }: Common) {
  const s = view.match!.state as DjBattleView;
  const now = useRoomClock(view, room);
  const amDj = s.dj === view.me;
  // O DJ mantém a mesa montada da preparação até o fim do set (trocar de fase não pode cortar o som).
  if (amDj && (s.phase === "intro" || s.phase === "set")) return <DjBooth key={s.turn} view={view} room={room} s={s} now={now} />;
  let body: React.ReactNode;
  if (s.phase === "end") {
    const best = bestDjSet(s);
    body = (
      <>
        <EndScreen view={view} room={room} title={s.config.mode === "festa" ? "Fim da festa" : "Quem manda na pista"} players={s.players} scores={s.scores} />
        {best && best.stars > 0 && (
          <p className="text-center text-[16px]">
            Set da noite: <b>{finder(s.players)(best.dj).name}</b>, nota {best.stars.toLocaleString("pt-BR")} ⭐
          </p>
        )}
      </>
    );
  } else if (s.phase === "result") body = <SetResult view={view} room={room} s={s} now={now} />;
  else if (s.phase === "vote") body = <Vote view={view} room={room} s={s} now={now} />;
  else body = <Crowd view={view} room={room} s={s} now={now} />;
  return (
    <Shell view={view} room={room} phaseKey={`${s.turn}-${s.phase}`}>
      <div className="mx-auto grid w-full max-w-[560px] gap-5">{body}</div>
    </Shell>
  );
}

type P = Common & { s: DjBattleView; now: number };

function Header({ s, now }: { s: DjBattleView; now: number }) {
  const left = s.phase === "set" ? (s.endsAt ? secs(s.endsAt - now) : null) : s.deadline ? secs(s.deadline - now) : null;
  return (
    <p className="text-center text-[14px] font-semibold text-[var(--fg-2)]">
      {s.config.mode === "festa" ? "Festa com DJ" : `Batalha de DJ · set ${s.turn + 1} de ${s.order.length}`}
      {left !== null && <> · {s.phase === "intro" ? `começa em ${left} s` : mmss(left)}</>}
    </p>
  );
}

/* ---------- a cabine do DJ ---------- */

function DjBooth({ view, room, s, now }: P) {
  const game = useGame({ view, room });
  const [source, setSource] = useState<DjSource | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const P = finder(s.players);
  const sRef = useRef(s);
  sRef.current = s;
  const link = useMemo(
    () => ({
      onLive: (live: { points: number; peak: number; drops: number; mixes: number; onBeat: number }) => {
        if (sRef.current.phase === "set") game({ type: "progress", ...live }, true);
      },
      onFinish: () => game({ type: "end-set" }),
    }),
    [game],
  );
  const left = s.phase === "set" ? (s.endsAt ? secs(s.endsAt - now) : null) : s.deadline ? secs(s.deadline - now) : null;
  const pending = s.requests.filter((r) => r.status === "novo");

  if (!source)
    return (
      <Shell view={view} room={room} phaseKey={`booth-${s.turn}`}>
        <div className="mx-auto grid w-full max-w-[520px] justify-items-center gap-4 text-center">
          <Header s={s} now={now} />
          <p className="text-[64px]" aria-hidden="true">🎧</p>
          <h1>Você é o DJ!</h1>
          <p className="text-[var(--fg-2)]">
            {s.config.mode === "festa" ? "Comande a festa. A turma manda 🔥, 🍅 e pedidos de música pelo celular." : `Você tem ${s.config.seconds} s de set. A turma reage pelo celular e no fim dá a nota.`} Ligue este aparelho numa caixa de som: a música sai só daqui.
          </p>
          <label className="btn btn-ghost w-full cursor-pointer">
            {files.length ? `🎵 ${files.map((f) => f.name).join(" + ")}` : "Escolher até 2 músicas do aparelho"}
            <input
              type="file"
              accept="audio/*"
              multiple
              className="sr-only"
              onChange={(e) => {
                hostAudio();
                if (e.target.files?.length) setFiles([...e.target.files].slice(0, 2));
                e.target.value = "";
              }}
            />
          </label>
          <button
            className="btn btn-gema w-full"
            onClick={() => {
              hostAudio();
              setSource({ files });
            }}
          >
            {files.length ? "Abrir a mesa" : "Abrir a mesa com as batidas da casa"}
          </button>
          {pending.length > 0 && <p className="text-[14px] text-[var(--fg-2)]">📨 {pending.length} {pending.length === 1 ? "pedido de música esperando" : "pedidos de música esperando"}</p>}
        </div>
      </Shell>
    );

  const top = (
    <div className="grid gap-2 rounded-[18px] border-2 border-white/15 bg-white/5 p-3 text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-display text-[18px] font-extrabold">
          {s.phase === "intro" ? "🎧 Prepare o set" : "🔴 AO VIVO"}
          {left !== null && <span className="ml-2 tabular-nums text-white/70">{s.phase === "intro" ? `começa sozinho em ${left} s` : mmss(left)}</span>}
        </p>
        <p className="text-[15px] font-bold tabular-nums" aria-label="Reações da galera">
          🔥 {s.crowd.fire} · 🍅 {s.crowd.tomato} · 🙌 {s.crowd.drop}
        </p>
      </div>
      {s.phase === "intro" && (
        <button className="h-12 rounded-full bg-[var(--color-gema)] font-bold text-black" onClick={() => game({ type: "start" })}>
          ▶ Começar o set valendo
        </button>
      )}
      {pending.length > 0 && (
        <ul className="grid gap-1.5" aria-label="Pedidos de música">
          {pending.map((r) => (
            <li key={r.id} className="flex items-center gap-2 rounded-[12px] bg-white/10 px-3 py-2">
              <span className="min-w-0 flex-1 truncate text-[14px]">
                📨 <b>{P(r.from).name}</b> pediu: {r.text}
              </span>
              <button className="h-9 rounded-full bg-[var(--color-ok)] px-3 text-[13px] font-bold text-black" onClick={() => game({ type: "answer", id: r.id, ok: true })}>
                Vai tocar
              </button>
              <button className="h-9 rounded-full bg-white/15 px-3 text-[13px] font-bold" onClick={() => game({ type: "answer", id: r.id, ok: false })}>
                Não
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
  return <DjMode source={source} onExit={() => setSource(null)} room={{ ...link, crowd: s.crowd, top }} />;
}

/* ---------- o celular da galera ---------- */

const CHEERS: { kind: DjCheer; emoji: string; label: string; cls: string }[] = [
  { kind: "fire", emoji: "🔥", label: "Fogo!", cls: "bg-[var(--color-laranja)] text-black" },
  { kind: "drop", emoji: "🙌", label: "SOLTA O DROP!", cls: "bg-[var(--color-gema)] text-black" },
  { kind: "tomato", emoji: "🍅", label: "Tomate", cls: "bg-[var(--color-chiclete)] text-black" },
];

function Crowd({ view, room, s, now }: P) {
  const game = useGame({ view, room });
  const reduce = useReducedMotion();
  const P = finder(s.players);
  const dj = P(s.dj);
  const [text, setText] = useState("");
  const [floats, setFloats] = useState<{ id: number; emoji: string; x: number }[]>([]);
  // Toques são juntados e enviados num pacote só a cada 0,6 s, um envio por vez (envios ao mesmo
  // tempo brigam na sala); se o envio falhar, os toques voltam para a fila.
  const queued = useRef<Record<DjCheer, number>>({ fire: 0, tomato: 0, drop: 0 });
  const sending = useRef(false);
  useEffect(() => {
    const id = window.setInterval(async () => {
      const q = queued.current;
      if (sending.current || q.fire + q.tomato + q.drop === 0) return;
      const pack = { fire: Math.min(20, q.fire), tomato: Math.min(20, q.tomato), drop: Math.min(20, q.drop) };
      for (const k of ["fire", "tomato", "drop"] as DjCheer[]) q[k] -= pack[k];
      sending.current = true;
      const ok = await game({ type: "cheer", ...pack }, true);
      sending.current = false;
      if (!ok && sRef.current.phase === "set") for (const k of ["fire", "tomato", "drop"] as DjCheer[]) q[k] += pack[k];
    }, 600);
    return () => window.clearInterval(id);
  }, [game]);
  const sRef = useRef(s);
  sRef.current = s;
  const seq = useRef(0);
  const tap = (c: (typeof CHEERS)[number]) => {
    queued.current[c.kind]++;
    navigator.vibrate?.(15);
    if (reduce) return;
    const f = { id: ++seq.current, emoji: c.emoji, x: Math.round(Math.random() * 80 + 10) };
    setFloats((cur) => [...cur.slice(-14), f]);
    window.setTimeout(() => setFloats((cur) => cur.filter((i) => i.id !== f.id)), 1200);
  };
  const mine = s.requests.filter((r) => r.from === view.me);
  const live = s.phase === "set";
  return (
    <>
      <Header s={s} now={now} />
      <div className="grid justify-items-center gap-2 text-center">
        <div className="relative">
          <Piece kind={dj.piece} accessory={dj.accessory} size={88} />
          <span className="absolute -top-1 -right-3 text-[30px]" aria-hidden="true">
            🎧
          </span>
        </div>
        <h1>{live ? `${dj.name} está tocando!` : `${dj.name} vai tocar`}</h1>
        <p className="text-[var(--fg-2)]">{live ? "Reaja ao set: o DJ vê tudo na mesa." : "Prepare o pedido de música enquanto o DJ monta o set."}</p>
      </div>
      {live && (
        <div className="grid grid-cols-2 gap-2 rounded-[18px] border-2 border-[var(--line)] bg-[var(--card)] p-3 text-center">
          <div>
            <p className="font-display text-[28px] font-extrabold tabular-nums">{s.live.peak}%</p>
            <p className="text-[13px] text-[var(--fg-2)]">pista mais quente</p>
          </div>
          <div>
            <p className="font-display text-[28px] font-extrabold tabular-nums">{s.live.drops}</p>
            <p className="text-[13px] text-[var(--fg-2)]">{s.live.drops === 1 ? "drop" : "drops"}</p>
          </div>
        </div>
      )}
      <div className="relative grid gap-2.5">
        {CHEERS.map((c) => (
          <button
            key={c.kind}
            disabled={!live}
            className={`h-[68px] rounded-[20px] font-display text-[22px] font-extrabold shadow-[0_4px_0_rgba(0,0,0,.25)] active:translate-y-[3px] active:shadow-none disabled:opacity-40 ${c.cls}`}
            onClick={() => tap(c)}
          >
            {c.emoji} {c.label}
          </button>
        ))}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <AnimatePresence>
            {floats.map((f) => (
              <motion.span key={f.id} className="absolute bottom-2 text-[30px]" style={{ left: `${f.x}%` }} initial={{ y: 0, opacity: 1 }} animate={{ y: -180, opacity: 0 }} transition={{ duration: 1.1, ease: "easeOut" }}>
                {f.emoji}
              </motion.span>
            ))}
          </AnimatePresence>
        </div>
      </div>
      <form
        className="grid gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          game({ type: "request", text });
          setText("");
        }}
      >
        <label className="text-[15px] font-semibold" htmlFor="dj-pedido">
          Pedir uma música
        </label>
        <div className="flex gap-2">
          <input id="dj-pedido" className="input min-w-0 flex-1" maxLength={DJ_REQUEST_MAX} placeholder="Ex.: Evidências" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn btn-gema w-auto shrink-0 px-5" disabled={!text.trim()}>
            Pedir
          </button>
        </div>
      </form>
      {mine.length > 0 && (
        <ul className="grid gap-1.5" aria-label="Seus pedidos">
          {mine.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-2 rounded-[12px] border-2 border-[var(--line)] bg-[var(--card)] px-3 py-2 text-[14px]">
              <span className="min-w-0 truncate">🎵 {r.text}</span>
              <b className={r.status === "aceito" ? "text-[var(--color-ok)]" : r.status === "recusado" ? "text-[var(--fg-2)]" : ""}>{r.status === "aceito" ? "Vai tocar!" : r.status === "recusado" ? "Fica pra próxima" : "Esperando o DJ"}</b>
            </li>
          ))}
        </ul>
      )}
      {view.me === view.hostId && live && (
        <button className="py-2 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => game({ type: "end-set" })}>
          Encerrar o set de {dj.name}
        </button>
      )}
    </>
  );
}

/* ---------- nota da galera ---------- */

function Vote({ view, room, s, now }: P) {
  const game = useGame({ view, room });
  const dj = finder(s.players)(s.dj);
  const total = s.players.length - 1;
  if (s.dj === view.me)
    return (
      <>
        <Header s={s} now={now} />
        <div className="grid justify-items-center gap-3 text-center">
          <p className="text-[56px]" aria-hidden="true">🤞</p>
          <h1>A galera está dando a nota</h1>
          <p className="text-[var(--fg-2)]">
            {s.voted} de {total} já votaram.
          </p>
        </div>
      </>
    );
  return (
    <>
      <Header s={s} now={now} />
      <div className="grid justify-items-center gap-3 text-center">
        <Piece kind={dj.piece} accessory={dj.accessory} size={72} />
        <h1>Que nota o set de {dj.name} merece?</h1>
        <div className="flex gap-1.5" role="radiogroup" aria-label="Nota de 1 a 5 estrelas">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              role="radio"
              aria-checked={s.myVote === n}
              aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`}
              className={`text-[48px] leading-none transition-transform active:scale-90 ${s.myVote !== null && n <= s.myVote ? "" : "opacity-30 grayscale"}`}
              onClick={() => game({ type: "vote", stars: n })}
            >
              ⭐
            </button>
          ))}
        </div>
        <p className="text-[var(--fg-2)]">{s.myVote ? `Você deu ${s.myVote}. Dá para mudar até todo mundo votar (${s.voted} de ${total}).` : "Toque nas estrelas."}</p>
      </div>
    </>
  );
}

/* ---------- resultado do set ---------- */

function SetResult({ view, room, s, now }: P) {
  const game = useGame({ view, room });
  useTone("noite");
  const set = s.sets[s.sets.length - 1] as DjSet | undefined;
  if (!set) return null;
  const dj = finder(s.players)(set.dj);
  const last = s.turn + 1 >= s.order.length;
  return (
    <>
      <Header s={s} now={now} />
      <div className="grid justify-items-center gap-2 text-center">
        <Piece kind={dj.piece} accessory={dj.accessory} size={84} />
        <h1>Set de {dj.name}</h1>
        <p className="font-display text-[44px] font-extrabold" aria-label={`Nota ${set.stars}`}>
          {set.stars > 0 ? `${set.stars.toLocaleString("pt-BR")} ⭐` : "sem nota"}
        </p>
        <p className="text-[var(--fg-2)]">
          {set.votes} {set.votes === 1 ? "voto" : "votos"}
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2 text-center">
        {[
          [`${set.crowd.fire}`, "🔥 da galera"],
          [`${set.crowd.tomato}`, "🍅 tomates"],
          [`${set.live.peak}%`, "pista mais quente"],
          [`${set.live.drops}`, set.live.drops === 1 ? "drop" : "drops"],
        ].map(([v, l]) => (
          <li key={l} className="rounded-[16px] border-2 border-[var(--line)] bg-[var(--card)] p-2">
            <p className="font-display text-[24px] font-extrabold tabular-nums">{v}</p>
            <p className="text-[13px] text-[var(--fg-2)]">{l}</p>
          </li>
        ))}
      </ul>
      <p className="text-center text-[18px]">
        <b>+{set.gained} pontos</b> para {dj.name}
      </p>
      {view.me === view.hostId ? (
        <button className="btn btn-gema" onClick={() => game({ type: "next" })}>
          {last ? "Ver o placar final" : `Próximo DJ: ${finder(s.players)(s.order[s.turn + 1]!).name}`}
        </button>
      ) : (
        <p className="text-center text-[14px] text-[var(--fg-2)]">{last ? "Placar final já já." : "O próximo DJ entra já já."}</p>
      )}
    </>
  );
}
