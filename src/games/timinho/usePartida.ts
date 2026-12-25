"use client";

import { useReducedMotion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Mood } from "@/brand/Piece";
import type { CartaVista } from "@/engine/timinho";
import type { Roteiro } from "@/engine/timinho-narracao";
import type { Jogo } from "@/engine/timinho-partida";
import { useSound } from "@/ui/sound";
import type { CampoRef } from "./CampoVivo";
import { cobrar, dormindoEm, encenar, FORMACAO, prepararPenaltis, type Balao, type Palco } from "./encenar";
import { Fisica, px } from "./fisica";
import { SONS } from "./sons";

export interface Placar {
  nos: number;
  eles: number;
  min: number;
  texto: string | null;
  gol: "nos" | "eles" | null;
  /** Quantas cobranças de pênalti já apareceram. */
  cobradas: number;
  fase: "jogo" | "penaltis" | "fim";
}
const INICIO: Placar = { nos: 0, eles: 0, min: 0, texto: null, gol: null, cobradas: 0, fase: "jogo" };

/** Toca o roteiro de uma partida: anda o relógio, encena, e conta para a tela só o que mudou. */
export function usePartida({ jogo, roteiro, time, duelo = false, semente, veloz, onFim }: { jogo: Jogo; roteiro: Roteiro; duelo?: boolean; time: readonly CartaVista[]; semente: number; veloz: number; onFim: () => void }) {
  const reduce = !!useReducedMotion();
  const { play } = useSound();
  const fisica = useMemo(() => new Fisica(FORMACAO), []);
  const campo = useRef<CampoRef>(null);
  const [placar, setPlacar] = useState<Placar>(INICIO);
  const [destaque, setDestaque] = useState<{ i: number | null; balao: Balao | null }>({ i: null, balao: null });
  const [clima, setClima] = useState<{ lado: "nos" | "eles" | null; quem: number | null }>({ lado: null, quem: null });

  // O laço lê sempre o valor mais novo, sem recomeçar quando a tela redesenha.
  const vivo = useRef({ play, veloz, onFim, roteiro, reduce });
  vivo.current = { play, veloz, onFim, roteiro, reduce };
  const passo = useRef({ cena: -1, falta: 0.25, acabou: false, bateu: 0 });

  const termina = useCallback(() => {
    const p = passo.current;
    if (p.acabou) return;
    p.acabou = true;
    const { roteiro: r } = vivo.current;
    const ultima = r.cenas.at(-1)!;
    setPlacar({ nos: jogo.nos, eles: jogo.eles, min: 90, texto: r.veredito ?? ultima.texto, gol: null, cobradas: r.cobrancas.length, fase: "fim" });
    const pen = jogo.penaltis;
    const dif = pen ? pen.nos - pen.eles : jogo.nos - jogo.eles;
    setDestaque({ i: null, balao: null });
    setClima({ lado: dif > 0 ? "nos" : dif < 0 ? "eles" : null, quem: null });
    vivo.current.onFim();
  }, [jogo]);

  const avanca = useCallback(() => {
    const p = passo.current;
    const { roteiro: r, reduce: parado } = vivo.current;
    p.cena++;
    const total = r.cenas.length + r.cobrancas.length;
    if (p.cena >= total) return termina();
    const penal = p.cena - r.cenas.length;
    const c = penal < 0 ? r.cenas[p.cena]! : null;
    const k = penal < 0 ? null : r.cobrancas[penal]!;
    p.falta = (c ?? k)!.dur;
    if (penal === 0) p.falta += 0;
    let feito = false;
    const revela = () => {
      if (feito) return;
      feito = true;
      if (c) {
        setPlacar((a) => ({ ...a, nos: c.nos, eles: c.eles, min: c.min, texto: c.texto ?? (c.nos + c.eles > a.nos + a.eles ? `Gol! Agora está ${c.nos} a ${c.eles}.` : a.texto), gol: c.nos > a.nos ? "nos" : c.eles > a.eles ? "eles" : null }));
        if (c.tipo === "gol" || c.tipo === "penalti-gol") navigator.vibrate?.([20, 40, 50]);
      } else setPlacar((a) => ({ ...a, fase: "penaltis", cobradas: penal + 1, texto: k!.texto ?? a.texto, gol: null }));
    };
    const palco: Palco = {
      som: (s) => vivo.current.play(SONS[s]),
      revela,
      destaca: (i, balao) => setDestaque({ i, balao: balao ?? null }),
      clima: (lado, quem) => setClima({ lado, quem: quem ?? null }),
    };
    setPlacar((a) => ({ ...a, gol: null, min: c ? Math.max(a.min, c.min) : 90 }));
    if (parado) {
      // Sem animação: as peças ficam no lugar, a bola aparece onde o lance terminou.
      const nosso = c ? c.tipo !== "gol-sofrido" : k!.nosso;
      const golaco = c ? c.tipo.includes("gol") : k!.entrou;
      const b = golaco ? px(0.5, nosso || k ? 0.01 : 0.98) : px(0.5, 0.5);
      fisica.poeBola(b.x, b.y);
      if (c?.quem != null) palco.destaca(c.quem);
      else palco.destaca(null);
      if (golaco) palco.som(nosso ? "gol" : "golDeles");
      return revela();
    }
    if (c) encenar(fisica, palco, c, jogo, semente * 31 + p.cena, duelo);
    else {
      if (penal === 0) {
        prepararPenaltis(fisica, jogo);
        setPlacar((a) => ({ ...a, fase: "penaltis" }));
      }
      cobrar(fisica, palco, k!, penal, semente * 37 + penal);
    }
  }, [fisica, jogo, semente, duelo, termina]);

  useEffect(() => {
    fisica.aoBater = (f) => {
      const agora = performance.now();
      if (agora - passo.current.bateu < 90) return;
      passo.current.bateu = agora;
      vivo.current.play(SONS.trombada.map(([a, b, c, d, g]) => [a, b, c, d, g * (0.35 + f * 0.65)] as const));
    };
    let quadro = 0;
    let antes = performance.now();
    const roda = (agora: number) => {
      const dt = Math.min(0.05, (agora - antes) / 1000) * vivo.current.veloz;
      antes = agora;
      const p = passo.current;
      if (!p.acabou) {
        p.falta -= dt;
        if (p.falta <= 0) avanca();
      }
      // Passos curtos: com o dobro da velocidade, ninguém atravessa ninguém.
      for (let resta = dt; resta > 0; resta -= 1 / 60) fisica.passo(Math.min(resta, 1 / 60));
      campo.current?.desenha();
      quadro = requestAnimationFrame(roda);
    };
    quadro = requestAnimationFrame(roda);
    return () => cancelAnimationFrame(quadro);
  }, [avanca, fisica]);

  const pular = useCallback(() => {
    fisica.limpa();
    fisica.arruma();
    termina();
  }, [fisica, termina]);

  const dormindo = useMemo(() => dormindoEm(jogo, placar.min), [jogo, placar.min]);
  const humor = (i: number): Mood => {
    const nosso = i < 5;
    if (dormindo.has(i) && clima.lado !== (nosso ? "nos" : "eles")) return "sleep";
    if (destaque.i === i && destaque.balao === "zzz") return "sleep";
    if (!clima.lado) return "neutral";
    if ((clima.lado === "nos") === nosso) return "happy";
    return clima.quem === i || i % 5 === 0 ? "sad" : "wow";
  };
  // Mãos na cabeça: quem errou, ou o goleiro que tomou.
  const maos = (i: number) => {
    const nosso = i < 5;
    if ((!nosso && !duelo) || clima.lado !== (nosso ? "eles" : "nos") || placar.fase === "fim" || clima.quem === null) return false;
    return clima.quem === i || (clima.quem < 5 !== nosso && i % 5 < 2);
  };
  return { fisica, campo, placar, pular, roupa: { humor, maos, destaque: destaque.i, balao: destaque.balao }, time };
}
