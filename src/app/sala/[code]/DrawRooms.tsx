"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Piece } from "@/brand/Piece";
import type { Player } from "@/engine/core";
import type { DesenhaView } from "@/engine/desenha";
import { undoStroke, type Stroke } from "@/engine/draw";
import type { TelefoneView } from "@/engine/telefone";
import type { RoomView } from "@/rooms/room";
import { DrawingView, DrawPad } from "@/ui/draw";
import { ErrorNote, PhaseStage, Podium, Progress, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { DeadlineRing, useDeadline, type Room } from "./RoomScreen";

type Act = { type: string } & Record<string, unknown>;
type Common = { view: RoomView; room: Room };

function useCommon({ view, room }: Common) {
  const amHost = view.me === view.hostId;
  const hostName = view.players.find((p) => p.id === view.hostId)?.nickname ?? "quem comanda";
  const offline = new Set(view.players.filter((p) => p.left || !p.online).map((p) => p.id));
  const game = useCallback((action: Act, quiet = false) => room.act({ type: "game", action } as never, { quiet }), [room]);
  return { amHost, hostName, offline, game };
}

function Footer({ view, room }: Common) {
  const { amHost, hostName } = useCommon({ view, room });
  return !amHost && view.players.find((p) => p.id === view.hostId && !p.online) ? (
    <button className="btn btn-ghost mt-6" onClick={() => room.act({ type: "claim-host" })}>
      {hostName} está sem sinal. Assumir o comando
    </button>
  ) : null;
}

function EndButtons({ view, room }: Common) {
  const { amHost, hostName } = useCommon({ view, room });
  return amHost ? (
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
  );
}

/* ---------- Desenha Aí ---------- */

export function DesenhaRoom({ view, room }: Common) {
  const s = view.match!.state as DesenhaView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const left = useDeadline(view, room);
  const P = (id: string) => s.players.find((p) => p.id === id) ?? ({ id, name: "?", piece: "bolota" } as Player);
  const drawer = P(s.drawerId);
  const amDrawer = view.me === s.drawerId;
  const iSolved = s.solved.includes(view.me);
  useTone(s.phase === "reveal" ? "noite" : null);

  // Pedaços de traço que ainda não voltaram do servidor: aparecem na hora para quem desenha.
  const [pending, setPending] = useState<Stroke[]>([]);
  const queue = useRef<Stroke[]>([]);
  const serverIds = useMemo(() => new Set(s.strokes.map((x) => x.id)), [s.strokes]);
  useEffect(() => setPending((p) => p.filter((x) => !serverIds.has(x.id))), [serverIds]);
  useEffect(() => {
    if (!amDrawer || s.phase !== "draw") return;
    const id = window.setInterval(() => {
      if (queue.current.length === 0) return;
      const batch = queue.current.splice(0, 40);
      void game({ type: "draw", strokes: batch }, true);
    }, 300);
    return () => window.clearInterval(id);
  }, [amDrawer, s.phase, game]);
  useEffect(() => {
    setPending([]);
    queue.current = [];
  }, [s.turn]);
  const shown = useMemo(() => [...s.strokes, ...pending.filter((x) => !serverIds.has(x.id))], [s.strokes, pending, serverIds]);

  // Comemora quando alguém acerta.
  const lastFeed = useRef(s.feed[s.feed.length - 1]?.n ?? 0);
  useEffect(() => {
    const fresh = s.feed.filter((f) => f.n > lastFeed.current);
    if (fresh.length === 0) return;
    lastFeed.current = s.feed[s.feed.length - 1]!.n;
    if (fresh.some((f) => f.ok)) play("hit");
  }, [s.feed, play]);

  const [guess, setGuess] = useState("");
  const feedEnd = useRef<HTMLLIElement>(null);
  useEffect(() => {
    // Sem "return": em navegadores novos, scrollIntoView devolve uma Promise e o React reclama.
    feedEnd.current?.scrollIntoView({ block: "nearest" });
  }, [s.feed.length]);

  let body: React.ReactNode;
  if (s.phase === "choose") {
    body = amDrawer ? (
      <>
        <Progress round={s.turn + 1} total={s.totalTurns} label="Desenho" />
        <h1 className="text-center">Sua vez de desenhar!</h1>
        <p className="muted text-center">Escolha uma palavra. Ninguém mais vê as opções.</p>
        <div className="grid gap-2.5">
          {s.options.map((w, i) => (
            <button key={w} className="btn btn-gema !py-4 text-xl" disabled={room.pending} onClick={() => game({ type: "choose", index: i }).then((ok) => ok && play("start"))}>
              {w}
            </button>
          ))}
        </div>
      </>
    ) : (
      <div className="grid justify-items-center gap-4 pt-6 text-center">
        <Progress round={s.turn + 1} total={s.totalTurns} label="Desenho" />
        <Piece kind={drawer.piece} mood="sus" size={96} alive accessory={drawer.accessory} />
        <h1 className="text-[clamp(26px,7vw,34px)]">{drawer.name} está escolhendo o que desenhar</h1>
        <p className="muted">Prepare os chutes.</p>
        {amHost && offline.has(drawer.id) && (
          <button className="btn btn-ghost" onClick={() => game({ type: "end-turn" })}>
            Pular a vez de {drawer.name}
          </button>
        )}
      </div>
    );
  } else if (s.phase === "draw") {
    body = (
      <>
        <div className="flex items-center justify-between gap-3">
          <div className="grid min-w-0 gap-0.5">
            <span className="text-[14px] font-semibold text-[var(--fg-2)]">{amDrawer ? "Você está desenhando" : `${drawer.name} está desenhando`}</span>
            {s.word ? (
              <b className="font-display truncate text-[clamp(24px,7vw,32px)] leading-tight font-black">{s.word}</b>
            ) : (
              <b className="font-display text-[clamp(22px,6vw,30px)] leading-tight font-black tracking-[0.18em]" aria-label={`Palavra com ${s.mask?.replace(/[\s-]/g, "").length ?? 0} letras`}>
                {s.mask}
              </b>
            )}
          </div>
          {s.config.seconds > 0 && (
            <div className="shrink-0 scale-75">
              <DeadlineRing left={left ?? 0} total={s.config.seconds} />
            </div>
          )}
        </div>

        {amDrawer ? (
          <DrawPad
            live
            strokes={shown}
            onStroke={(x) => {
              queue.current.push(x);
              setPending((p) => [...p, x]);
            }}
            onUndo={() => {
              // O que ainda está na fila sai junto: desfaz o traço inteiro.
              queue.current = [];
              setPending((p) => undoStroke(p.length ? p : []));
              void game({ type: "undo" }, true);
            }}
            onClear={() => {
              queue.current = [];
              setPending([]);
              void game({ type: "clear" }, true);
            }}
          />
        ) : (
          <DrawingView strokes={s.strokes} label={`Desenho de ${drawer.name}`} />
        )}

        {!amDrawer &&
          (iSolved ? (
            <p className="rounded-[18px] bg-[var(--color-ok)] px-4 py-3 text-center font-display text-lg font-black text-[var(--color-tinta)]">Você acertou! Agora é torcer pelos outros.</p>
          ) : (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const t = guess.trim();
                if (!t) return;
                setGuess("");
                void game({ type: "guess", text: t }, true);
              }}
            >
              <input className="input" value={guess} onChange={(e) => setGuess(e.target.value)} maxLength={40} size={1} autoComplete="off" placeholder="Seu chute" aria-label="Seu chute" />
              <button className="btn btn-gema !w-auto shrink-0 px-5" disabled={!guess.trim()}>
                Chutar
              </button>
            </form>
          ))}

        <ul className="grid max-h-[170px] gap-1 overflow-y-auto rounded-[18px] bg-[var(--card)] p-3 text-[15px]" aria-label="Chutes" aria-live="polite">
          {s.feed.length === 0 && <li className="text-[var(--fg-2)]">Os chutes aparecem aqui.</li>}
          {s.feed.map((f) => (
            <motion.li key={f.n} initial={reduce ? false : { opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} className={f.ok ? "font-bold text-[var(--color-ok)]" : ""}>
              <b>{f.by === view.me ? "Você" : P(f.by).name}</b> {f.ok ? "acertou! 🎉" : `: ${f.text}`}
            </motion.li>
          ))}
          <li ref={feedEnd} aria-hidden="true" />
        </ul>

        {(amDrawer || amHost) && (
          <button className="py-1.5 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => game({ type: "end-turn" })}>
            {amDrawer ? "Desistir deste desenho" : `Encerrar a vez de ${drawer.name}`}
          </button>
        )}
      </>
    );
  } else if (s.phase === "reveal") {
    body = (
      <>
        <Progress round={s.turn + 1} total={s.totalTurns} label="Desenho" />
        <div className="grid justify-items-center gap-1 text-center">
          <span className="text-[15px] font-semibold text-[var(--fg-2)]">Era</span>
          <motion.h1 initial={reduce ? false : { scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 14 }} className="text-[clamp(32px,9vw,46px)]">
            {s.word}
          </motion.h1>
        </div>
        <DrawingView strokes={s.strokes} label={`Desenho de ${drawer.name}`} />
        <p className="text-center font-display text-lg font-extrabold">{s.solved.length === 0 ? "Ninguém acertou!" : `${s.solved.length} ${s.solved.length === 1 ? "pessoa acertou" : "pessoas acertaram"}`}</p>
        <p className="text-center text-[15px] text-[var(--fg-2)]">
          {Object.entries(s.gained)
            .map(([id, v]) => `${id === view.me ? "Você" : P(id).name} +${v}`)
            .join(", ") || "Ninguém pontuou."}
        </p>
        {amHost || amDrawer ? (
          <button className="btn btn-gema" onClick={() => game({ type: "next" }).then((ok) => ok && play(s.turn + 1 >= s.totalTurns ? "win" : "tap"))}>
            {s.turn + 1 >= s.totalTurns ? "Ver o resultado" : "Próximo desenho"}
          </button>
        ) : (
          <p className="muted py-2 text-center">Esperando o próximo desenho.</p>
        )}
      </>
    );
  } else {
    const entries = s.players.map((p) => ({ id: p.id, name: p.name, piece: p.piece, score: s.scores[p.id] ?? 0 }));
    body = (
      <>
        <h1 className="text-center">Os artistas da noite</h1>
        <Podium entries={entries} />
        <EndButtons view={view} room={room} />
      </>
    );
  }

  return (
    <>
      <PhaseStage phaseKey={`${s.turn}-${s.phase}`}>
        {body}
        <ErrorNote message={room.actionError} />
      </PhaseStage>
      <Footer view={view} room={room} />
    </>
  );
}

/* ---------- Telefone sem fio desenhado ---------- */

export function TelefoneRoom({ view, room }: Common) {
  const s = view.match!.state as TelefoneView;
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const P = (id: string) => s.players.find((p) => p.id === id) ?? ({ id, name: "?", piece: "bolota" } as Player);
  const [text, setText] = useState("");
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  useTone(s.phase !== "play" ? "noite" : null);
  useEffect(() => {
    setText("");
    setStrokes([]);
  }, [s.step]);
  // Na apresentação, a tela de todo mundo desce até o que acabou de aparecer.
  const newest = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (s.phase !== "show" || s.show.item < 2) return;
    newest.current?.scrollIntoView({ block: "end", behavior: reduce ? "auto" : "smooth" });
  }, [s.phase, s.show.chain, s.show.item, reduce]);

  let body: React.ReactNode;
  if (s.phase === "play" && s.task) {
    const pendingIds = s.order.filter((id) => !s.submitted.includes(id));
    const status = (
      <ul className="flex flex-wrap justify-center gap-2" aria-label="Quem já entregou">
        {s.order.map((id) => {
          const ok = s.submitted.includes(id);
          return (
            <li key={id} className={`inline-flex items-center gap-1.5 rounded-full border-2 bg-[var(--card)] py-[3px] pr-3 pl-1 font-semibold ${ok ? "border-[var(--color-ok)]" : "border-[var(--line)]"} ${offline.has(id) ? "opacity-50" : ""}`}>
              <Piece kind={P(id).piece} size={26} />
              {id === view.me ? "Você" : P(id).name}
              <span className={`font-display text-[13px] font-extrabold ${ok ? "text-[var(--color-ok)]" : "text-[var(--fg-2)]"}`}>{ok ? "pronto" : "…"}</span>
            </li>
          );
        })}
      </ul>
    );
    const prompt = s.task.prompt;
    let task: React.ReactNode;
    if (s.iSubmitted) {
      task = (
        <div className="grid justify-items-center gap-3 pt-4 text-center">
          <Piece kind="capsula" mood="happy" size={80} alive />
          <h1 className="text-[clamp(26px,7vw,34px)]">Entregue!</h1>
          <p className="muted">
            Esperando {pendingIds.length} {pendingIds.length === 1 ? "pessoa" : "pessoas"}.
          </p>
        </div>
      );
    } else if (s.task.kind === "text") {
      task = (
        <>
          {prompt && prompt.kind === "drawing" ? (
            <>
              <h1 className="text-[clamp(24px,7vw,32px)]">O que é isso?</h1>
              <p className="muted">Descreva o desenho em uma frase. O próximo vai desenhar o que você escrever.</p>
              {prompt.strokes.length ? <DrawingView strokes={prompt.strokes} label="Desenho para descrever" /> : <p className="card rounded-[20px] p-4 text-center">A pessoa não desenhou nada. Invente!</p>}
            </>
          ) : (
            <>
              <h1 className="text-[clamp(24px,7vw,32px)]">Escreva uma frase</h1>
              <p className="muted">Algo engraçado para o próximo desenhar. Exemplo: "um gato tocando bateria na lua".</p>
            </>
          )}
          <form
            className="grid gap-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) void game({ type: "submit", text: text.trim() }).then((ok) => ok && play("confirm"));
            }}
          >
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={80} size={1} autoComplete="off" placeholder="Sua frase" aria-label="Sua frase" />
            <button className="btn btn-gema" disabled={!text.trim() || room.pending}>
              Mandar
            </button>
          </form>
        </>
      );
    } else {
      task = (
        <>
          <span className="text-[14px] font-semibold text-[var(--fg-2)]">Desenhe:</span>
          <p className="font-display -mt-2 text-[clamp(22px,6vw,28px)] leading-tight font-black">{prompt && prompt.kind === "text" ? prompt.text : "?"}</p>
          <DrawPad strokes={strokes} onStroke={(x) => setStrokes((p) => [...p, x])} onUndo={() => setStrokes((p) => undoStroke(p))} onClear={() => setStrokes([])} />
          <button className="btn btn-gema" disabled={strokes.length === 0 || room.pending} onClick={() => game({ type: "submit", strokes }).then((ok) => ok && play("confirm"))}>
            Mandar desenho
          </button>
        </>
      );
    }
    body = (
      <>
        <Progress round={s.step + 1} total={s.steps} label="Etapa" />
        {task}
        {status}
        {amHost && s.submitted.length > 0 && pendingIds.length > 0 && (
          <button className="btn btn-ghost" onClick={() => game({ type: "skip-missing" })}>
            Seguir sem quem falta
          </button>
        )}
      </>
    );
  } else {
    const chains = s.chains;
    const current = s.phase === "show" ? chains[chains.length - 1] : null;
    const renderChain = (c: (typeof chains)[number], animate: boolean) => (
      <section key={c.owner} className="grid gap-3">
        <h2 className="text-center">{c.owner === view.me ? "Sua sequência" : `Sequência de ${P(c.owner).name}`}</h2>
        <AnimatePresence initial={false}>
          {c.items.map((it, i) => (
            <motion.div key={i} ref={animate && i === c.items.length - 1 ? newest : undefined} initial={animate && !reduce ? { opacity: 0, y: 16, scale: 0.96 } : false} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22 }} className="grid scroll-mb-28 gap-1.5">
              <span className="flex items-center gap-1.5 text-[14px] font-semibold text-[var(--fg-2)]">
                <Piece kind={P(it.by).piece} size={22} />
                {it.by === view.me ? "Você" : P(it.by).name} {it.kind === "text" ? (i === 0 ? "escreveu" : "achou que era") : "desenhou"}
              </span>
              {it.kind === "text" ? (
                <p className="rounded-[20px] bg-[var(--color-gema)] px-4 py-3 font-display text-[20px] leading-snug font-black text-[var(--color-tinta)]">{it.text}</p>
              ) : it.strokes.length ? (
                <DrawingView strokes={it.strokes} label={`Desenho de ${P(it.by).name}`} />
              ) : (
                <p className="card rounded-[20px] p-4 text-center">Não desenhou nada.</p>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </section>
    );
    if (s.phase === "show" && current) {
      const atEnd = current.items.length >= s.chainLength;
      const lastChain = chains.length >= s.order.length;
      body = (
        <>
          <Progress round={chains.length} total={s.order.length} label="Sequência" />
          {renderChain(current, true)}
          {amHost ? (
            <div className="sticky-cta z-10 !mt-0 pr-[68px] lg:pr-0">
              <button className="btn btn-gema" disabled={room.pending} onClick={() => game({ type: "show-next" }).then((ok) => ok && play(atEnd ? "win" : "reveal"))}>
                {!atEnd ? "Mostrar o próximo" : lastChain ? "Terminar" : "Próxima sequência"}
              </button>
            </div>
          ) : (
            <p className="muted py-2 text-center">Quem comanda vai mostrando, um por um.</p>
          )}
        </>
      );
    } else {
      body = (
        <>
          <h1 className="text-center">Todas as sequências</h1>
          {chains.map((c) => renderChain(c, false))}
          <EndButtons view={view} room={room} />
        </>
      );
    }
  }

  return (
    <>
      <PhaseStage phaseKey={`${s.phase}-${s.step}-${s.phase === "show" ? s.show.chain : 0}`}>
        {body}
        <ErrorNote message={room.actionError} />
      </PhaseStage>
      <Footer view={view} room={room} />
    </>
  );
}
