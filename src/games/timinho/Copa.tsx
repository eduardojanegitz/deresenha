"use client";

import { motion, useReducedMotion } from "motion/react";
import { Piece, type Mood } from "@/brand/Piece";
import { ADVERSARIOS } from "@/content/timinho";
import type { Player } from "@/engine/core";
import { faseDe, type ConfrontoVista, type CopaView, type LadoVista } from "@/engine/timinho-copa";
import { BotaoRival } from "./CampoVivo";
import { Caneca, FinalCampo } from "./FinalCampo";
import { FASE_NOME } from "./Partida";
import "./copa.css";

/* A chave do mata-mata e o campeão. Medidas em `em`: servem no celular e no telão. */

/** Quem é o time: a peça da pessoa ou o capitão do time inventado. */
export function Escudo({ lado, players, tam, mood = "neutral" }: { lado: LadoVista; players: readonly Player[]; tam: number; mood?: Mood }) {
  const p = players.find((x) => x.id === lado.dono);
  const adv = ADVERSARIOS.find((a) => a.id === lado.adversario);
  return (
    <span className="block shrink-0 [&>svg]:size-full" style={{ width: `${tam}em`, height: `${tam}em` }}>
      {adv ? <BotaoRival time={adv} kind={adv.capitao.piece} mood={mood} capitao /> : <Piece kind={p?.piece ?? "bolota"} mood={mood} accessory={p?.accessory} />}
    </span>
  );
}

function Linha({ c, lado, players, me, curto }: { c: ConfrontoVista; lado: "a" | "b"; players: readonly Player[]; me?: string; curto?: boolean }) {
  const l = c[lado];
  const passou = c.placar && c.placar.passou === lado;
  const gols = c.placar && (lado === "a" ? c.placar.nos : c.placar.eles);
  const pen = c.placar?.penaltis?.[lado === "a" ? 0 : 1];
  return (
    <div className="copa-linha" data-estado={!c.placar ? "falta" : passou ? "passou" : "caiu"}>
      <Escudo lado={l} players={players} tam={curto ? 1.6 : 1.9} mood={passou ? "happy" : c.placar ? "sad" : "neutral"} />
      <span className="copa-nome">{me && l.dono === me ? "Seu time" : ((curto && players.find((p) => p.id === l.dono)?.name) ?? l.nome)}</span>
      {c.placar && (
        <span className="num copa-gols">
          {gols}
          {pen !== undefined && <small> ({pen})</small>}
        </span>
      )}
      {passou && <span className="sr-only">passou</span>}
    </div>
  );
}

/** `curto`: só o nome da pessoa, para a letra poder ser maior. */
export function CartaoConfronto({ c, players, me, curto }: { c: ConfrontoVista; players: readonly Player[]; me?: string; curto?: boolean }) {
  const reduce = !!useReducedMotion();
  return (
    <motion.li className="copa-cartao" data-agora={c.agora || undefined} layout={!reduce} initial={reduce ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 380, damping: 22 }}>
      {c.agora && <span className="copa-agora">É agora</span>}
      <Linha c={c} lado="a" players={players} me={me} curto={curto} />
      <Linha c={c} lado="b" players={players} me={me} curto={curto} />
    </motion.li>
  );
}

export const nomeDaRodada = (jogos: number) => FASE_NOME[faseDe(jogos)];

/** No celular: a rodada de agora em cima, e as que já passaram embaixo. */
export function ChaveLista({ s, me }: { s: CopaView; me: string }) {
  const rodadas = s.rodadas.map((jogos, r) => ({ jogos, r })).reverse();
  return (
    <div className="copa-chave grid gap-6">
      {rodadas.map(({ jogos, r }) => (
        <section key={r} className="grid gap-3">
          <h2 className="!text-[1.25em]">{nomeDaRodada(jogos.length)}</h2>
          <ol className="grid gap-3 sm:grid-cols-2">
            {jogos.map((c) => (
              <CartaoConfronto key={`${c.a.nome}-${c.b.nome}`} c={c} players={s.players} me={me} />
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

/** No telão: a chave inteira, da esquerda para a direita, com os lugares que ainda vão ser preenchidos. */
export function ChaveInteira({ s }: { s: CopaView }) {
  const primeira = s.rodadas[0]?.length ?? 1;
  // Com oito jogos na primeira rodada, a altura manda: tudo mais junto, e a letra cresce.
  const cheia = primeira >= 8;
  return (
    <div className="copa-chave copa-inteira" data-cheia={cheia || undefined} style={{ "--colunas": s.total } as React.CSSProperties}>
      {Array.from({ length: s.total }, (_, r) => {
        const quantos = primeira / 2 ** r;
        const jogos = s.rodadas[r];
        return (
          <section key={r} className="copa-coluna" data-ultima={r === s.total - 1 || undefined}>
            <h2 className="!text-[1.35em] text-center text-[var(--fg-2)]">{nomeDaRodada(quantos)}</h2>
            <ol className="copa-pilha">
              {jogos
                ? jogos.map((c) => <CartaoConfronto key={`${c.a.nome}-${c.b.nome}`} c={c} players={s.players} curto={cheia} />)
                : Array.from({ length: quantos }, (_, i) => (
                    <li key={i} className="copa-cartao" data-vazio="">
                      <div className="copa-linha" />
                      <div className="copa-linha" />
                    </li>
                  ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}

/** A última partida que acabou, para anunciar quem passou. */
export function ultimoResultado(s: CopaView) {
  const c = s.rodadas.flat().filter((x) => x.placar && x.a.dono).at(-1);
  return c ? { quem: c.placar!.passou === "a" ? c.a : c.b, foi: s.rodadas.at(-1)!.length } : null;
}
export const proximoJogo = (s: CopaView) => s.rodadas.flat().find((c) => c.agora) ?? null;

/** O campeão em cima da mesa: o time com a caneca, ou o capitão do time inventado. */
export function PalcoCampeao({ s }: { s: CopaView }) {
  const reduce = !!useReducedMotion();
  const { lado, time } = s.campeao!;
  if (time) return <FinalCampo time={time} final="campeao" />;
  const adv = ADVERSARIOS.find((a) => a.id === lado.adversario)!;
  return (
    <motion.div className="relative mx-auto w-[72%] py-[8%]" initial={reduce ? false : { y: -90, scaleY: 1.2 }} animate={{ y: 0, scaleY: 1 }} transition={{ type: "spring", stiffness: 300, damping: 12 }}>
      <BotaoRival time={adv} kind={adv.capitao.piece} mood="happy" capitao />
      <span className="absolute right-[-12%] bottom-[8%] w-[42%] rotate-6">
        <Caneca />
      </span>
    </motion.div>
  );
}
