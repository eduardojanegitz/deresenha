"use client";

import { joinNames } from "@/engine/core";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import { cardStrength, isManilha, STAKES, SUIT_SYMBOL, TRUCO_SAYS, TRUCO_SIGNALS, type TrucoView } from "@/engine/truco";
import { useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { EndButtons, Shell, useCommon, type Common } from "./ExtraRooms";
import { finder } from "./FestaRooms";
import type { Room } from "./RoomScreen";
import type { RoomView } from "@/rooms/room";

/* Mesa de truco: placar de feijões, mesa de bar, cartas na mão, TRUCO! na tela de todo mundo,
   sinais secretos para o parceiro e falas para provocar. Motor em src/engine/truco.ts. */

const FELT = "radial-gradient(120% 90% at 50% 38%, #2f8f5b 0%, #1f6d45 55%, #164f33 100%)";
const RIM = "#6a3f22";
const BEAN = "#8a4b26";
const STAKE_NAME: Record<number, string> = { 3: "TRUCO!", 6: "SEIS!", 9: "NOVE!", 12: "DOZE!" };
const nextStake = (v: number) => STAKES[STAKES.indexOf(v) + 1] ?? null;
const BUBBLE_MS = 3800;

/** Relógio da jogada: segundos que faltam e aviso de tempo esgotado ao servidor (sem tique-taque alto). */
function useClock(view: RoomView, room: Room, tickForMe: boolean) {
  const [now, setNow] = useState(() => room.serverNow());
  const sent = useRef<number | null>(null);
  const { play } = useSound();
  const lastSec = useRef(-1);
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = room.serverNow();
      setNow(t);
      const deadline = view.deadline;
      if (!deadline) return;
      const ms = deadline - t;
      const sec = Math.max(0, Math.ceil(ms / 1000));
      if (tickForMe && sec !== lastSec.current && sec <= 5 && sec > 0) play("tick");
      lastSec.current = sec;
      const grace = view.me === view.hostId ? 250 : 2500;
      if (ms < -grace && sent.current !== deadline) {
        sent.current = deadline;
        room.act({ type: "time-up" }, { quiet: true });
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [view.deadline, view.me, view.hostId, room, play, tickForMe]);
  const left = view.deadline ? Math.max(0, Math.ceil((view.deadline - now) / 1000)) : null;
  return { now, left };
}

/** Tela de computador (a partir de 1024 px): mesa grande e lado a lado. */
function useWide() {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}

/* ---------- cartas ---------- */

const RANK_LABEL: Record<string, string> = { Q: "Q", J: "J", K: "K", A: "A" };
function Card({ card, size = "md", glow, tag, covered, onClick, lifted, dim, label }: { card: string | null; size?: "sm" | "md" | "lg" | "xl"; glow?: boolean; tag?: string | null; covered?: boolean; onClick?: () => void; lifted?: boolean; dim?: boolean; label?: string }) {
  const dims = size === "xl" ? "w-[104px] h-[150px] rounded-[16px]" : size === "lg" ? "w-[88px] h-[128px] rounded-[14px]" : size === "md" ? "w-[56px] h-[82px] rounded-[10px]" : "w-[40px] h-[58px] rounded-[8px]";
  const face = card && !covered;
  const red = face && (card[1] === "c" || card[1] === "o");
  const rank = face ? (RANK_LABEL[card[0]!] ?? card[0]) : "";
  const suit = face ? SUIT_SYMBOL[card[1]!] : "";
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      aria-label={label ?? (face ? `${rank} de ${suit}` : "carta virada")}
      className={`relative shrink-0 ${dims} select-none ${onClick ? "cursor-pointer" : ""} transition-transform duration-150 ${lifted ? "-translate-y-4" : ""} ${dim ? "opacity-45" : ""}`}
      style={{
        boxShadow: glow ? "0 0 0 3px #ffd34d, 0 0 18px 2px rgba(255,211,77,.65)" : "0 3px 0 rgba(0,0,0,.28)",
        background: face ? "#fffdf7" : `repeating-linear-gradient(45deg, #c8304a 0 7px, #e04a62 7px 14px)`,
        border: face ? "1.5px solid #e6dccb" : "3px solid #fffdf7",
      }}
    >
      {face && (
        <>
          <span className={`absolute top-1 left-1.5 leading-none font-black ${size === "xl" ? "text-[28px]" : size === "lg" ? "text-[24px]" : size === "md" ? "text-[17px]" : "text-[13px]"}`} style={{ color: red ? "#d22b3c" : "#1d1d24", fontFamily: "var(--font-display)" }}>
            {rank}
            <span className="block text-[0.8em]">{suit}</span>
          </span>
          <span className={`absolute inset-0 grid place-items-center ${size === "xl" ? "text-[54px]" : size === "lg" ? "text-[46px]" : size === "md" ? "text-[28px]" : "text-[20px]"}`} style={{ color: red ? "#d22b3c" : "#1d1d24" }}>
            {suit}
          </span>
        </>
      )}
      {tag && <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-[#ffd34d] px-1.5 text-[10px] leading-[16px] font-black whitespace-nowrap text-[#3a2600]">{tag}</span>}
    </Tag>
  );
}

/* ---------- placar de feijões ---------- */

function Beans({ n }: { n: number }) {
  return (
    <div className="grid grid-cols-6 gap-[3px]" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} className="size-[9px] rounded-full" style={{ background: i < n ? BEAN : "rgba(255,255,255,.14)", boxShadow: i < n ? "inset -1px -1px 0 rgba(0,0,0,.3)" : undefined }} />
      ))}
    </div>
  );
}

/* ---------- posições na mesa ---------- */

const SPOTS: Record<number, [number, number][]> = {
  2: [
    [50, 93],
    [50, 8],
  ],
  4: [
    [50, 93],
    [91, 50],
    [50, 8],
    [9, 50],
  ],
  6: [
    [50, 93],
    [90, 72],
    [88, 24],
    [50, 8],
    [12, 24],
    [10, 72],
  ],
};

export function TrucoRoom({ view, room }: Common) {
  const s = view.match!.state as TrucoView;
  const { game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const wide = useWide();
  useTone("noite");
  const P = finder([...s.players, ...s.audience]);
  const n = s.seats.length;
  const mySeat = s.seats.indexOf(view.me);
  const base = mySeat >= 0 ? mySeat : 0;
  const rel = (id: string) => (s.seats.indexOf(id) - base + n) % n;
  const spot = (id: string) => SPOTS[n]![rel(id)]!;
  const myTurn = s.turnId === view.me;
  const { now, left } = useClock(view, room, myTurn || (!!s.pending && s.pending.team !== s.myTeam && s.myTeam !== null));
  const [picked, setPicked] = useState<number | null>(null);
  const [panel, setPanel] = useState<"say" | "signal" | null>(null);
  const teamName = (t: 0 | 1) => (s.myTeam === null ? joinNames(s.seats.filter((_, i) => i % 2 === t).map((id) => P(id).name)) : t === s.myTeam ? "Nós" : "Eles");
  const manilhaOf = (c: string | null) => !!c && isManilha(c, s.config.variant, s.vira);
  const isZapCard = (c: string | null) => !!c && manilhaOf(c) && cardStrength(c, s.config.variant, s.vira) === 103;
  const tagOf = (c: string | null) => (isZapCard(c) ? "ZAP" : manilhaOf(c) ? "manilha" : null);

  // Som e vibração nos momentos grandes.
  const pendKey = s.pending ? `${s.hand}-${s.pending.to}` : null;
  useEffect(() => {
    if (!pendKey) return;
    play("reveal");
    navigator.vibrate?.([90, 50, 180]);
  }, [pendKey, play]);
  const roundsLen = s.rounds.length;
  const lastRound = s.rounds[roundsLen - 1];
  useEffect(() => {
    if (!lastRound || s.myTeam === null) return;
    play(lastRound.winner === null ? "tap" : lastRound.winner === s.myTeam ? "hit" : "miss");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundsLen, s.hand]);
  useEffect(() => {
    if (s.phase === "end") play(s.myTeam === null || s.teamScores[s.myTeam] >= 12 ? "win" : "miss");
  }, [s.phase, play, s.myTeam, s.teamScores]);
  useEffect(() => setPicked(null), [s.hand, roundsLen, s.turnId]);

  const act = (a: { type: string } & Record<string, unknown>) => game(a, true);
  const send = (index: number, covered: boolean) =>
    act({ type: "play", index, covered }).then((ok) => {
      if (ok) {
        setPicked(null);
        play("tap");
      }
    });

  /* ----- fim de partida ----- */
  if (s.phase === "end") {
    const win: 0 | 1 = s.teamScores[0] >= s.teamScores[1] ? 0 : 1;
    const st = s.stats!;
    const top = (rec: Record<string, number>) => {
      const max = Math.max(0, ...Object.values(rec));
      return max > 0 ? { ids: Object.keys(rec).filter((id) => rec[id] === max), max } : null;
    };
    const awards = [
      { t: "Trucador oficial", e: "📣", r: top(st.trucos), u: ["truco", "trucos"] },
      { t: "Galinha da mesa", e: "🐔", r: top(st.runs), u: ["corrida", "corridas"] },
      { t: "Rei do zap", e: "♣️", r: top(st.zaps), u: ["zap", "zaps"] },
      { t: "Matador de vaza", e: "🗡️", r: top(st.vazas), u: ["vaza", "vazas"] },
    ].filter((a) => a.r);
    return (
      <Shell view={view} room={room} phaseKey="end">
        <div className="mx-auto grid w-full max-w-[560px] gap-5">
        <div className="grid justify-items-center gap-2 text-center">
          <p className="font-display text-[clamp(34px,11vw,52px)] leading-none font-black">{s.myTeam === null ? `${teamName(win)} venceram!` : win === s.myTeam ? "Nós ganhamos!" : "Eles ganharam!"}</p>
          <p className="num text-[28px]">
            {s.teamScores[win]} × {s.teamScores[win === 0 ? 1 : 0]}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {s.seats
              .filter((_, i) => i % 2 === win)
              .map((id) => {
                const p = P(id);
                return (
                  <motion.span key={id} initial={reduce ? false : { scale: 0.3 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 280, damping: 12 }} className="grid justify-items-center gap-1 font-bold">
                    <Piece kind={p.piece} accessory={p.accessory} size={64} mood="happy" alive />
                    {id === view.me ? "Você" : p.name}
                  </motion.span>
                );
              })}
          </div>
        </div>
        {awards.length > 0 && (
          <ul className="grid gap-2">
            {awards.map((a) => (
              <li key={a.t} className="card flex items-center gap-3 rounded-[18px] px-4 py-3">
                <span className="text-[28px]">{a.e}</span>
                <span className="grid">
                  <b>{a.t}</b>
                  <span className="text-[14.5px] text-[var(--fg-2)]">
                    {joinNames(a.r!.ids.map((id) => (id === view.me ? "Você" : P(id).name)))} · {a.r!.max} {a.r!.max === 1 ? a.u[0] : a.u[1]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        <EndButtons view={view} room={room} />
        </div>
      </Shell>
    );
  }

  /* ----- placar ----- */
  const score = (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-[20px] px-3 py-2.5" style={{ background: "#1c2420", boxShadow: "inset 0 0 0 2px rgba(255,255,255,.08)" }}>
      {(s.myTeam === 1 ? ([1, 0] as const) : ([0, 1] as const)).map((t, side) => (
        <div key={t} className={`grid gap-1 ${side === 1 ? "order-3 justify-items-end text-right" : "justify-items-start"}`}>
          <span className="max-w-full truncate text-[13px] font-bold text-white/75">{teamName(t)}</span>
          <span className="num text-[30px] leading-none text-white">{s.teamScores[t]}</span>
          <Beans n={s.teamScores[t]} />
        </div>
      ))}
      <div className="order-2 grid justify-items-center gap-0.5">
        <span className="rounded-full bg-[#ffd34d] px-3 py-1 text-[15px] font-black text-[#3a2600]">vale {s.stake}</span>
        <span className="text-[11.5px] font-semibold text-white/60">mão {s.hand}</span>
      </div>
    </div>
  );

  /* ----- mesa ----- */
  const showing = s.table.length > 0 ? s.table : (lastRound?.plays ?? []);
  const fading = s.table.length === 0 && !!lastRound;
  const roundNote = fading && lastRound ? (lastRound.winner === null ? "Cangou!" : `${lastRound.topId === view.me ? "Você" : P(lastRound.topId).name} levou`) : null;
  const table = (
    <div className="relative mx-auto aspect-square w-full max-w-[420px] rounded-[36px] p-[10px] lg:max-w-[min(760px,calc(100dvh-140px))] lg:rounded-[48px] lg:p-[16px]" style={{ background: RIM, boxShadow: "inset 0 -6px 0 rgba(0,0,0,.25), 0 10px 24px rgba(0,0,0,.25)" }}>
      <div className="relative size-full overflow-hidden rounded-[28px] lg:rounded-[36px]" style={{ background: FELT, boxShadow: "inset 0 0 0 2px rgba(255,255,255,.07), inset 0 0 40px rgba(0,0,0,.35)" }}>
        {/* vira / manilha */}
        <div className="absolute top-1/2 left-1/2 grid -translate-x-1/2 -translate-y-1/2 justify-items-center gap-1 opacity-90">
          {s.vira ? (
            <>
              <Card card={s.vira} size={wide ? "md" : "sm"} label={`Vira: ${s.vira}`} />
              <span className="rounded-full bg-black/30 px-2 text-[11px] font-bold whitespace-nowrap text-white">manilha {s.manilha}</span>
            </>
          ) : (
            <span className="rounded-full bg-black/30 px-2.5 py-1 text-center text-[11px] leading-tight font-bold text-white">
              4♣ 7♥ A♠ 7♦
              <br />
              manilhas
            </span>
          )}
        </div>
        {/* cartas na mesa */}
        <AnimatePresence>
          {showing.map((p, i) => {
            const [x, y] = spot(p.playerId);
            const cx = 50 + (x - 50) * 0.5;
            const cy = 50 + (y - 50) * 0.5;
            const won = fading && lastRound?.winner !== null && lastRound?.topId === p.playerId;
            return (
              <motion.div
                key={`${s.hand}-${fading ? roundsLen : roundsLen + 1}-${p.playerId}`}
                className="absolute"
                style={{ left: `${cx}%`, top: `${cy}%`, zIndex: i + 1 }}
                initial={reduce ? false : { x: `${(x - cx) * 3}px`, y: `${(y - cy) * 3}px`, opacity: 0, scale: 0.6, translateX: "-50%", translateY: "-50%" }}
                animate={{ x: 0, y: 0, opacity: fading && !won ? 0.55 : 1, scale: won ? 1.12 : 1, translateX: "-50%", translateY: "-50%", rotate: (i % 2 ? 1 : -1) * 6 }}
                exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: "spring", stiffness: 320, damping: 24 }}
              >
                <Card card={p.card} size={wide ? "lg" : "md"} covered={p.covered} glow={!!p.card && manilhaOf(p.card)} tag={p.covered ? null : tagOf(p.card)} />
              </motion.div>
            );
          })}
        </AnimatePresence>
        {roundNote && s.phase === "play" && (
          <motion.span key={`note-${roundsLen}-${s.hand}`} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute top-1/2 left-1/2 z-[15] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ffd34d] px-3.5 py-1.5 text-[16px] font-black lg:px-5 lg:py-2 lg:text-[22px] whitespace-nowrap text-[#3a2600] shadow-lg">
            {roundNote}
          </motion.span>
        )}
        {/* lugares */}
        {s.seats.map((id) => {
          const [x, y] = spot(id);
          const p = P(id);
          const turn = s.turnId === id;
          const say = s.says[id];
          const sig = s.signals[id];
          const showSay = say && now - say.at < BUBBLE_MS;
          const showSig = sig && now - sig.at < BUBBLE_MS && id !== view.me;
          const won = s.rounds.filter((r) => r.topId === id && r.winner !== null).length;
          return (
            <div key={id} className="absolute grid -translate-x-1/2 -translate-y-1/2 justify-items-center" style={{ left: `${x}%`, top: `${y}%`, zIndex: 20 }}>
              <div className={`relative grid place-items-center rounded-full p-0.5 ${turn ? "bg-[#ffd34d]" : ""}`} style={{ boxShadow: turn ? "0 0 14px 2px rgba(255,211,77,.7)" : undefined }}>
                <Piece kind={p.piece} accessory={p.accessory} size={wide ? (rel(id) === 0 ? 44 : 56) : rel(id) === 0 ? 30 : 36} mood={s.last?.ranId === id ? "sad" : turn ? "sus" : "neutral"} alive={turn} />
                {turn && left !== null && <span className="num absolute -right-3 -bottom-1 rounded-full bg-[#1c2420] px-1.5 text-[11px] text-white">{left}</span>}
              </div>
              <span className="max-w-[86px] truncate rounded-full bg-black/35 px-2 text-[11.5px] font-bold text-white lg:max-w-[140px] lg:px-3 lg:text-[15px]">
                {id === view.me ? "Você" : p.name}
                {n > 2 && <span className="ml-1 opacity-70">{s.seats.indexOf(id) % 2 === (s.myTeam ?? 0) ? "●" : "○"}</span>}
              </span>
              {rel(id) !== 0 && (
                <div className="mt-0.5 flex gap-[2px]">
                  {Array.from({ length: s.counts[id] ?? 0 }, (_, k) => (
                    <span key={k} className="h-[14px] w-[10px] rounded-[2px] border border-white/80 lg:h-[22px] lg:w-[16px] lg:rounded-[3px]" style={{ background: "repeating-linear-gradient(45deg,#c8304a 0 3px,#e04a62 3px 6px)" }} />
                  ))}
                </div>
              )}
              {won > 0 && <span className="text-[10px] text-[#ffd34d]">{"★".repeat(won)}</span>}
              <AnimatePresence>
                {(showSay || showSig) && (
                  <motion.span
                    key={showSay ? `say-${say!.at}` : `sig-${sig!.at}`}
                    initial={{ scale: 0.3, opacity: 0, y: 6 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className={`absolute bottom-full mb-1 max-w-[150px] rounded-[14px] px-2.5 py-1 text-center text-[12.5px] leading-tight font-bold shadow-lg lg:max-w-[220px] lg:px-3.5 lg:py-1.5 lg:text-[15px]`}
                    style={{ background: showSay ? "#fffdf7" : "#2b2440", color: showSay ? "#1d1d24" : "#fff", top: y < 30 ? "100%" : undefined, bottom: y < 30 ? "auto" : undefined, marginTop: y < 30 ? 4 : undefined }}
                  >
                    {showSay ? TRUCO_SAYS[say!.idx] : sig!.idx >= 0 ? `🤫 ${TRUCO_SIGNALS[sig!.idx]}` : "🤫👀 fez um sinal"}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );

  /* ----- faixa de status ----- */
  let banner: React.ReactNode = null;
  if (s.phase === "hand-end" && s.last) {
    const l = s.last;
    const mine = s.myTeam !== null && l.winner === s.myTeam;
    const who = l.winner === null ? "" : s.myTeam === null ? teamName(l.winner) : mine ? "Nós" : "Eles";
    const text =
      l.reason === "tie" ? "Cangou tudo! Ninguém pontua." : l.reason === "ran" || l.reason === "eleven-ran" ? `${l.ranId === view.me ? "Você" : P(l.ranId ?? "").name} correu! 🐔 ${who} ${who === "Nós" ? "levamos" : "levam"} +${l.points}` : `${who} ${who === "Nós" ? "levamos" : "levaram"} +${l.points}${l.points >= 3 ? " 🔥" : ""}`;
    banner = (
      <motion.div key={`end-${s.hand}`} initial={reduce ? false : { y: 20, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} className={`rounded-[22px] px-4 py-3 text-center ${mine ? "bg-[var(--color-ok)]" : "bg-[#ffd34d]"} text-[#1d1d24]`}>
        <p className="font-display text-[22px] leading-tight font-black">{text}</p>
        <p className="text-[13px] font-semibold opacity-70">Próxima mão em {left ?? 0}…</p>
      </motion.div>
    );
  } else if (s.phase === "eleven") {
    banner =
      s.myTeam === s.elevenTeam ? null : (
        <div className="rounded-[22px] bg-[#2b2440] px-4 py-3 text-center text-white">
          <p className="font-display text-[20px] font-black">Mão de onze!</p>
          <p className="text-[14.5px] opacity-80">{s.myTeam === null ? `${teamName(s.elevenTeam!)} estão` : "Eles estão"} decidindo se jogam (vale 3) ou correm.</p>
        </div>
      );
  } else if (s.iron && s.phase === "play") {
    banner = <p className="rounded-full bg-[#2b2440] px-3 py-1.5 text-center text-[14px] font-bold text-white">Mão de ferro! Ninguém vê as próprias cartas.</p>;
  } else if (s.pending && s.myTeam === s.pending.team) {
    banner = <p className="rounded-full bg-[#ffd34d] px-3 py-1.5 text-center text-[15px] font-black text-[#3a2600]">Pediu {s.pending.to}! Esperando eles responderem…</p>;
  } else if (s.phase === "play" && s.turnId && !myTurn) {
    banner = <p className="text-center text-[15px] font-semibold text-[var(--fg-2)]">Vez de {P(s.turnId).name}</p>;
  }

  /* ----- resposta ao truco ----- */
  const mustAnswer = !!s.pending && s.myTeam !== null && s.myTeam !== s.pending.team && s.phase === "play";
  const flash = s.pending && (
    <AnimatePresence>
      <motion.div
        key={pendKey}
        className="pointer-events-none fixed inset-0 z-40 grid place-items-center"
        initial={{ opacity: 1 }}
        animate={{ opacity: 0 }}
        transition={{ delay: 1.1, duration: 0.4 }}
        aria-hidden="true"
      >
        <motion.span
          initial={reduce ? false : { scale: 3, rotate: -14 }}
          animate={reduce ? undefined : { scale: [3, 1, 1.08, 1], rotate: [-14, -6, -9, -6], x: [0, -8, 8, -5, 5, 0] }}
          transition={{ duration: 0.7 }}
          className="font-display text-[clamp(64px,22vw,140px)] leading-none font-black text-[#ffd34d]"
          style={{ WebkitTextStroke: "4px #7a1424", textShadow: "0 8px 0 #7a1424" }}
        >
          {STAKE_NAME[s.pending.to]}
        </motion.span>
      </motion.div>
    </AnimatePresence>
  );
  const answerBox = mustAnswer && s.pending && (
    <motion.div initial={reduce ? false : { y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="grid gap-2.5 rounded-[24px] bg-[#7a1424] p-4 text-white" role="alertdialog" aria-label="Responder o truco">
      <p className="text-center font-display text-[22px] leading-tight font-black">
        {P(s.pending.by).name} pediu {STAKE_NAME[s.pending.to]?.replace("!", "")}! {left !== null && <span className="num text-[16px] opacity-70">{left}s</span>}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn min-h-[58px] bg-[var(--color-ok)] text-[19px] text-[#1d1d24]" onClick={() => act({ type: "answer", choice: "accept" }).then((ok) => ok && play("confirm"))}>
          Aceito!
        </button>
        <button className="btn min-h-[58px] bg-white/15 text-[19px] text-white" onClick={() => act({ type: "answer", choice: "run" })}>
          Corro 🐔
        </button>
      </div>
      {nextStake(s.pending.to) && (
        <button className="btn min-h-[58px] bg-[#ffd34d] text-[22px] font-black text-[#3a2600]" onClick={() => act({ type: "answer", choice: "raise" })}>
          {STAKE_NAME[nextStake(s.pending.to)!]}
        </button>
      )}
    </motion.div>
  );

  /* ----- mão de onze (time com 11) ----- */
  const elevenBox = s.phase === "eleven" && s.myTeam === s.elevenTeam && (
    <div className="grid gap-3 rounded-[24px] bg-[#2b2440] p-4 text-white">
      <p className="text-center font-display text-[22px] font-black">Mão de onze! Joga ou corre?</p>
      {s.partnerCards &&
        Object.entries(s.partnerCards).map(([id, cards]) => (
          <div key={id} className="grid justify-items-center gap-1.5">
            <span className="text-[14px] font-bold opacity-80">Cartas de {P(id).name}</span>
            <div className="flex gap-2">
              {cards.map((c) => (
                <Card key={c} card={c} size="md" glow={manilhaOf(c)} tag={tagOf(c)} />
              ))}
            </div>
          </div>
        ))}
      <div className="grid grid-cols-2 gap-2">
        <button className="btn min-h-[56px] bg-[var(--color-ok)] text-[18px] text-[#1d1d24]" onClick={() => act({ type: "eleven", play: true })}>
          Jogar (vale 3)
        </button>
        <button className="btn min-h-[56px] bg-white/15 text-[18px] text-white" onClick={() => act({ type: "eleven", play: false })}>
          Correr (eles +1)
        </button>
      </div>
    </div>
  );

  /* ----- minha mão ----- */
  const canPlay = myTurn && s.phase === "play" && !s.pending;
  const hand = mySeat >= 0 && (
    <div className="grid gap-2">
      <div className="flex items-end justify-center gap-2.5 pt-4">
        {s.myCards.map((c, i) => (
          <motion.div key={`${s.hand}-${c ?? i}-${i}`} initial={reduce ? false : { y: 60, opacity: 0, rotate: (i - 1) * 8 }} animate={{ y: 0, opacity: 1, rotate: (i - 1) * 5 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 260, damping: 20 }}>
            <Card
              card={c}
              size={wide ? "xl" : "lg"}
              glow={manilhaOf(c)}
              tag={tagOf(c)}
              lifted={picked === i}
              dim={!canPlay && s.phase === "play"}
              label={c ? undefined : `Carta ${i + 1} (escondida)`}
              onClick={
                canPlay
                  ? () => {
                      if (picked === i) void send(i, false);
                      else setPicked(i);
                    }
                  : undefined
              }
            />
          </motion.div>
        ))}
      </div>
      {canPlay && (
        <div className="grid gap-2">
          {picked === null ? (
            <p className="text-center text-[15px] font-bold">
              Sua vez! Escolha uma carta{left !== null && <span className="num ml-1 text-[var(--fg-2)]">· {left}s</span>}
            </p>
          ) : (
            <div className={`grid gap-2 ${s.canCover ? "grid-cols-2" : ""}`}>
              <button className="btn btn-gema min-h-[54px] text-[18px]" onClick={() => void send(picked, false)}>
                Jogar
              </button>
              {s.canCover && (
                <button className="btn btn-ghost min-h-[54px] text-[16px]" onClick={() => void send(picked, true)}>
                  Jogar coberta
                </button>
              )}
            </div>
          )}
          {s.canTruco && (
            <motion.button
              className="btn min-h-[64px] text-[26px] font-black text-white"
              style={{ background: "#c8304a", boxShadow: "0 5px 0 #7a1424" }}
              animate={reduce ? undefined : { scale: [1, 1.04, 1] }}
              transition={{ duration: 1.1, repeat: Infinity }}
              onClick={() => act({ type: "truco" })}
            >
              {STAKE_NAME[nextStake(s.stake)!]}
            </motion.button>
          )}
        </div>
      )}
    </div>
  );

  /* ----- falas e sinais ----- */
  const canSignal = mySeat >= 0 && n > 2;
  const tools = (
    <div className="grid gap-2">
      <div className="flex justify-center gap-2">
        <button className={`chip ${panel === "say" ? "bg-[var(--color-gema)] text-[#1d1d24]" : ""}`} aria-expanded={panel === "say"} onClick={() => setPanel(panel === "say" ? null : "say")}>
          💬 Provocar
        </button>
        {canSignal && (
          <button className={`chip ${panel === "signal" ? "bg-[var(--color-gema)] text-[#1d1d24]" : ""}`} aria-expanded={panel === "signal"} onClick={() => setPanel(panel === "signal" ? null : "signal")}>
            🤫 Sinal pro parceiro
          </button>
        )}
      </div>
      {panel && (
        <div className="flex flex-wrap justify-center gap-1.5">
          {(panel === "say" ? TRUCO_SAYS : TRUCO_SIGNALS).map((t, i) => (
            <button
              key={t}
              className="chip text-[14px]"
              onClick={() => {
                void act({ type: panel, idx: i });
                setPanel(null);
              }}
            >
              {t}
            </button>
          ))}
          {panel === "signal" && <p className="w-full text-center text-[13px] text-[var(--fg-2)]">Só seu parceiro vê o sinal. Os adversários só veem que você fez um 👀</p>}
        </div>
      )}
    </div>
  );

  const audience = s.audience.length > 0 && (
    <div className="flex flex-wrap items-center justify-center gap-2 text-[13px]">
      <span className="font-bold text-[var(--fg-2)]">Plateia:</span>
      {s.audience.map((p) => {
        const say = s.says[p.id];
        return (
          <span key={p.id} className="inline-flex items-center gap-1 font-semibold">
            <Piece kind={p.piece} accessory={p.accessory} size={22} mood="happy" />
            {p.id === view.me ? "Você" : p.name}
            {say && now - say.at < BUBBLE_MS && <span className="rounded-full bg-[var(--card)] px-2">{TRUCO_SAYS[say.idx]}</span>}
          </span>
        );
      })}
    </div>
  );

  return (
    <Shell view={view} room={room} phaseKey={`truco-${s.hand > 0 ? "on" : "start"}`}>
      {flash}
      {/* Celular: tudo numa coluna. Computador: mesa grande à esquerda; placar, mão e botões à direita. */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8">
        <div className="lg:col-start-2 lg:row-start-1">{score}</div>
        <div className="lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:self-center">{table}</div>
        <div className="grid gap-5 lg:sticky lg:top-4 lg:col-start-2 lg:row-start-2">
          {banner}
          {answerBox}
          {elevenBox}
          {mySeat < 0 && <p className="text-center text-[15px] font-semibold text-[var(--fg-2)]">Você está na plateia desta partida. Provoque à vontade!</p>}
          {hand}
          {tools}
          {audience}
        </div>
      </div>
    </Shell>
  );
}
