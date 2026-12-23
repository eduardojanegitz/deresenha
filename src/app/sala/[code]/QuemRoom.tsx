"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import type { Player } from "@/engine/core";
import { QUEM_NAME_MAX, type QuemSalaView } from "@/engine/quem-sala";
import type { RoomView } from "@/rooms/room";
import { FitText } from "@/ui/FitText";
import { ErrorNote, PhaseStage, Podium, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import type { Room } from "./RoomScreen";

type Act =
  | { type: "write"; name: string }
  | { type: "fill-missing" }
  | { type: "pass" }
  | { type: "guess"; guess: string }
  | { type: "judge"; ok: boolean }
  | { type: "give-up" }
  | { type: "skip-turn" }
  | { type: "finish" };

/**
 * Quem Sou Eu? com cada um no seu celular: você vê o personagem de todo mundo, menos o seu.
 * Pergunta e resposta são de voz; o app cuida da vez, do chute e da classificação.
 */
export function QuemRoom({ view, room }: { view: RoomView; room: Room }) {
  const s = (view.match as { game: "quem-sou-eu"; state: QuemSalaView }).state;
  const amHost = view.me === view.hostId;
  const hostName = view.players.find((p) => p.id === view.hostId)?.nickname ?? "quem comanda";
  const offline = new Set(view.players.filter((p) => p.left || !p.online).map((p) => p.id));
  const P = (id: string) => s.players.find((p) => p.id === id) ?? ({ id, name: "?", piece: "bolota" } as Player);
  const game = (action: Act, quiet = false) => room.act({ type: "game", action }, { quiet });
  useTone(s.phase === "end" ? "noite" : null);

  let body: React.ReactNode;
  if (s.phase === "write") body = <WritePhase s={s} me={view.me} amHost={amHost} hostName={hostName} offline={offline} P={P} game={game} pending={room.pending} />;
  else if (s.phase === "play") body = <PlayPhase s={s} me={view.me} amHost={amHost} code={view.code} offline={offline} P={P} game={game} pending={room.pending} />;
  else
    body = (
      <EndPhase s={s} P={P}>
        {amHost ? (
          <div className="mt-2 grid gap-2.5">
            <button className="btn btn-gema" onClick={() => room.act({ type: "back-to-lobby" })}>
              Jogar de novo com a turma
            </button>
            <button className="btn btn-ghost" onClick={() => room.act({ type: "close" })}>
              Encerrar a sala
            </button>
          </div>
        ) : (
          <p className="muted py-2 text-center">Esperando {hostName} decidir a revanche.</p>
        )}
      </EndPhase>
    );

  return (
    <>
      <PhaseStage phaseKey={s.phase}>
        {body}
        <ErrorNote message={room.actionError} />
      </PhaseStage>
      {!amHost && view.players.find((p) => p.id === view.hostId && !p.online) && (
        <button className="btn btn-ghost mt-6" onClick={() => room.act({ type: "claim-host" })}>
          {hostName} está sem sinal. Assumir o comando
        </button>
      )}
    </>
  );
}

type PhaseProps = {
  s: QuemSalaView;
  me: string;
  amHost: boolean;
  offline: Set<string>;
  P: (id: string) => Player;
  game: (a: Act, quiet?: boolean) => Promise<boolean>;
  pending: boolean;
};

/* ---------- 1. Cada um escreve o personagem de outra pessoa ---------- */

function WritePhase({ s, me, amHost, hostName, offline, P, game, pending }: PhaseProps & { hostName: string }) {
  const { play } = useSound();
  const [name, setName] = useState(s.myWritten ?? "");
  const [editing, setEditing] = useState(!s.myWritten);
  const target = s.myTarget ? P(s.myTarget) : null;
  const done = new Set(s.written);
  const waiting = s.players.filter((p) => !done.has(p.id));

  return (
    <div className="grid gap-5">
      {target ? (
        <div className="grid justify-items-center gap-3 text-center">
          <Piece kind={target.piece} mood="sus" size={88} alive />
          <h1 className="text-[clamp(26px,7vw,36px)]">Quem {target.name} vai ser?</h1>
          <p className="muted max-w-[34ch]">Escreva em segredo um personagem para {target.name}. Famoso, desenho, alguém que a turma conhece… só {target.name} não vai ver.</p>
        </div>
      ) : (
        <h1>Escrevendo os personagens</h1>
      )}

      {target &&
        (editing ? (
          <form
            className="grid gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              const v = name.trim();
              if (!v) return;
              void game({ type: "write", name: v }).then((ok) => {
                if (ok) {
                  setEditing(false);
                  play("confirm");
                }
              });
            }}
          >
            <label className="grid gap-1.5">
              <span className="text-[15px] font-bold">Personagem de {target.name}</span>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={QUEM_NAME_MAX} size={1} autoComplete="off" placeholder="Ex.: Faustão, Shrek, a tia do zap" autoFocus />
            </label>
            <button className="btn btn-gema" disabled={!name.trim() || pending}>
              Mandar personagem
            </button>
          </form>
        ) : (
          <div className="card grid justify-items-center gap-1 rounded-[24px] p-5 text-center">
            <span className="text-[14px] font-semibold text-[var(--fg-2)]">{target.name} vai ser</span>
            <b className="font-display w-full leading-tight font-black">
              <FitText text={s.myWritten ?? ""} min={20} max={36} />
            </b>
            <button className="mt-1 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => setEditing(true)}>
              Trocar
            </button>
          </div>
        ))}

      <div className="grid gap-2">
        <span className="label">{waiting.length === 0 ? "Todo mundo escreveu" : `Esperando ${waiting.length} ${waiting.length === 1 ? "pessoa" : "pessoas"}`}</span>
        <ul className="flex flex-wrap gap-2">
          {s.players.map((p) => (
            <li key={p.id} className={`inline-flex items-center gap-1.5 rounded-full border-2 bg-[var(--card)] py-[3px] pr-3 pl-1 font-semibold ${done.has(p.id) ? "border-[var(--color-ok)]" : "border-[var(--line)]"} ${offline.has(p.id) ? "opacity-50" : ""}`}>
              <Piece kind={p.piece} accessory={p.accessory} size={26} />
              {p.name}
              {p.id === me && <span className="muted font-normal">(você)</span>}
              <span className={`font-display text-[13px] font-extrabold ${done.has(p.id) ? "text-[var(--color-ok)]" : "text-[var(--fg-2)]"}`}>{done.has(p.id) ? "pronto" : offline.has(p.id) ? "sem sinal" : "…"}</span>
            </li>
          ))}
        </ul>
      </div>

      {amHost ? (
        waiting.length > 0 && (
          <button className="btn btn-ghost" onClick={() => game({ type: "fill-missing" })}>
            Sortear pelo app os que faltam
          </button>
        )
      ) : (
        <p className="muted text-center text-[15px]">Quando todo mundo mandar, o jogo começa. {hostName} pode sortear os que faltarem.</p>
      )}
    </div>
  );
}

/* ---------- 2. A roda de perguntas ---------- */

function PlayPhase({ s, me, amHost, code, offline, P, game, pending }: PhaseProps & { code: string }) {
  const { play } = useSound();
  const reduce = useReducedMotion();
  const [guessing, setGuessing] = useState(false);
  const [guess, setGuess] = useState("");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const myTurn = s.turnId === me;
  const turnPlayer = s.turnId ? P(s.turnId) : null;
  const iSolved = s.solved.includes(me);
  const iGaveUp = s.gaveUp.includes(me);
  const mine = s.identities[me];
  const left = s.order.filter((id) => !s.solved.includes(id) && !s.gaveUp.includes(id));

  // Começa a vez: som para quem vai perguntar.
  const lastTurn = useRef(s.turnId);
  useEffect(() => {
    if (s.turnId !== lastTurn.current) {
      lastTurn.current = s.turnId;
      setGuessing(false);
      setGuess("");
      if (s.turnId === me) play("start");
    }
  }, [s.turnId, me, play]);

  return (
    <div className="grid gap-5">
      <EventToast s={s} P={P} me={me} />

      {/* De quem é a vez */}
      {myTurn ? (
        <motion.section
          initial={reduce ? false : { scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="grid gap-3 rounded-[28px] bg-[var(--color-gema)] p-5 text-[var(--color-tinta)] shadow-[0_6px_0_var(--color-gema-d)]"
          aria-live="polite"
        >
          <b className="font-display text-[clamp(28px,8vw,38px)] leading-none font-black">Sua vez!</b>
          {s.pendingGuess ? (
            <p className="text-[17px] font-semibold">Você chutou “{s.pendingGuess.guess}”. A turma está decidindo se vale…</p>
          ) : guessing ? (
            <form
              className="grid gap-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (guess.trim()) void game({ type: "guess", guess: guess.trim() }).then((ok) => ok && play("reveal"));
              }}
            >
              <label className="grid gap-1.5">
                <span className="text-[15px] font-bold">Quem você é?</span>
                <input className="input" value={guess} onChange={(e) => setGuess(e.target.value)} maxLength={60} size={1} autoComplete="off" placeholder="Seu chute" autoFocus />
              </label>
              <button className="btn" disabled={!guess.trim() || pending}>
                Chutar
              </button>
              <button type="button" className="text-[15px] font-semibold underline underline-offset-4" onClick={() => setGuessing(false)}>
                Voltar
              </button>
            </form>
          ) : (
            <>
              <p className="text-[17px] font-semibold">Faça uma pergunta de sim ou não em voz alta. Quando a turma responder, passe a vez ou arrisque um chute.</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button className="btn" disabled={pending} onClick={() => game({ type: "pass" }).then((ok) => ok && play("tap"))}>
                  Passar a vez
                </button>
                <button className="btn btn-ghost !bg-[var(--color-tinta)] !text-[var(--color-gema)]" onClick={() => setGuessing(true)}>
                  Já sei! Chutar
                </button>
              </div>
              <button
                className="justify-self-center text-[14.5px] font-semibold underline underline-offset-4 opacity-80"
                onClick={() => {
                  if (window.confirm("Desistir? Seu personagem vai aparecer e você sai da roda.")) void game({ type: "give-up" });
                }}
              >
                Não faço ideia. Desistir
              </button>
            </>
          )}
        </motion.section>
      ) : turnPlayer ? (
        <section className="card flex items-center gap-3 rounded-[24px] p-4" aria-live="polite">
          <Piece kind={turnPlayer.piece} mood="wow" size={56} alive />
          <div className="grid gap-0.5">
            <b className="font-display text-xl leading-tight font-black">Vez de {turnPlayer.name}</b>
            <span className="text-[15px] text-[var(--fg-2)]">{s.pendingGuess ? `Chutou “${s.pendingGuess.guess}”` : "Responda em voz alta: sim, não ou talvez."}</span>
          </div>
        </section>
      ) : null}

      {/* A turma decide se o chute vale */}
      {s.pendingGuess && s.pendingGuess.playerId !== me && (
        <JudgeCard s={s} P={P} onJudge={(ok) => game({ type: "judge", ok }).then((done) => done && play(ok ? "hit" : "miss"))} pending={pending} />
      )}

      {/* Meu cartão */}
      <section className={`grid justify-items-center gap-1 rounded-[24px] p-4 text-center ${iSolved ? "bg-[var(--color-ok)] text-[var(--color-tinta)]" : "bg-[var(--color-noite-2)] text-white shadow-[inset_0_0_0_3px_var(--color-noite-linha)]"}`}>
        <span className="text-[14px] font-semibold opacity-80">{iSolved ? `Você acertou em ${s.solved.indexOf(me) + 1}º lugar!` : iGaveUp ? "Você desistiu. Você era" : "Você é…"}</span>
        <b className="font-display w-full leading-tight font-black">
          <FitText text={mine ? mine.name : "???"} min={20} max={42} />
        </b>
        {!mine && <span className="text-[14px] opacity-75">{left.length > 1 ? "Todo mundo sabe, menos você." : "Só falta você!"}</span>}
      </section>

      {/* Todo mundo, menos eu */}
      <ul className="grid gap-2.5 sm:grid-cols-2" aria-label="Personagens da turma">
        {s.order
          .filter((id) => id !== me)
          .map((id) => {
            const p = P(id);
            const who = s.identities[id];
            const place = s.solved.indexOf(id);
            const turn = s.turnId === id;
            return (
              <motion.li
                layout={!reduce}
                key={id}
                className={`grid grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-x-3 gap-y-2 rounded-[22px] border-[2.5px] bg-[var(--card)] p-3 ${turn ? "border-[var(--color-gema)] shadow-[inset_0_0_0_1.5px_var(--color-gema)]" : "border-[var(--line)]"} ${offline.has(id) ? "opacity-55" : ""}`}
              >
                <Piece kind={p.piece} accessory={p.accessory} size={44} mood={place >= 0 ? "happy" : turn ? "wow" : "neutral"} />
                <div className="grid min-w-0 gap-0.5">
                  <span className="text-[14px] font-semibold text-[var(--fg-2)]">
                    {p.name}
                    {place >= 0 ? ` · acertou em ${place + 1}º` : s.gaveUp.includes(id) ? " · desistiu" : turn ? " · na vez" : ""}
                  </span>
                  <span className="text-[13px] text-[var(--fg-2)]">
                    {who?.by ? `ideia de ${who.by === me ? "você" : P(who.by).name}` : "sorteado pelo app"} · {s.turns[id] ?? 0} {s.turns[id] === 1 ? "vez" : "vezes"}
                  </span>
                </div>
                {/* O personagem ocupa a largura toda do cartão e nunca é cortado. */}
                <b className="font-display col-span-2 px-1 pb-1 text-center leading-tight font-black">
                  <FitText text={who?.name ?? "?"} min={20} max={38} />
                </b>
              </motion.li>
            );
          })}
      </ul>

      <Notes code={code} />

      {amHost && (
        <div className="grid gap-2">
          {turnPlayer && !myTurn && (
            <button className="btn btn-ghost" onClick={() => game({ type: "skip-turn" })}>
              Pular a vez de {turnPlayer.name}
            </button>
          )}
          {confirmEnd ? (
            <div className="grid grid-cols-2 gap-2">
              <button className="btn btn-gema" onClick={() => game({ type: "finish" }).then((ok) => ok && play("win"))}>
                Sim, encerrar
              </button>
              <button className="btn btn-ghost" onClick={() => setConfirmEnd(false)}>
                Continuar jogando
              </button>
            </div>
          ) : (
            <button className="py-2 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => setConfirmEnd(true)}>
              Encerrar o jogo e ver o resultado
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function JudgeCard({ s, P, onJudge, pending }: { s: QuemSalaView; P: (id: string) => Player; onJudge: (ok: boolean) => void; pending: boolean }) {
  const g = s.pendingGuess!;
  const real = s.identities[g.playerId]?.name ?? "?";
  return (
    <motion.section initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="grid gap-3 rounded-[26px] bg-[var(--color-lilas)] p-5 text-[var(--color-tinta)] shadow-[0_6px_0_var(--color-lilas-d)]">
      <b className="font-display text-[22px] leading-tight font-black">Vale ou não vale?</b>
      <p className="text-[18px] font-semibold [overflow-wrap:anywhere]">
        {P(g.playerId).name} chutou <b>“{g.guess}”</b>. O personagem é <b>{real}</b>.
      </p>
      <div className="grid grid-cols-2 gap-2.5">
        <button className="btn" disabled={pending} onClick={() => onJudge(true)}>
          Vale!
        </button>
        <button className="btn btn-ghost !bg-[var(--color-tinta)] !text-[var(--color-lilas)]" disabled={pending} onClick={() => onJudge(false)}>
          Não vale
        </button>
      </div>
      <span className="text-[13.5px]">Quem responder primeiro decide.</span>
    </motion.section>
  );
}

/** Aviso grande quando alguém acerta, erra ou desiste. Aparece em todos os celulares. */
function EventToast({ s, P, me }: { s: QuemSalaView; P: (id: string) => Player; me: string }) {
  const { play } = useSound();
  const [shown, setShown] = useState<QuemSalaView["event"]>(null);
  const seen = useRef(s.event?.n ?? 0);
  useEffect(() => {
    const e = s.event;
    if (!e || e.n <= seen.current) return;
    seen.current = e.n;
    if (e.type === "pass") return;
    setShown(e);
    play(e.type === "hit" ? "win" : "miss");
    const t = window.setTimeout(() => setShown(null), 3200);
    return () => window.clearTimeout(t);
  }, [s.event, play]);

  const e = shown;
  const who = e ? P(e.playerId) : null;
  const isMe = e?.playerId === me;
  const name = e ? s.identities[e.playerId]?.name : null;
  return (
    <AnimatePresence>
      {e && who && (
        <motion.div
          key={e.n}
          role="status"
          initial={{ scale: 0.6, opacity: 0, y: -10 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.9, opacity: 0 }}
          transition={{ type: "spring", stiffness: 380, damping: 22 }}
          className={`fixed inset-x-4 top-20 z-50 mx-auto grid max-w-[460px] justify-items-center gap-1 rounded-[28px] p-5 text-center shadow-[0_14px_40px_rgba(0,0,0,.35)] ${e.type === "hit" ? "bg-[var(--color-gema)] text-[var(--color-tinta)]" : "bg-[var(--color-noite-2)] text-white"}`}
          onClick={() => setShown(null)}
        >
          <Piece kind={who.piece} mood={e.type === "hit" ? "happy" : "sad"} size={64} alive />
          <b className="font-display text-[clamp(24px,7vw,32px)] leading-tight font-black">
            {e.type === "hit" ? `${isMe ? "Você acertou" : `${who.name} acertou`}! ${e.place}º lugar` : e.type === "miss" ? `${isMe ? "Você errou" : `${who.name} errou`}!` : `${isMe ? "Você desistiu" : `${who.name} desistiu`}`}
          </b>
          <span className="text-[18px] font-semibold [overflow-wrap:anywhere]">
            {e.type === "miss" ? `Chutou “${e.guess}”. Continua na roda.` : name ? `Era ${name}.` : ""}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Bloquinho de pistas: fica só neste aparelho. */
function Notes({ code }: { code: string }) {
  const key = `deresenha:pistas:${code}`;
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      setText(localStorage.getItem(key) ?? "");
    } catch {}
  }, [key]);
  const save = (v: string) => {
    setText(v);
    try {
      localStorage.setItem(key, v);
    } catch {}
  };
  return (
    <details className="card rounded-[22px] p-4" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="cursor-pointer font-display text-lg font-extrabold">Minhas pistas</summary>
      <textarea
        className="input mt-3 min-h-[110px] resize-y"
        value={text}
        onChange={(e) => save(e.target.value)}
        placeholder="Ex.: sou mulher, sou famosa, não sou cantora…"
        aria-label="Minhas pistas"
      />
      <span className="mt-1.5 block text-[13px] text-[var(--fg-2)]">Só você vê. Fica guardado neste celular.</span>
    </details>
  );
}

/* ---------- 3. Fim ---------- */

function EndPhase({ s, P, children }: { s: QuemSalaView; P: (id: string) => Player; children: React.ReactNode }) {
  const entries = s.players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: s.scores[p.id] ?? 0 }));
  const first = s.solved[0] ? P(s.solved[0]) : null;
  const rows = [...s.solved, ...s.gaveUp, ...s.order.filter((id) => !s.solved.includes(id) && !s.gaveUp.includes(id))];
  return (
    <div className="grid gap-5">
      <h1 className="text-center">{first ? `${first.name} matou primeiro!` : "Ninguém acertou!"}</h1>
      <Podium entries={entries} />
      <ul className="grid gap-2" aria-label="Quem era quem">
        {rows.map((id) => {
          const p = P(id);
          const who = s.identities[id];
          const place = s.solved.indexOf(id);
          return (
            <li key={id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-[20px] bg-[var(--card)] py-2.5 pr-4 pl-2.5">
              <Piece kind={p.piece} accessory={p.accessory} size={40} mood={place >= 0 ? "happy" : "sad"} />
              <div className="grid min-w-0">
                <span className="text-[14px] font-semibold text-[var(--fg-2)]">{p.name} era</span>
                <b className="font-display text-xl leading-tight font-black [overflow-wrap:anywhere]">{who?.name ?? "?"}</b>
                {who?.by && <span className="text-[13px] text-[var(--fg-2)]">ideia de {P(who.by).name}</span>}
              </div>
              <span className="font-display text-right text-[15px] font-extrabold">{place >= 0 ? `${place + 1}º` : s.gaveUp.includes(id) ? "desistiu" : "não chegou"}</span>
            </li>
          );
        })}
      </ul>
      {children}
    </div>
  );
}
