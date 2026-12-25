"use client";

import { motion, useReducedMotion } from "motion/react";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { Piece, type Mood } from "@/brand/Piece";
import type { Accessory, PieceKind } from "@/engine/core";
import { useSound } from "@/ui/sound";

/**
 * No telão tudo é medido em `em`: a letra base acompanha o tamanho da tela (TvScreen), então
 * a mesma tela serve de um notebook a uma TV 4K.
 */
export function TvPiece({ kind, size, mood = "neutral", accessory, dim = false }: { kind: PieceKind; size: number; mood?: Mood; accessory?: Accessory | null; dim?: boolean }) {
  return (
    <span className={`block shrink-0 [&>svg]:size-full ${dim ? "opacity-40" : ""}`} style={{ width: `${size}em`, height: `${size}em` }}>
      <Piece kind={kind} mood={mood} accessory={accessory} alive />
    </span>
  );
}

/** Relógio grande: fica vermelho e faz tique-taque nos cinco segundos finais. */
export function TvClock({ end, total, serverNow }: { end: number; total: number; serverNow: () => number }) {
  const { play } = useSound();
  const reduce = useReducedMotion();
  const [left, setLeft] = useState(total);
  const last = useRef(-1);
  useEffect(() => {
    const tick = () => {
      const sec = Math.min(total, Math.max(0, Math.ceil((end - serverNow()) / 1000)));
      setLeft(sec);
      if (sec !== last.current && sec > 0 && sec <= 5) play("tick");
      last.current = sec;
    };
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [end, total, serverNow, play]);
  const low = left <= 5;
  return (
    <motion.b key={low ? left : "ok"} initial={low && !reduce ? { scale: 1.3 } : false} animate={{ scale: 1 }} className={`num grid size-[1.9em] place-items-center rounded-full text-[4em] ${low ? "bg-[var(--color-erro)] text-white" : "bg-[var(--card)]"}`} role="timer">
      {left}
    </motion.b>
  );
}

/** Ainda não deu a hora? Redesenha sozinho quando ela chega, mesmo sem novidade na sala. */
export function useBefore(at: number, serverNow: () => number) {
  const [, redraw] = useState(0);
  useEffect(() => {
    const left = at - serverNow();
    if (left <= 0) return;
    const id = window.setTimeout(() => redraw((n) => n + 1), left + 30);
    return () => window.clearTimeout(id);
  }, [at, serverNow]);
  return serverNow() < at;
}

const TILE = [
  ["var(--color-gema)", "var(--color-gema-d)"],
  ["var(--color-chiclete)", "var(--color-chiclete-d)"],
  ["var(--color-ceu)", "var(--color-ceu-d)"],
  ["var(--color-menta)", "var(--color-menta-d)"],
] as const;

/** Como entrar na sala: QR, endereço e código. O tamanho segue a letra de quem usa. */
export function JoinBox({ code, small = false }: { code: string; /** No canto de outra tela: título curto e endereço proporcionalmente maior. */ small?: boolean }) {
  const [svg, setSvg] = useState("");
  const [host, setHost] = useState("");
  useEffect(() => {
    setHost(window.location.host);
    QRCode.toString(`${window.location.origin}/sala/${code}`, { type: "svg", margin: 1, color: { dark: "#14241E", light: "#FFFFFF" } }).then(setSvg, () => setSvg(""));
  }, [code]);
  return (
    <section className="grid justify-items-center gap-[1.3em]" aria-label="Como entrar">
      {small ? <h2 className="!text-[2.6em]">Entre na sala</h2> : <h1 className="!text-[2.6em]">Aponte a câmera e entre</h1>}
      <div className="size-[21em] overflow-hidden rounded-[1.6em] bg-white p-[.6em] [&_svg]:size-full" role="img" aria-label="QR Code para entrar na sala" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className={`text-center text-[var(--fg-2)] ${small ? "text-[1.9em] leading-tight" : "text-[1.2em]"}`}>
        {small ? "ou em" : "ou digite o código em"} <b className="text-[var(--fg)]">{host}/sala</b>
      </p>
      <div className="flex gap-[.7em]" aria-label={`Código ${code.split("").join(" ")}`}>
        {code.split("").map((ch, i) => (
          <span key={i} aria-hidden="true" className="num grid size-[1.5em] place-items-center rounded-[.35em] text-[3.6em] text-[var(--color-tinta)]" style={{ background: TILE[i]![0], boxShadow: `0 .1em 0 ${TILE[i]![1]}` }}>
            {ch}
          </span>
        ))}
      </div>
    </section>
  );
}
