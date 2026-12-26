"use client";

import { joinNames } from "@/engine/core";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Piece, type Mood } from "@/brand/Piece";
import { themeLabel } from "@/content/library";
import type { Player } from "@/engine/core";
import { RSP_TIMING, type RspAwardId, type RspView } from "@/engine/respostas";
import { line, type LineKind } from "@/games/respostas/lines";
import { Podium } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { useCommon, type Common } from "./ExtraRooms";

/**
 * Tela do Respostas Sem Perguntas. Só desenha o que o servidor manda: regras, pontos e prazos
 * moram em src/engine/respostas.ts. Daqui saem as ações (revelar, chutar, passar) e os avisos de
 * "o tempo acabou" / "fulano sumiu", que o servidor confere antes de aceitar.
 */

type W = RspView["words"][number];
const MODE_NAME = { classico: "Clássico", caos: "Caos", relampago: "Relâmpago" } as const;
const TILT = [-1.4, 0.9, -0.6, 1.5, -1, 0.5, 1.1, -0.8];

/* ---------- relógio do servidor ---------- */

function useClock({ view, room }: Common, mineToAct: boolean) {
  const [now, setNow] = useState(() => room.serverNow());
  const sent = useRef<number | null>(null);
  const lastTick = useRef(-1);
  const { play } = useSound();
  // O laço lê tudo por ref: `room` e a tela mudam a cada desenho e reiniciariam o temporizador.
  const live = useRef({ room, deadline: view.deadline, amHost: view.me === view.hostId, mineToAct, play });
  live.current = { room, deadline: view.deadline, amHost: view.me === view.hostId, mineToAct, play };
  useEffect(() => {
    const id = window.setInterval(() => {
      const { room, deadline, amHost, mineToAct, play } = live.current;
      const t = room.serverNow();
      setNow(t);
      if (!deadline) return;
      const sec = Math.ceil((deadline - t) / 1000);
      if (mineToAct && sec <= 3 && sec > 0 && sec !== lastTick.current) play("tick");
      lastTick.current = sec;
      // Prazo vencido: quem comanda avisa na hora; os outros, logo depois (caso ele esteja sem sinal).
      const grace = amHost ? 250 : 1800;
      if (t - deadline > grace && sent.current !== deadline) {
        sent.current = deadline;
        room.act({ type: "time-up" }, { quiet: true });
      }
    }, 200);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/* ---------- a frase ---------- */

function Word({ w, i, newest, pickable, selected, onPick, done }: { w: W; i: number; newest: boolean; pickable: boolean; selected: boolean; onPick: () => void; done: boolean }) {
  const reduce = useReducedMotion();
  const tilt = TILT[i % TILT.length]!;
  const punct = (t: string) => (t ? <span className="text-[var(--fg-2)]">{t}</span> : null);
  if (w.text !== null) {
    // Palavras que só apareceram no fim ficam em lilás: "era isso que faltava".
    const late = done && w.order === null;
    const bg = newest ? "var(--color-chiclete)" : late ? "var(--color-lilas)" : "var(--color-gema)";
    return (
      <span className="inline-flex items-baseline">
        {punct(w.pre)}
        <motion.span
          key="open"
          initial={reduce ? false : { rotateX: 90, scale: 1.18 }}
          animate={{ rotateX: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 18, delay: late && !reduce ? 0.04 * i : 0 }}
          className="rounded-[6px] px-[0.12em] [overflow-wrap:anywhere] text-[var(--color-tinta)]"
          style={{ background: `linear-gradient(transparent 14%, ${bg} 14%, ${bg} 90%, transparent 90%)`, rotate: `${tilt / 3}deg` }}        >
          {w.text}
        </motion.span>
        {punct(w.post)}
      </span>
    );
  }
  const width = `${Math.min(14, Math.max(1.1, w.len * 0.56 + 0.5))}em`;
  return (
    <span className="inline-flex items-center">
      {punct(w.pre)}
      <motion.button
        type="button"
        disabled={!pickable}
        onClick={onPick}
        aria-label={`Palavra ${i + 1}, escondida, ${w.len} ${w.len === 1 ? "letra" : "letras"}${selected ? ", escolhida: toque de novo para revelar" : ""}`}
        aria-pressed={pickable ? selected : undefined}
        whileHover={pickable && !reduce ? { y: -4, rotate: 0 } : undefined}
        whileTap={pickable && !reduce ? { scale: 0.94 } : undefined}
        animate={selected && !reduce ? { y: [-2, -6, -2] } : { y: 0 }}
        transition={selected ? { repeat: Infinity, duration: 0.9 } : { type: "spring", stiffness: 500, damping: 26 }}
        className={`rsp-bar relative inline-grid h-[1.05em] max-w-full place-items-center rounded-[0.22em] align-middle outline-offset-4 disabled:cursor-default ${pickable ? "cursor-pointer" : ""} ${selected ? "rsp-bar-on" : ""}`}
        style={{ width, rotate: `${tilt}deg` }}
      >
        {selected && <span className="font-display text-[0.55em] font-black text-[var(--color-tinta)]">?</span>}
      </motion.button>
      {punct(w.post)}
    </span>
  );
}

function Dossier({ v, question, pickable, selected, onPick, stamp }: { v: RspView; question: string | null; pickable: boolean; selected: number | null; onPick: (i: number) => void; stamp: string }) {
  const done = v.phase === "reveal" || v.phase === "end";
  const long = v.words.reduce((a, w) => a + w.len + 1, 0);
  const size = long > 70 ? "text-[clamp(20px,4.6vw,32px)]" : long > 45 ? "text-[clamp(22px,5.4vw,36px)]" : "text-[clamp(26px,6.6vw,44px)]";
  return (
    <section className="relative rounded-[30px] bg-[var(--card)] px-5 pt-6 pb-7 shadow-[0_6px_0_var(--line),inset_0_0_0_2.5px_var(--line)] sm:px-8" aria-label="Frase misteriosa">
      <span className="font-display absolute -top-3 right-5 rotate-[4deg] rounded-[10px] border-[2.5px] border-[var(--color-chiclete-d)] bg-[var(--card)] px-2.5 py-0.5 text-[15px] font-black text-[var(--color-chiclete-d)]" aria-hidden="true">
        {stamp}
      </span>
      <div className="mb-4 flex items-start gap-2 border-b-[2.5px] border-dashed border-[var(--line)] pb-3">
        <span className="font-display shrink-0 text-[17px] font-black text-[var(--fg-2)]">Pergunta:</span>
        <AnimatePresence mode="wait">
          {question ? (
            <motion.p key="q" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="font-display text-[clamp(18px,4.6vw,24px)] leading-snug font-black text-balance">
              {question}
            </motion.p>
          ) : (
            <motion.span key="x" className="font-display text-[17px] font-black tracking-[0.3em] text-[var(--color-lilas-d)]" aria-label="ainda secreta">
              ? ? ?
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <p className={`font-display ${size} flex flex-wrap items-center gap-x-[0.32em] gap-y-[0.38em] leading-[1.2] font-black [perspective:600px]`}>
        {v.words.map((w, i) => (
          <Word key={`${v.round}-${i}`} w={w} i={i} newest={!done && w.order === v.revealedCount && v.revealedCount > 0} pickable={pickable && w.text === null} selected={selected === i} onPick={() => onPick(i)} done={done} />
        ))}
      </p>
      <div className="mt-5 flex items-center gap-2" aria-label={`${v.revealedCount} de ${v.total} palavras à mostra`}>
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {v.words.map((w, i) => (
            <span key={i} className={`h-1.5 flex-1 rounded-full ${w.order !== null ? "bg-[var(--color-gema)]" : "bg-[var(--line)]"}`} />
          ))}
        </div>
        <span className="num text-[14px] text-[var(--fg-2)]">
          {v.revealedCount}/{v.total}
        </span>
      </div>
    </section>
  );
}

/* ---------- topo ---------- */

function TopStrip({ v, view, room, now }: Common & { v: RspView; now: number }) {
  const left = view.deadline ? Math.max(0, view.deadline - now) : null;
  const span = view.deadline ? Math.max(1, view.deadline - v.phaseAt) : 1;
  const frac = left === null ? 0 : Math.min(1, left / span);
  const low = left !== null && left <= 5000 && (v.phase === "pick" || v.phase === "guess" || v.phase === "final");
  return (
    <header className="grid gap-2">
      <div className="flex items-center gap-2 text-[14px] font-bold">
        <span className="font-display rounded-full bg-[var(--color-lilas)] px-3 py-1 text-[var(--color-tinta)]">
          Rodada {v.round} de {v.config.rounds}
        </span>
        <span className="truncate rounded-full border-2 border-[var(--line)] px-2.5 py-0.5 text-[var(--fg-2)]">{themeLabel(v.theme)}</span>
        <span className="hidden rounded-full border-2 border-[var(--line)] px-2.5 py-0.5 text-[var(--fg-2)] sm:inline">{MODE_NAME[v.config.mode]}</span>
        <span className="flex-1" />
        {/* O botão de som fica no topo do site, valendo para todos os jogos. */}
        <span className={`size-2.5 rounded-full ${room.conn === "ok" ? "bg-[var(--color-ok)]" : "animate-pulse bg-[var(--color-aviso)]"}`} role="img" aria-label={room.conn === "ok" ? "Conectado" : "Reconectando"} />
      </div>
      <div className="flex items-center gap-2.5" role="timer" aria-label={left === null ? "Sem prazo" : `${Math.ceil(left / 1000)} segundos`}>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--line)]">
          <div className={`h-full rounded-full ${low ? "bg-[var(--color-erro)]" : "bg-[var(--color-feltro)]"}`} style={{ width: `${frac * 100}%`, transition: "width .2s linear" }} />
        </div>
        <span className={`num w-8 text-right text-[18px] ${low ? "text-[var(--color-erro)]" : ""}`}>{left === null ? "" : Math.ceil(left / 1000)}</span>
      </div>
    </header>
  );
}

/* ---------- placar lateral ---------- */

function Players({ v, view, rush }: { v: RspView; view: Common["view"]; rush: boolean }) {
  const online = new Set(view.players.filter((p) => p.online && !p.left).map((p) => p.id));
  const rows = [...v.players].sort((a, b) => (v.scores[b.id] ?? 0) - (v.scores[a.id] ?? 0));
  const solved = new Set(v.solves.map((x) => x.id));
  return (
    <motion.ol layout className="grid gap-1.5">
      {rows.map((p, idx) => {
        const turn = v.turnId === p.id && (v.phase === "pick" || v.phase === "guess");
        const off = !online.has(p.id);
        const mood: Mood = off ? "sleep" : solved.has(p.id) ? "happy" : turn ? "wow" : rush ? "sus" : "neutral";
        const n = v.guessCounts[p.id] ?? 0;
        return (
          <motion.li layout key={p.id} className={`flex items-center gap-2.5 rounded-[16px] px-2.5 py-1.5 ${turn ? "bg-[var(--color-lilas-t)] text-[var(--color-tinta)] shadow-[inset_0_0_0_2.5px_var(--color-lilas-d)]" : ""} ${off ? "opacity-55" : ""}`}>
            <span className="num w-5 text-center text-[14px] text-[var(--fg-2)]">{idx + 1}º</span>
            <Piece kind={p.piece} accessory={p.accessory} mood={mood} size={34} alive={!off} />
            <span className="min-w-0 flex-1">
              <b className="block truncate">{p.id === view.me ? `${p.name} (você)` : p.name}</b>
              <span className="block text-[12.5px] font-semibold text-[var(--fg-2)]">
                {off ? "sem sinal" : solved.has(p.id) ? "acertou!" : turn ? (v.phase === "pick" ? "escolhendo palavra" : "pensando no chute") : n > 0 ? `${n} ${n === 1 ? "chute" : "chutes"}` : (v.streak[p.id] ?? 0) >= 2 ? `${v.streak[p.id]} seguidas 🔥` : " "}
              </span>
            </span>
            <span className="num text-[16px]">{(v.scores[p.id] ?? 0).toLocaleString("pt-BR")}</span>
          </motion.li>
        );
      })}
    </motion.ol>
  );
}

/* ---------- avisos rápidos ---------- */

type Toast = { key: number; text: string; tone: "ok" | "bad" | "info" };

function useFeed(v: RspView, me: string, name: (id: string | null) => string) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seen = useRef<number | null>(null);
  const { play } = useSound();
  const lastCount = useRef(v.revealedCount);
  useEffect(() => {
    if (v.revealedCount > lastCount.current) play("tap");
    lastCount.current = v.revealedCount;
  }, [v.revealedCount, play]);
  useEffect(() => {
    const top = v.events[v.events.length - 1]?.n ?? 0;
    if (seen.current === null || top < seen.current) {
      seen.current = top;
      return;
    }
    const fresh = v.events.filter((e) => e.n > (seen.current ?? 0));
    seen.current = top;
    const add: Toast[] = [];
    for (const e of fresh) {
      const who = e.by === me ? "Você" : name(e.by);
      const say = (kind: LineKind, prefix: string, tone: Toast["tone"]) => add.push({ key: e.n + v.round * 1000, text: `${prefix} ${line(kind)}`, tone });
      if (e.kind === "miss" && e.by !== me) say("miss", `${who} chutou e errou.`, "info");
      else if (e.kind === "leak" && e.by !== me) say("leak", `${who} mandou a resposta.`, "info");
      else if (e.kind === "pass") say("pass", `${who} passou.`, "info");
      else if (e.kind === "timeout" || (e.kind === "auto-reveal" && v.config.mode !== "relampago")) say("timeout", e.kind === "timeout" ? `${who} não chutou.` : "Ninguém escolheu, o jogo escolheu.", "info");
      else if (e.kind === "hit" && v.phase === "rush") {
        add.push({ key: e.n + v.round * 1000, text: e.by === me ? "Você acertou! Agora assista o desespero." : `${who} acertou! Ainda dá tempo, corre!`, tone: "ok" });
        if (e.by !== me) play("hit");
      } else if (e.kind === "final") add.push({ key: e.n + v.round * 1000, text: "Tudo à mostra. Último chute de cada um!", tone: "info" });
    }
    if (add.length === 0) return;
    setToasts((t) => [...t, ...add].slice(-3));
    add.forEach((a) => window.setTimeout(() => setToasts((t) => t.filter((x) => x.key !== a.key)), 3200));
  }, [v.events, v.round, v.phase, v.config.mode, me, name, play]);
  return toasts;
}

function Feed({ toasts }: { toasts: Toast[] }) {
  return (
    <div className="grid min-h-[30px] gap-1.5" role="status" aria-live="polite">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.p
            key={t.key}
            layout
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 30 }}
            className={`rounded-[14px] px-3.5 py-2 text-[15px] font-semibold ${t.tone === "ok" ? "bg-[var(--color-menta-t)] text-[var(--color-tinta)]" : "bg-[var(--color-sup-2)] text-[var(--color-tinta)]"}`}
          >
            {t.text}
          </motion.p>
        ))}
      </AnimatePresence>
    </div>
  );
}

/* ---------- campo de palpite ---------- */

function useDraft(code: string, round: number) {
  const key = `deresenha:rsp:${code}:${round}`;
  const [text, setText] = useState("");
  useEffect(() => {
    try {
      setText(sessionStorage.getItem(key) ?? "");
      // Rascunho de rodada passada não serve mais.
      for (let i = 0; i < sessionStorage.length; i++) {
        const k = sessionStorage.key(i);
        if (k && k.startsWith(`deresenha:rsp:${code}:`) && k !== key) sessionStorage.removeItem(k);
      }
    } catch {}
  }, [key, code]);
  const update = (t: string) => {
    setText(t);
    try {
      if (t) sessionStorage.setItem(key, t);
      else sessionStorage.removeItem(key);
    } catch {}
  };
  return [text, update] as const;
}

function canSendNow(v: RspView, me: string, now: number): { ok: boolean; why: string } {
  if (v.solves.some((x) => x.id === me)) return { ok: false, why: "Você já acertou esta." };
  if (v.phase === "final") return v.iGuessedThisTurn ? { ok: false, why: "Último chute dado. Agora é torcer." } : { ok: true, why: "" };
  if (v.config.mode === "classico") {
    if (v.turnId === me) return v.phase === "guess" ? { ok: true, why: "" } : { ok: false, why: "Primeiro revele uma palavra." };
    if (v.config.offTurn && (v.phase === "pick" || v.phase === "guess")) return v.iGuessedThisTurn ? { ok: false, why: "Você já chutou nesta vez." } : { ok: true, why: "" };
    return { ok: false, why: "Rascunho: só você vê. Ele sai na sua vez." };
  }
  if (!["pick", "guess", "flash", "rush"].includes(v.phase)) return { ok: false, why: "Segura o chute um instante." };
  if (v.myLeft === 0) return { ok: false, why: "Seus chutes desta rodada acabaram. Tem mais um no final." };
  if (v.myCooldownUntil && v.myCooldownUntil > now) return { ok: false, why: `Respira: ${Math.ceil((v.myCooldownUntil - now) / 1000)} s para o próximo chute.` };
  return { ok: true, why: "" };
}

function Dock({ v, view, room, now, selected, onConfirm, code }: Common & { v: RspView; now: number; selected: number | null; onConfirm: () => void; code: string }) {
  const { game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const [text, setText] = useDraft(code, v.round);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);
  const [shake, setShake] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const me = view.me;
  const myPick = v.turnId === me && v.phase === "pick";
  const myGuess = v.config.mode === "classico" && v.turnId === me && v.phase === "guess";
  const can = canSendNow(v, me, now);
  const solvedMe = v.solves.find((x) => x.id === me);
  const left = view.deadline ? view.deadline - now : null;

  // Chegou a hora de chutar: foco no campo, mas só com teclado físico (não abre o teclado do celular sozinho).
  useEffect(() => {
    if ((myGuess || (v.phase === "final" && !v.iGuessedThisTurn)) && window.matchMedia("(pointer: fine)").matches) input.current?.focus();
  }, [myGuess, v.phase, v.iGuessedThisTurn]);
  useEffect(() => setNote(null), [v.round]);

  const send = async () => {
    const t = text.trim();
    if (!t || !can.ok) return;
    const ok = await game({ type: "guess", text: t }, true);
    if (!ok) {
      setNote({ text: room.actionError ?? "Não deu para enviar. Tente de novo.", bad: true });
      return;
    }
    setText("");
  };

  // Resultado do meu último chute (o servidor guarda; aqui só mostra).
  const last = v.myGuesses[v.myGuesses.length - 1];
  const lastCount = useRef(v.myGuesses.length);
  useEffect(() => {
    if (v.myGuesses.length > lastCount.current && last) {
      if (last.ok) {
        play("hit");
        setNote({ text: v.revealedCount / Math.max(1, v.total) <= 0.4 ? line("fast") : line("hit"), bad: false });
      } else {
        play("miss");
        setShake((n) => n + 1);
        setNote({ text: last.why === "answer" ? line("leak") : line("miss"), bad: true });
      }
    }
    lastCount.current = v.myGuesses.length;
  }, [v.myGuesses.length, last, play, v.revealedCount, v.total]);

  const label = myPick
    ? selected === null
      ? "Toque numa tarja para escolher a palavra"
      : "Toque de novo na tarja ou confirme"
    : solvedMe
      ? `Você acertou! +${solvedMe.pts.toLocaleString("pt-BR")}`
      : can.ok
        ? v.phase === "final"
          ? "Último chute: qual é a pergunta?"
          : "Qual é a pergunta?"
        : can.why;
  const urgent = (myPick || myGuess) && left !== null && left <= 6000;
  const slow = useMemo(() => line("slow"), [v.turn]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="sticky bottom-0 z-30 -mx-4 bg-[var(--bg)] px-4 pt-2 pr-[72px] pb-[calc(12px+env(safe-area-inset-bottom))] sm:pr-[76px]">
      <div className="grid gap-2">
        <p className={`text-[14.5px] font-bold ${solvedMe ? "text-[var(--color-ok)]" : can.ok || myPick ? "" : "text-[var(--fg-2)]"}`}>
          {label}
          {urgent && !solvedMe && <span className="ml-1.5 font-semibold text-[var(--color-erro)]">{slow}</span>}
        </p>
        {myPick ? (
          <button className="btn btn-gema" disabled={selected === null || room.pending} onClick={onConfirm}>
            {selected === null ? "Escolha uma palavra" : `Revelar a palavra de ${v.words[selected]?.len ?? 0} ${(v.words[selected]?.len ?? 0) === 1 ? "letra" : "letras"}`}
          </button>
        ) : solvedMe ? null : (
          <motion.form
            key={shake}
            animate={shake && !reduce ? { x: [0, -8, 8, -5, 5, 0] } : {}}
            transition={{ duration: 0.35 }}
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <input
              ref={input}
              className="input min-w-0 flex-1"
              value={text}
              maxLength={140}
              autoComplete="off"
              enterKeyHint="send"
              placeholder={can.ok ? "Escreva a pergunta" : "Vá rascunhando aqui"}
              aria-label={can.ok ? "Seu palpite: qual é a pergunta?" : "Rascunho do palpite, só você vê"}
              onChange={(e) => setText(e.target.value)}
            />
            <button className="btn btn-gema w-auto shrink-0 px-4" disabled={!can.ok || !text.trim() || room.pending}>
              Chutar
            </button>
          </motion.form>
        )}
        {myGuess && (
          <button className="justify-self-start text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => game({ type: "skip", turn: v.turn }, true)}>
            Passar a vez sem chutar
          </button>
        )}
        <AnimatePresence>
          {note && (
            <motion.p initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`text-[15px] font-semibold ${note.bad ? "text-[var(--color-erro)]" : "text-[var(--color-ok)]"}`} role="status">
              {note.text}
            </motion.p>
          )}
        </AnimatePresence>
        {v.myGuesses.length > 0 && !solvedMe && (
          <p className="truncate text-[13px] text-[var(--fg-2)]">Seus chutes: {v.myGuesses.map((g) => `“${g.text}”`).join(" · ")}</p>
        )}
      </div>
    </div>
  );
}

/* ---------- fim da rodada ---------- */

function useStage(phaseAt: number, now: number) {
  const t = now - phaseAt;
  return t < 600 ? 0 : t < 1400 ? 1 : t < 2200 ? 2 : t < 3000 ? 3 : 4;
}

function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return setN(to);
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700);
      setN(Math.round(to * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, reduce]);
  return <>{n.toLocaleString("pt-BR")}</>;
}

function RoundReveal({ v, view, now, P }: { v: RspView; view: Common["view"]; now: number; P: (id: string) => Player }) {
  const stage = useStage(v.phaseAt, now);
  const winner = v.solves[0];
  const left = view.deadline ? Math.max(0, Math.ceil((view.deadline - now) / 1000)) : 0;
  const last = v.round >= v.config.rounds;
  const [say] = useState(() => (winner ? (winner.revealed / Math.max(1, v.total) <= 0.4 ? line("fast") : line("hit")) : line("nobody")));
  const gained = Object.fromEntries(v.solves.map((x) => [x.id, x.pts]));
  const guesses = v.allGuesses ?? [];
  return (
    <div className="grid gap-4">
      <AnimatePresence>
        {stage >= 2 && (
          <motion.div initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }} className={`flex items-center gap-3.5 rounded-[24px] px-4 py-3.5 ${winner ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "bg-[var(--color-tinta)] text-white"}`}>
            {winner ? <Piece kind={P(winner.id).piece} accessory={P(winner.id).accessory} mood="happy" size={58} alive /> : <Piece kind="meialua" mood="sad" size={58} />}
            <div className="min-w-0 flex-1">
              <b className="font-display block text-[clamp(20px,5vw,26px)] leading-tight font-black">
                {winner ? `${winner.id === view.me ? "Você matou" : `${P(winner.id).name} matou`} a pergunta` : "A pergunta venceu. A humanidade perdeu."}
              </b>
              <span className="text-[15px] font-semibold opacity-85">{winner ? `${say} Com ${winner.revealed} de ${v.total} palavras à mostra.` : say}</span>
            </div>
            {winner && (
              <span className="num shrink-0 text-[28px]">
                +<CountUp to={winner.pts} />
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      {stage >= 2 && winner && (winner.streak > 0 || winner.speed > 0 || v.solves.length > 1) && (
        <p className="text-[14.5px] font-semibold text-[var(--fg-2)]">
          {[`${winner.base} pela frase`, winner.streak ? `+${winner.streak} de sequência` : "", winner.speed ? `+${winner.speed} de rapidez` : "", ...v.solves.slice(1).map((x) => `${P(x.id).name} também acertou (+${x.pts})`)].filter(Boolean).join(", ")}
        </p>
      )}
      {stage >= 3 && guesses.length > 0 && (
        <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} aria-label="Chutes da rodada">
          <h2 className="mb-2 text-[18px]">Os chutes da rodada</h2>
          <ul className="flex flex-wrap gap-2">
            {guesses.map((g, i) => (
              <motion.li
                key={i}
                initial={{ opacity: 0, y: 8, rotate: 0 }}
                animate={{ opacity: 1, y: 0, rotate: TILT[i % TILT.length]! / 2 }}
                transition={{ delay: i * 0.05 }}
                className={`max-w-full rounded-[16px] border-[2.5px] px-3 py-1.5 text-[15px] ${g.ok ? "border-[var(--color-ok)] bg-[var(--color-menta-t)] text-[var(--color-tinta)]" : "border-[var(--line)] bg-[var(--card)]"}`}
              >
                <span className="[overflow-wrap:anywhere]">“{g.text}”</span>
                <span className="ml-1.5 text-[13px] font-bold text-[var(--fg-2)]">
                  {g.by === view.me ? "você" : P(g.by).name}
                  {g.ok ? " ✓" : g.why === "answer" ? " · mandou a resposta 🙈" : ""}
                </span>
              </motion.li>
            ))}
          </ul>
        </motion.section>
      )}
      {stage >= 4 && (
        <motion.section initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid gap-1.5" aria-label="Placar">
          {[...v.players]
            .sort((a, b) => (v.scores[b.id] ?? 0) - (v.scores[a.id] ?? 0))
            .map((p, i) => (
              <motion.div layout key={p.id} className="flex items-center gap-2.5">
                <span className="num w-6 text-[14px] text-[var(--fg-2)]">{i + 1}º</span>
                <Piece kind={p.piece} accessory={p.accessory} size={28} mood={gained[p.id] ? "happy" : "neutral"} />
                <b className="flex-1 truncate">{p.id === view.me ? "Você" : p.name}</b>
                {gained[p.id] ? <span className="num text-[14px] text-[var(--color-ok)]">+{gained[p.id]}</span> : null}
                <span className="num text-[16px]">{(v.scores[p.id] ?? 0).toLocaleString("pt-BR")}</span>
              </motion.div>
            ))}
        </motion.section>
      )}
      <p className="text-center text-[15px] font-semibold text-[var(--fg-2)]" role="timer">
        {last ? `Resultado final em ${left} s` : `Próxima rodada em ${left} s`}
      </p>
    </div>
  );
}

/* ---------- fim da partida ---------- */

const AWARD: Record<RspAwardId, { title: string; emoji: string; tone: string }> = {
  mestre: { title: "Mestre das Perguntas", emoji: "👑", tone: "var(--color-gema)" },
  detetive: { title: "O Detetive", emoji: "🔎", tone: "var(--color-lilas)" },
  vidente: { title: "O Vidente", emoji: "🔮", tone: "var(--color-ceu)" },
  estrategista: { title: "O Estrategista", emoji: "♟️", tone: "var(--color-menta)" },
  persistente: { title: "O Persistente", emoji: "🔁", tone: "var(--color-laranja)" },
  roteirista: { title: "O Roteirista", emoji: "✍️", tone: "var(--color-chiclete)" },
};

function shareText(v: RspView, code: string, P: (id: string) => Player) {
  const ranking = [...v.players].sort((a, b) => (v.scores[b.id] ?? 0) - (v.scores[a.id] ?? 0));
  const medal = ["🥇", "🥈", "🥉"];
  const rounds = v.history.map((h) => {
    const w = h.solves[0];
    const bar = Array.from({ length: h.total }, (_, i) => (w && i < w.revealed ? "🟨" : "⬛")).join("");
    return w ? `R${h.round} ${bar} ${P(w.id).name} (${w.revealed}/${h.total})` : `R${h.round} ${"⬛".repeat(h.total)} 💀 ninguém`;
  });
  return [`Respostas Sem Perguntas 🕵️ no DeResenha (sala ${code})`, ...ranking.slice(0, 3).map((p, i) => `${medal[i]} ${p.name} ${(v.scores[p.id] ?? 0).toLocaleString("pt-BR")}`), "", ...rounds].join("\n");
}

function EndScreen({ v, view, room, P }: Common & { v: RspView; P: (id: string) => Player }) {
  const { amHost, hostName } = useCommon({ view, room });
  const [copied, setCopied] = useState(false);
  const entries = v.players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: v.scores[p.id] ?? 0 }));
  const awards = v.awards ?? [];
  const share = async () => {
    const text = shareText(v, view.code, P);
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {}
  };
  return (
    <div className="grid gap-6">
      <div className="text-center">
        <h1>{v.ended === "abandoned" ? "A turma sumiu" : "Fim de jogo"}</h1>
        {v.ended === "abandoned" && <p className="muted mt-1">Ninguém voltou a tempo. O placar até aqui ficou guardado.</p>}
      </div>
      <Podium entries={entries} />
      {awards.length > 0 && (
        <section className="grid gap-2.5 sm:grid-cols-2" aria-label="Prêmios da partida">
          {awards.map((a, i) => (
            <motion.div key={a.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.08 }} className="flex items-center gap-3 rounded-[22px] bg-[var(--card)] px-4 py-3 shadow-[inset_0_0_0_2.5px_var(--line)]">
              <span className="grid size-12 shrink-0 place-items-center rounded-[16px] text-[26px]" style={{ background: AWARD[a.id].tone, rotate: `${TILT[i]}deg` }} aria-hidden="true">
                {AWARD[a.id].emoji}
              </span>
              <span className="min-w-0">
                <b className="font-display block text-[17px] font-black">{AWARD[a.id].title}</b>
                <span className="block truncate font-semibold">{joinNames(a.who.map((id) => (id === view.me ? "Você" : P(id).name)))}</span>
                <span className="block text-[13.5px] text-[var(--fg-2)]">{a.detail}</span>
              </span>
            </motion.div>
          ))}
        </section>
      )}
      {v.history.length > 0 && (
        <details className="card rounded-[22px] p-4">
          <summary className="cursor-pointer font-bold">As {v.history.length} perguntas da partida</summary>
          <ol className="mt-3 grid gap-2.5">
            {v.history.map((h) => (
              <li key={h.round} className="grid gap-1">
                <span className="font-semibold">{h.question}</span>
                <span className="text-[13.5px] text-[var(--fg-2)]">{h.solves[0] ? `${P(h.solves[0].id).name} acertou com ${h.solves[0].revealed} de ${h.total} palavras` : "Ninguém acertou"}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
      <div className="grid gap-2.5">
        {amHost ? (
          <>
            <button className="btn btn-gema" disabled={room.pending} onClick={() => room.act({ type: "rematch" })}>
              Jogar de novo com a turma
            </button>
            <button className="btn btn-ghost" onClick={() => room.act({ type: "back-to-lobby" })}>
              Mudar as configurações
            </button>
          </>
        ) : (
          <p className="muted text-center">Esperando {hostName} chamar a revanche.</p>
        )}
        <button className="btn btn-ghost" onClick={share}>
          {copied ? "Resultado copiado" : "Compartilhar resultado"}
        </button>
        <Link href="/jogos" className="text-center text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4">
          Ver outros jogos do DeResenha
        </Link>
      </div>
    </div>
  );
}

/* ---------- tela principal ---------- */

export function RespostasRoom({ view, room }: Common) {
  const v = view.match!.state as RspView;
  const { amHost, game } = useCommon({ view, room });
  const { play } = useSound();
  const me = view.me;
  const P = useMemo(() => {
    const map = new Map(v.players.map((p) => [p.id, p]));
    return (id: string) => map.get(id) ?? ({ id, name: "?", piece: "bolota" } as Player);
  }, [v.players]);
  const nameOf = useMemo(() => (id: string | null) => (id ? P(id).name : "O jogo"), [P]);
  const myTurnAct = v.turnId === me && (v.phase === "pick" || v.phase === "guess");
  const now = useClock({ view, room }, myTurnAct);
  const toasts = useFeed(v, me, nameOf);
  const [selected, setSelected] = useState<number | null>(null);
  const [rankOpen, setRankOpen] = useState(false);
  // Uma frase de espera por vez (sortear a cada desenho faria o texto trocar sem parar).
  const waiting = useMemo(() => line("waiting"), [v.turn]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setSelected(null), [v.turn]);

  // Sons de momentos grandes.
  const prevPhase = useRef(v.phase);
  useEffect(() => {
    if (prevPhase.current !== v.phase) {
      if (v.phase === "reveal") play(v.solves.length ? "reveal" : "miss");
      if (v.phase === "end") play("win");
      if (v.phase === "pick" && v.turnId === me) play("start");
    }
    prevPhase.current = v.phase;
  }, [v.phase, v.turnId, v.solves.length, me, play]);

  // Quem está na vez sumiu: o primeiro da turma com sinal pede para pular (o servidor confere).
  const onlineIds = view.players.filter((p) => p.online && !p.left && !p.watching).map((p) => p.id);
  const turnOff = !!v.turnId && (v.phase === "pick" || v.phase === "guess") && !onlineIds.includes(v.turnId);
  const iWatch = onlineIds.filter((id) => id !== v.turnId)[0] === me;
  const gameRef = useRef(game);
  gameRef.current = game;
  const roomRef = useRef(room);
  roomRef.current = room;
  useEffect(() => {
    if (!turnOff || !iWatch) return;
    const id = window.setTimeout(() => gameRef.current({ type: "skip-idle", turn: v.turn }, true), 2500);
    return () => window.clearTimeout(id);
  }, [turnOff, iWatch, v.turn]);

  // Quem comanda sumiu: o primeiro da lista com sinal assume sozinho (o servidor só deixa depois de um tempo).
  const hostOff = !view.players.find((p) => p.id === view.hostId)?.online;
  const iNextHost = onlineIds.filter((id) => id !== view.hostId)[0] === me;
  useEffect(() => {
    if (!hostOff || !iNextHost || amHost) return;
    const id = window.setInterval(() => roomRef.current.act({ type: "claim-host" }, { quiet: true }), 10_000);
    return () => window.clearInterval(id);
  }, [hostOff, iNextHost, amHost]);

  // Partida em espera: de tempos em tempos pergunta ao servidor se a turma voltou.
  useEffect(() => {
    if (v.phase !== "paused") return;
    const id = window.setInterval(() => gameRef.current({ type: "ping" }, true), 4000);
    return () => window.clearInterval(id);
  }, [v.phase]);

  const pick = (i: number) => {
    if (selected === i) {
      void confirm(i);
      return;
    }
    setSelected(i);
    play("tap");
  };
  const confirm = async (i = selected) => {
    if (i === null) return;
    const ok = await game({ type: "pick", index: i, turn: v.turn }, true);
    if (!ok) setSelected(null);
  };

  if (v.phase === "end") return <EndScreen v={v} view={view} room={room} P={P} />;

  const turnPlayer = v.turnId ? P(v.turnId) : null;
  const playing = v.phase === "pick" || v.phase === "guess" || v.phase === "flash" || v.phase === "final" || v.phase === "rush";
  const stamp = v.phase === "reveal" ? "Arquivo aberto" : v.phase === "intro" ? "Confidencial" : "Resposta";

  let banner: React.ReactNode = null;
  if (v.phase === "intro") {
    banner = (
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-3">
        {turnPlayer && <Piece kind={turnPlayer.piece} accessory={turnPlayer.accessory} mood="wow" size={48} alive />}
        <p className="font-display text-[20px] leading-tight font-black">
          {v.config.mode === "relampago" ? "Atenção: as palavras vão sair sozinhas!" : turnPlayer ? `${turnPlayer.id === me ? "Você começa" : `${turnPlayer.name} começa`} esta rodada.` : "Prepare-se."}
          <span className="block text-[15px] font-semibold text-[var(--fg-2)]">
            {themeLabel(v.theme)}, dedução {v.difficulty === "facil" ? "fácil" : v.difficulty === "medio" ? "média" : "difícil"}. {v.total} palavras escondidas.
          </span>
        </p>
      </motion.div>
    );
  } else if (v.phase === "paused") {
    const left = view.deadline ? Math.max(0, Math.ceil((view.deadline - now) / 1000)) : 0;
    const gone = v.players.filter((p) => !onlineIds.includes(p.id));
    banner = (
      <div className="flex items-center gap-3 rounded-[22px] bg-[var(--color-aviso)] px-4 py-3 text-[var(--color-tinta)]" role="status">
        <Piece kind="meialua" mood="sleep" size={48} />
        <p className="text-[15px] font-semibold">
          <b className="font-display block text-[19px] font-black">Partida em espera</b>
          Só você está conectado. Esperando {gone.map((p) => p.name).join(", ") || "a turma"} voltar por mais {left} s. Se ninguém voltar, a partida acaba com o placar de agora.
        </p>
      </div>
    );
  } else if (playing && v.phase !== "final") {
    const who = turnPlayer ? (turnPlayer.id === me ? "Sua vez" : `Vez de ${turnPlayer.name}`) : null;
    const doing =
      v.phase === "flash"
        ? "Uma palavra nova a cada instante. Chute quando souber!"
        : v.phase === "rush"
          ? "Alguém já acertou! Corre que ainda dá."
          : v.phase === "pick"
            ? turnPlayer?.id === me
              ? "Escolha uma palavra para revelar."
              : v.config.mode === "caos"
                ? "Chute quando quiser."
                : waiting
            : turnPlayer?.id === me
              ? v.config.mode === "classico"
                ? "Mande seu chute ou passe a vez."
                : "Todo mundo pode chutar agora."
              : v.config.mode === "classico"
                ? `${turnPlayer?.name} está pensando no chute.`
                : "Todo mundo pode chutar agora.";
    banner = (
      <AnimatePresence mode="wait">
        <motion.div key={`${v.turn}-${v.phase}`} initial={{ x: -14, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 14, opacity: 0 }} transition={{ duration: 0.18 }} className="flex items-center gap-3">
          {turnPlayer ? <Piece kind={turnPlayer.piece} accessory={turnPlayer.accessory} mood={turnPlayer.id === me ? "wow" : "sus"} size={44} alive /> : <span className="text-[34px]" aria-hidden="true">⚡</span>}
          <p className="leading-tight">
            {who && <b className="font-display block text-[19px] font-black">{who}</b>}
            <span className="text-[15px] font-semibold text-[var(--fg-2)]">{doing}</span>
          </p>
        </motion.div>
      </AnimatePresence>
    );
  }

  const myRank = [...v.players].sort((a, b) => (v.scores[b.id] ?? 0) - (v.scores[a.id] ?? 0)).findIndex((p) => p.id === me) + 1;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-7">
      <div className="grid gap-4">
        <TopStrip v={v} view={view} room={room} now={now} />
        <Dossier v={v} question={v.question} pickable={v.phase === "pick" && v.turnId === me && !room.pending} selected={selected} onPick={pick} stamp={stamp} />
        {banner}
        <Feed toasts={toasts} />
        {v.phase === "reveal" && <RoundReveal v={v} view={view} now={now} P={P} />}
        {/* No celular, o placar fica recolhido para a frase e o chute terem espaço. */}
        {v.phase !== "reveal" && (
          <div className="lg:hidden">
            <button className="flex w-full items-center gap-2 rounded-[18px] bg-[var(--card)] px-3.5 py-2.5 text-left shadow-[inset_0_0_0_2.5px_var(--line)]" aria-expanded={rankOpen} onClick={() => setRankOpen((o) => !o)}>
              <b className="flex-1">Placar</b>
              <span className="text-[14px] font-semibold text-[var(--fg-2)]">
                você em {myRank}º, {(v.scores[me] ?? 0).toLocaleString("pt-BR")} pts
              </span>
              <span aria-hidden="true">{rankOpen ? "▴" : "▾"}</span>
            </button>
            <AnimatePresence>
              {rankOpen && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden pt-2">
                  <Players v={v} view={view} rush={v.phase === "rush"} />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
        {(playing || v.phase === "intro") && <Dock v={v} view={view} room={room} now={now} selected={selected} onConfirm={() => void confirm()} code={view.code} />}
      </div>
      <aside className="hidden lg:sticky lg:top-[80px] lg:grid lg:gap-3" aria-label="Placar">
        <h2 className="text-[20px]">Placar</h2>
        <Players v={v} view={view} rush={v.phase === "rush"} />
        <p className="text-[13.5px] text-[var(--fg-2)]">
          {MODE_NAME[v.config.mode]}
          {v.config.mode === "classico" && v.config.offTurn ? ", com chute fora da vez" : ""}. Chutes ficam secretos até o fim da rodada.
        </p>
      </aside>
    </div>
  );
}

export const RSP_REVEAL_MS = RSP_TIMING.revealMs;
