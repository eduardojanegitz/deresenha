"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ADVERSARIOS, type Adversario } from "@/content/timinho";
import type { Campanha as Estado, CartaVista } from "@/engine/timinho";
import { jornalDe, narrar, placarDe } from "@/engine/timinho-narracao";
import { FASES, PONTOS_PARA_PASSAR, type Jogo, type Resultado } from "@/engine/timinho-partida";
import type { RespostaTreino } from "@/engine/timinho-time";
import { ErrorNote, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { BotaoRival } from "./CampoVivo";
import { Fim } from "./Fim";
import { Montagem } from "./Montagem";
import { FASE_NOME, Partida } from "./Partida";
import { jogarTreino } from "./treino";
import { useMontagem } from "./useMontagem";
import "./partida.css";

type Foto = Pick<Estado, "amigos" | "epocas" | "cartas">;

/** O Treino: monta no aparelho, e o servidor sorteia e joga as partidas. `foto` é o baralho. */
export function Campanha({ foto, onCampo, onFim, sair, voltar = "Voltar para a sala" }: { foto: Foto; onCampo?: (emCampo: boolean) => void; onFim?: () => void; sair?: () => void; voltar?: string }) {
  const { v, agir, time, zera } = useMontagem(foto);
  const [jogada, setJogada] = useState<RespostaTreino | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const entrar = async () => {
    if (!time || buscando) return;
    setBuscando(true);
    setErro(null);
    const r = await jogarTreino(time);
    setBuscando(false);
    if (!r.ok) return setErro(r.message);
    setJogada(r.data);
  };
  const denovo = () => {
    setJogada(null);
    zera();
    setErro(null);
  };

  if (!v || !time || !jogada) {
    return (
      <Montagem v={v} agir={agir}>
        {(outro) => (
          <>
            <button className="btn btn-gema" disabled={buscando} onClick={entrar}>
              {buscando ? "Chamando o juiz…" : "Entrar em campo"}
            </button>
            <button className="btn btn-ghost" disabled={buscando} onClick={outro}>
              Montar outro time
            </button>
            <ErrorNote message={erro} />
          </>
        )}
      </Montagem>
    );
  }
  return (
    <Jogos time={time} jogada={jogada} olho={v.modo === "olho"} onCampo={onCampo} onFim={onFim}>
      <button className="btn btn-ghost" onClick={denovo}>
        Montar outro time
      </button>
      {sair && (
        <button className="btn btn-ghost" onClick={sair}>
          {voltar}
        </button>
      )}
    </Jogos>
  );
}

/** Os sete jogos e a capa do jornal. `children`: os botões do fim. */
export function Jogos({ time, jogada, olho, onCampo, onFim, convite, children }: { time: readonly CartaVista[]; jogada: RespostaTreino; olho: boolean; onCampo?: (emCampo: boolean) => void; onFim?: () => void; convite?: string; children: React.ReactNode }) {
  const [etapa, setEtapa] = useState<"caminho" | "partida" | "fim">("caminho");
  const [g, setG] = useState(0);
  const [veloz, setVeloz] = useState(1);
  const avisa = useRef({ onFim, onCampo });
  avisa.current = { onFim, onCampo };
  useEffect(() => {
    if (etapa === "fim") avisa.current.onFim?.();
    window.scrollTo({ top: 0 });
  }, [etapa]);
  useEffect(() => {
    avisa.current.onCampo?.(true);
    return () => avisa.current.onCampo?.(false);
  }, []);
  const topo = useRef<HTMLDivElement>(null);
  useTone("noite");
  useEffect(() => {
    if (etapa === "caminho") topo.current?.querySelector<HTMLElement>("h1")?.focus({ preventScroll: true });
  }, [etapa, g]);

  const { resultado: r, semente } = jogada;
  const roteiros = useMemo(() => narrar(semente, time, r), [semente, time, r]);
  const jornal = useMemo(() => jornalDe(semente, time, r, roteiros), [semente, time, r, roteiros]);
  const ultimo = g === r.jogos.length - 1;
  return (
    <div ref={topo} className="pt-4 pb-2">
      {etapa === "caminho" && <Caminho r={r} g={g} onJogar={() => setEtapa("partida")} onFim={() => setEtapa("fim")} />}
      {etapa === "partida" && (
        <Partida
          key={g}
          jogo={r.jogos[g]!}
          roteiro={roteiros[g]!}
          time={time}
          semente={semente + g}
          veloz={veloz}
          setVeloz={setVeloz}
          seguir={ultimo ? "Ver o fim da campanha" : "Seguir"}
          onSeguir={() => {
            if (ultimo) return setEtapa("fim");
            setG(g + 1);
            setEtapa("caminho");
          }}
        />
      )}
      {etapa === "fim" && (
        <Fim r={r} time={time} jornal={jornal} olho={olho} convite={convite}>
          {children}
        </Fim>
      )}
    </div>
  );
}

/* ---------- o caminho ---------- */

const CURTO = ["1º jogo", "2º jogo", "3º jogo", "Oitavas", "Quartas", "Semi", "Final"];
export const pontosAte = (jogos: readonly Jogo[], g: number) => jogos.slice(0, Math.min(3, g)).reduce((t, j) => t + (j.resultado === "vitoria" ? 3 : j.resultado === "empate" ? 1 : 0), 0);

/** Os sete jogos em linha: placar nos que já foram, bolinha nos que faltam. */
/** `agora` é o próximo jogo; −1 mostra a campanha encerrada. */
export function Trilha({ jogos, agora }: { jogos: readonly Jogo[]; agora: number }) {
  return (
    <ol className="grid grid-cols-7 gap-1.5 lg:gap-3">
      {FASES.map((_, i) => {
        const j = agora < 0 || i < agora ? jogos[i] : undefined;
        const passou = j && (j.resultado === "vitoria" || (j.penaltis && j.penaltis.nos > j.penaltis.eles));
        const estado = !j ? (i === agora ? "agora" : "falta") : passou ? "venceu" : j.resultado === "empate" && !j.penaltis ? "empatou" : "perdeu";
        const dito = !j ? (estado === "agora" ? "é agora" : agora < 0 ? "não teve" : "ainda não") : `${j.nos} a ${j.eles}${j.penaltis ? `, ${j.penaltis.nos} a ${j.penaltis.eles} nos pênaltis` : ""}`;
        return (
          <li key={i} className="tim-passo" data-estado={estado} aria-label={`${i < 3 ? CURTO[i] : FASE_NOME[FASES[i]!]}: ${dito}`}>
            <span className="tim-passo-placa num" aria-hidden="true">
              {j ? `${j.nos}×${j.eles}` : i === agora ? "?" : ""}
            </span>
            <span className="tim-passo-nome" aria-hidden="true">
              {i < 3 ? `${i + 1}º` : CURTO[i]}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** A camisa do adversário, inventada, só com cor e estampa. */
function Camisa({ time }: { time: Adversario }) {
  const { cor, detalhe, estampa } = time.uniforme;
  const corpo = "M30 8L12 17L3 36L17 42L21 35V84H79V35L83 42L97 36L88 17L70 8Q50 22 30 8Z";
  return (
    <svg viewBox="0 0 100 94" className="h-auto w-full overflow-visible" aria-hidden="true">
      <clipPath id={`camisa-${time.id}`}>
        <path d={corpo} />
      </clipPath>
      <path d={corpo} fill="var(--color-noite-3)" transform="translate(0 6)" />
      <path d={corpo} fill={cor} />
      <g clipPath={`url(#camisa-${time.id})`} fill={detalhe}>
        {estampa === "listras" && [16, 36, 56, 76].map((x) => <rect key={x} x={x} width={9} height={90} />)}
        {estampa === "faixa" && <path d="M10 6L30 0L92 78L74 92Z" />}
        {estampa === "xadrez" && Array.from({ length: 48 }, (_, i) => <rect key={i} x={(i % 6) * 18 + (Math.floor(i / 6) % 2) * 9} y={Math.floor(i / 6) * 11.500} width={9} height={11.500} />)}
        {estampa === "liso" && <path d="M0 14L16 20L6 44L-8 36ZM100 14L84 20L94 44L108 36Z" />}
      </g>
      <path d={corpo} fill="none" stroke="var(--color-tinta)" strokeWidth={3} strokeLinejoin="round" />
      <path d="M30 8Q50 26 70 8" fill="none" stroke="var(--color-tinta)" strokeWidth={6} strokeLinecap="round" />
      <path d="M30 8Q50 26 70 8" fill="none" stroke={detalhe} strokeWidth={2.500} strokeLinecap="round" />
    </svg>
  );
}

function Caminho({ r, g, onJogar, onFim }: { r: Resultado; g: number; onJogar: () => void; onFim: () => void }) {
  const reduce = !!useReducedMotion();
  const { play } = useSound();
  const adv = ADVERSARIOS[g]!;
  const fase = FASES[g]!;
  const antes = r.jogos[g - 1];
  const pontos = pontosAte(r.jogos, g);
  const recado =
    fase === "grupo"
      ? g === 0
        ? `Três jogos no grupo. Passa com ${PONTOS_PARA_PASSAR} pontos.`
        : pontos >= PONTOS_PARA_PASSAR
          ? `Já são ${pontos} pontos: a vaga está garantida.`
          : `${pontos === 1 ? "1 ponto" : `${pontos} pontos`} até aqui. Faltam ${PONTOS_PARA_PASSAR - pontos} para passar.`
      : antes?.penaltis
        ? "Passou nos pênaltis. Se perder agora, acabou."
        : g === 3
          ? `Passou do grupo com ${pontos} pontos. Agora, quem perder vai para casa.`
          : g === 6
            ? "Só falta um."
            : `${placarDe(antes!.nos, antes!.eles)} no último. Se perder agora, acabou.`;
  useEffect(() => play("reveal"), [play]);
  return (
    <div className="mx-auto grid max-w-[520px] gap-5 lg:max-w-[760px] lg:gap-7">
      <Trilha jogos={r.jogos} agora={g} />
      <div className="text-center">
        <h1 tabIndex={-1} className="outline-none">
          {fase === "grupo" ? CURTO[g] : FASE_NOME[fase]}
        </h1>
        <p className="mt-1.5 text-[17px] text-balance text-[var(--fg-2)]">{recado}</p>
      </div>
      <motion.div className="tim-rival" style={{ "--cor": adv.uniforme.cor } as React.CSSProperties} initial={reduce ? { opacity: 0 } : { y: 60, rotate: 4, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-end gap-6 px-3">
          <motion.div initial={reduce ? false : { y: -30, rotate: -10 }} animate={{ y: 0, rotate: -5 }} transition={{ type: "spring", stiffness: 260, damping: 11, delay: 0.12 }}>
            <Camisa time={adv} />
          </motion.div>
          <motion.div className="mb-[14%]" initial={reduce ? false : { y: -50, scaleY: 1.15 }} animate={{ y: 0, scaleY: 1 }} transition={{ type: "spring", stiffness: 340, damping: 12, delay: 0.2 }}>
            <BotaoRival time={adv} kind={adv.capitao.piece} mood="sus" capitao />
          </motion.div>
        </div>
        <h2 className="fig-nome text-center !text-[clamp(30px,8.4vw,46px)]">{adv.name}</h2>
        <motion.blockquote className="tim-provoca" initial={reduce ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 17, delay: 0.42 }}>
          <p>“{adv.provocacao}”</p>
          <cite>{adv.capitao.name}, camisa 10</cite>
        </motion.blockquote>
      </motion.div>
      <div className="grid gap-2.5 lg:mx-auto lg:w-[420px]">
        <button className="btn btn-gema" onClick={onJogar}>
          Bola rolando
        </button>
        <button className="min-h-11 justify-self-center text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={onFim}>
          Pular para o fim da campanha
        </button>
      </div>
    </div>
  );
}
