"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Piece } from "@/brand/Piece";
import { headline } from "@/content/bolsa";
import { BET_MIN, type PalpiteView } from "@/engine/bolsa";
import { chanceOf, other, quote, type Side } from "@/engine/bolsa-preco";
import { newId } from "@/rooms/id";
import { FitText } from "@/ui/FitText";
import { ErrorNote, Sheet } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { Gangorra } from "./Gangorra";
import { ridersOf, type BolsaMesa, type MesaAcao, type MesaErro, type Rosto } from "./mesa";
import { Pilha } from "./Moedas";
import { closesText, countLive, leftText, missingText, plain, resenhas, SIDE_UI, whenText } from "./util";
import { valeFor } from "./Vale";

/** Um palpite aberto na mesa: a gangorra, a pilha de moedas e os dois lados. */
const SIDES = ["vai", "nao"] as const;
const AMOUNTS = [10, 50, 100, 200];

export function Trade({ p, mesa, now, onSheet, onCreate }: { p: PalpiteView; mesa: BolsaMesa; now: number; onSheet: (open: boolean) => void; onCreate: () => void }) {
  const { b, who } = mesa;
  const { play } = useSound();
  const [amount, setAmount] = useState(() => Math.max(BET_MIN, Math.min(50, p.max)));
  const [over, setOver] = useState<Side | null>(null);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<MesaErro | null>(null);
  /** A cotação piorou com a aposta no caminho: precisa de um novo sim. */
  const [again, setAgain] = useState<{ side: Side; amount: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const closeAsk = useCallback(() => setAsking(false), []);
  useEffect(() => onSheet(asking), [asking, onSheet]);

  const lock = useRef(false);
  const send = async (action: MesaAcao, id?: string) => {
    // Trava na hora do toque: esperar o próximo desenho da tela deixaria passar o segundo toque.
    if (lock.current) return false;
    lock.current = true;
    setSending(true);
    setErr(null);
    let failed: MesaErro | null = null;
    const ok = await mesa.act(action, { quiet: true, id, onError: (e) => (failed = e) });
    lock.current = false;
    setSending(false);
    if (!ok) setErr(failed ?? { code: "http", message: "Não deu. Tente de novo." });
    return ok;
  };

  const value = Math.min(amount, p.max);
  const open = p.phase === "aberto" && p.closesAt > now;
  const canBet = open && !p.aboutMe && value >= BET_MIN;
  // Enquanto a mesma aposta não for aceita, o id é o mesmo: repetir nunca cobra duas vezes.
  const ticket = useRef<{ key: string; id: string } | null>(null);
  const bet = async (side: Side, v = value) => {
    if (p.d === null || lock.current) return;
    const key = `${side}:${v}`;
    if (ticket.current?.key !== key) ticket.current = { key, id: newId() };
    play("coin");
    const ok = await send({ type: "bet", p: p.id, side, amount: v, seen: chanceOf(p.d, side) }, ticket.current.id);
    if (ok) ticket.current = null;
    setAgain(ok ? null : { side, amount: v });
  };
  const moved = err?.code === "price-moved" && again;
  const lean = over && p.d !== null && canBet ? quote(p.d, over, value).chance : null;
  const riders = useMemo(() => ridersOf(p, b, who), [p, b, who]);
  // Outras faixas na tela (palpites, aposta feita, vale): a gangorra cede um pouco do lugar dela.
  const extra = (countLive(b.palpites) > 1 ? 40 : 0) + (p.auto !== null ? 60 : 0) + (p.mine ? 40 : 0) + (valeFor(b) ? 50 : 0);
  const last = [...b.feed].reverse().find((e) => e.p === p.id && e.kind !== "novo");
  const creator = p.by === b.me ? "seu" : `de ${b.ranking.find((r) => r.conta === p.by)?.name ?? "quem saiu"}`;

  if (p.aboutMe) return <AboutMe p={p} me={who(b.me)} canCreate={!mesa.novo.blocked} now={now} busy={sending} err={err} onWithdraw={() => send({ type: "withdraw", p: p.id })} onCreate={onCreate} />;

  return (
    <div className="flex flex-1 flex-col">
      <div className="pt-2 text-center">
        <h2 className="font-display font-black">
          {/* Na partida, a fileira de peças já diz de quem se fala: a frase cabe numa linha. */}
          <FitText text={p.text} min={20} max={p.auto !== null ? 25 : 32} minHeight={p.auto !== null ? "34px" : "70px"} />
        </h2>
        <p className="text-[15px] text-[var(--fg-2)]">
          {p.auto !== null ? (p.phase === "aberto" ? "As apostas fecham quando o jogo começar" : "Apostas fechadas") : `Palpite ${creator}, ${p.phase === "aberto" ? closesText(p.closesAt, now) : "apostas fechadas"}`}
        </p>
      </div>
      {/* Em celular baixo a gangorra encolhe, para os botões continuarem à vista. */}
      <div className="mx-auto my-auto w-full max-w-[max(240px,calc((100dvh-540px-var(--extra))*1.2))] pt-6 pb-2" style={{ "--extra": `${extra}px` } as React.CSSProperties}>
        <Gangorra chance={p.chance ?? 50} riders={riders} lean={lean === null ? null : over === "vai" ? lean : 100 - lean} />
        <p className="mt-2 min-h-[22px] text-center text-[15px] leading-snug font-semibold" role="status">
          {last ? headline(last, { text: p.text, who: null, d: p.d ?? 0 }, null, mesa.slow) : "Ninguém apostou ainda."}
        </p>
      </div>

      <div className="grid gap-3">
        <ErrorNote message={moved ? null : (err?.message ?? null)} />
        {open ? (
          moved ? (
            <div className="grid gap-3 rounded-3xl bg-[var(--card)] p-4 text-center">
              <p className="font-display text-[21px] leading-tight font-black">A cotação mudou no caminho</p>
              <p>
                Agora {plain(again.amount)} no {SIDE_UI[again.side].label} recebe <b>{p.d === null ? "" : plain(quote(p.d, again.side, again.amount).prize)}</b> se acertar.
              </p>
              <button className="btn btn-gema" disabled={sending} onClick={() => bet(again.side, again.amount)}>
                Tô dentro mesmo assim
              </button>
              <button className="min-h-11 font-semibold underline underline-offset-4" onClick={() => setErr(null)}>
                Deixa pra lá
              </button>
            </div>
          ) : (
            <>
              {p.mine && (
                <div className="flex items-center gap-3 rounded-2xl bg-[var(--card)] py-2.5 pr-2.5 pl-4">
                  <p className="min-w-0 flex-1 text-[15px] leading-snug">
                    Você tem <b>{plain(p.mine.paid)}</b> no <b>{SIDE_UI[p.mine.side].label}</b>. Se acertar, recebe <b>{plain(p.mine.prize)}</b>.
                  </p>
                  <button className="btn btn-ghost btn-small mb-[5px] shrink-0 bg-[var(--color-noite-3)]" disabled={sending} onClick={() => p.d !== null && send({ type: "sell", p: p.id, seen: chanceOf(p.d, p.mine!.side) })}>
                    <span className="grid leading-tight">
                      Pular fora
                      <span className="text-[13px] font-semibold">e levar {plain(p.mine.sell)}</span>
                    </span>
                  </button>
                </div>
              )}
              {p.max < BET_MIN ? (
                <p className="py-3 text-center text-[var(--fg-2)]">{p.mine ? "Você já pôs aqui o máximo: metade do que tem." : "Você está sem resenhas para apostar aqui."}</p>
              ) : (
                <>
                  <div className="grid grid-cols-[1fr_76px_1fr] items-end gap-2">
                    {SIDES.map((side) => {
                      const q = p.d === null ? null : quote(p.d, side, value);
                      const blocked = !!p.mine && p.mine.side !== side;
                      return (
                        <button
                          key={side}
                          className={`btn row-start-1 min-h-[100px] px-2 ${side === "vai" ? "btn-gema col-start-1" : "btn-ceu col-start-3"} ${over === side ? "outline-3 outline-offset-3 outline-white" : ""}`}
                          disabled={!canBet || blocked || sending}
                          onClick={() => bet(side)}
                        >
                          <span className="grid gap-1">
                            <span className="text-[23px] leading-none font-black">{SIDE_UI[side].label}</span>
                            <span className="font-ui text-[14px] leading-tight font-semibold">
                              {blocked ? `Você está no ${SIDE_UI[other(side)].label}` : `Aposta ${plain(value)}, recebe ${plain(q?.prize ?? 0)} se acertar`}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                    <div className="col-start-2 row-start-1 grid h-[105px] content-end pb-[5px]">
                      <Pilha amount={value} disabled={!canBet || sending} allowed={(side) => !p.mine || p.mine.side === side} onOver={setOver} onDrop={(side) => bet(side)} />
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Quanto apostar">
                    {[...AMOUNTS, p.max].map((v, i) => {
                      const top = i === AMOUNTS.length;
                      return (
                        <button
                          key={top ? "max" : v}
                          className="chip valor min-h-11 justify-center px-0"
                          aria-pressed={top ? value === p.max : value === v && v !== p.max}
                          aria-label={top ? `Metade do que você tem: ${plain(p.max)}` : resenhas(v)}
                          disabled={v > p.max}
                          style={v > p.max ? { opacity: 0.4 } : undefined}
                          onClick={() => {
                            play("tap");
                            setAmount(v);
                          }}
                        >
                          {top ? "Metade" : v}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
              <div className="flex justify-between gap-3">
                {p.canNotice ? (
                  <button className="min-h-11 text-[15px] font-semibold underline underline-offset-4" onClick={() => setAsking(true)}>
                    Já aconteceu
                  </button>
                ) : (
                  <span />
                )}
                {!mesa.novo.blocked && (
                  <button className="min-h-11 text-[15px] font-semibold underline underline-offset-4" onClick={onCreate}>
                    Criar outro palpite
                  </button>
                )}
              </div>
            </>
          )
        ) : (
          <Judge p={p} slow={mesa.slow} now={now} busy={sending} send={send} />
        )}
      </div>

      {/* Fora do pregão, para a folha branca não herdar o tom escuro. */}
      {createPortal(
        <Sheet open={asking} onClose={closeAsk} title="O que aconteceu?" piece={<Piece kind="estrela" mood="wow" size={44} />}>
          <p>As apostas fecham e outra pessoa precisa confirmar.</p>
          <div className="grid grid-cols-2 gap-3">
            {SIDES.map((side) => (
              <button
                key={side}
                className={`btn ${side === "vai" ? "btn-gema" : "btn-ceu"}`}
                disabled={sending}
                onClick={async () => {
                  await send({ type: "confirm", p: p.id, result: side });
                  setAsking(false);
                }}
              >
                {side === "vai" ? "Foi!" : "Não foi!"}
              </button>
            ))}
          </div>
          <button className="btn btn-ghost" onClick={closeAsk}>
            Deixa pra lá
          </button>
        </Sheet>,
        document.body,
      )}
    </div>
  );
}

/** Apostas fechadas: a turma diz o que aconteceu. */
function Judge({ p, slow, now, busy, send }: { p: PalpiteView; slow: boolean; now: number; busy: boolean; send: (a: MesaAcao) => Promise<boolean> }) {
  const wait = (text: string) => <p className="py-6 text-center text-[17px] font-semibold">{text}</p>;
  const pair = (onPick: (side: Side) => void, yes: string, no: string, mine: Side | null) => (
    <div className="grid grid-cols-2 gap-3">
      {SIDES.map((side) => (
        <button key={side} className={`btn min-h-[72px] ${side === "vai" ? "btn-gema" : "btn-ceu"} ${mine && mine !== side ? "opacity-45" : ""}`} aria-pressed={mine === side} disabled={busy} onClick={() => onPick(side)}>
          {side === "vai" ? yes : no}
        </button>
      ))}
    </div>
  );
  const title = (text: string) => <p className="font-display text-center text-[24px] leading-tight font-black text-balance">{text}</p>;

  if (p.phase === "rolando") return wait("A partida está valendo. Quem decide é o placar.");
  if (p.phase === "aviso") {
    if (p.myConfirm) return wait("Falta outra pessoa confirmar.");
    return (
      <>
        {title(p.claim === "vai" ? "Estão dizendo que já foi. Confere?" : "Estão dizendo que não vai mais. Confere?")}
        <div className="grid grid-cols-2 gap-3">
          <button className="btn btn-gema min-h-[72px]" disabled={busy} onClick={() => send({ type: "confirm", p: p.id, result: p.claim! })}>
            Confere
          </button>
          <button className="btn btn-ghost min-h-[72px]" disabled={busy} onClick={() => send({ type: "deny", p: p.id })}>
            Ainda não
          </button>
        </div>
      </>
    );
  }
  if (p.phase === "votacao")
    return (
      <>
        {title("A turma discorda. Decide aí!")}
        {pair((side) => send({ type: "vote", p: p.id, side }), "Foi!", "Não foi!", p.myVote)}
        <p className="num text-center text-[21px]" role="timer">
          {(slow ? missingText : leftText)((p.until ?? now) - now)}
        </p>
      </>
    );
  // Na turma isso leva dias: sem dizer até quando, parece que travou.
  const limit = slow && p.until !== null && <p className="text-center text-[15px] text-[var(--fg-2)]">Sem resposta até {whenText(p.until, now)}, todo mundo recebe de volta.</p>;
  if (p.phase === "apuracao")
    return p.myConfirm ? (
      <>
        {wait("Falta outra pessoa confirmar.")}
        {limit}
      </>
    ) : (
      <>
        {title("Acabou o prazo. E aí?")}
        {pair((side) => send({ type: "confirm", p: p.id, result: side }), "Foi!", "Não foi!", null)}
        {limit}
      </>
    );
  return wait("Fechando as apostas…");
}

/** O alvo não aposta nem vê a cotação: só que existe, quanto tem em jogo e como tirar do ar. */
function AboutMe({ p, me, canCreate, now, busy, err, onWithdraw, onCreate }: { p: PalpiteView; me: Rosto | undefined; canCreate: boolean; now: number; busy: boolean; err: MesaErro | null; onWithdraw: () => void; onCreate: () => void }) {
  return (
    <div className="grid flex-1 content-center gap-6 py-6 text-center">
      <div className="flex items-end justify-center" aria-hidden="true">
        <span className="-mr-5 -rotate-6">
          <Piece kind="tijolo" mood="sus" disguised size={84} />
        </span>
        <span className="z-10">
          <Piece kind={me?.piece ?? "bolota"} accessory={me?.accessory ?? null} mood="wow" alive size={148} />
        </span>
        <span className="-ml-5 rotate-6">
          <Piece kind="capsula" mood="sus" disguised size={84} />
        </span>
      </div>
      <div className="grid gap-2">
        <h2 className="font-display font-black">
          <FitText text={p.text} min={22} max={36} />
        </h2>
        <p className="text-[17px]">
          É sobre você, então você não aposta. {p.total > 0 ? `A turma já pôs ${resenhas(p.total)}.` : "Ninguém apostou ainda."}
        </p>
        <p className="text-[15px] text-[var(--fg-2)]">{p.auto !== null ? (p.phase === "aberto" ? "As apostas fecham quando o jogo começar. Escolha outra pessoa para apostar." : "As apostas fecharam. Agora é com você.") : p.phase === "aberto" ? closesText(p.closesAt, now).replace("fecha ", "As apostas fecham ") : "As apostas fecharam. A turma está decidindo."}</p>
      </div>
      <div className="grid gap-2">
        <ErrorNote message={err?.message ?? null} />
        <button className="btn btn-ghost" disabled={busy} onClick={onWithdraw}>
          Não curti, tirar do ar
        </button>
        <p className="text-[14px] text-[var(--fg-2)]">Todo mundo recebe de volta, e o jogo não conta quem tirou.</p>
        {canCreate && (
          <button className="min-h-11 justify-self-center font-semibold underline underline-offset-4" onClick={onCreate}>
            Criar outro palpite
          </button>
        )}
      </div>
    </div>
  );
}
