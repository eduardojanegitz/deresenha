"use client";

import { motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { VAGAS, VAGA_NOME, type CartaVista } from "@/engine/timinho";
import type { Jornal } from "@/engine/timinho-narracao";
import { FASES, type Resultado } from "@/engine/timinho-partida";
import { Toggle } from "@/ui/play";
import { shareCanvas } from "@/ui/shareResult";
import { TIMINHO } from "@/content/timinho";
import { Ampliada } from "./Album";
import { LUGAR } from "./Campinho";
import { Trilha } from "./Campanha";
import { Botao } from "./Craque";
import { Figurinha } from "./Figurinha";
import { FinalCampo } from "./FinalCampo";
import { Gramado } from "./Gramado";
import { desenharCapa } from "./imagem";
import { adversarioDe } from "./Partida";

const ROTULO = ["1º jogo", "2º jogo", "3º jogo", "Oitavas", "Quartas", "Semi", "Final"];

export function Fim({ r, time, jornal, olho, convite, children }: { r: Resultado; time: readonly CartaVista[]; jornal: Jornal; olho: boolean; convite?: string; children: React.ReactNode }) {
  const reduce = !!useReducedMotion();
  const [vendo, setVendo] = useState<string | null>(null);
  const fechar = useCallback(() => setVendo(null), []);
  const final = r.perfeita ? "perfeita" : r.campeao ? "campeao" : "derrota";
  const saldo = r.saldo > 0 ? `+${r.saldo}` : r.saldo < 0 ? `−${-r.saldo}` : "0";
  return (
    <div className="tim-fim">
      <div className="tim-fim-campo" data-final={final}>
        <FinalCampo time={time} final={final} />
      </div>
      <div className="grid min-w-0 content-start gap-6">
        <motion.div className="grid gap-3 text-center lg:text-left" initial={reduce ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <h1 className="text-[clamp(28px,7.6vw,46px)] leading-[1.04] text-balance [overflow-wrap:anywhere]">{jornal.manchete}</h1>
          <p className="num text-[17px] text-[var(--fg-2)]">
            {r.vitorias === 1 ? "1 vitória" : `${r.vitorias} vitórias`}, saldo {saldo}
            {olho && <span className="ml-2 inline-block rounded-full bg-[var(--color-gema)] px-3 py-0.5 font-display text-[15px] font-extrabold text-[var(--color-tinta)]">★ No olho</span>}
          </p>
        </motion.div>
        <Trilha jogos={r.jogos} agora={-1} />
        <Capa r={r} time={time} jornal={jornal} olho={olho} convite={convite} />
        <div className="grid gap-2.5 sm:grid-cols-2">{children}</div>
        <section>
          <h2 className="mb-3">{olho ? "Agora com os números" : "O time"}</h2>
          <ul className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5">
            {time.map((c, i) => (
              <li key={c.id}>
                <button className="block w-full rounded-xl text-left transition-transform active:scale-95" onClick={() => setVendo(c.id)} aria-label={`Ver ${c.vetada ? "a reserva" : `${c.nome} ${c.apelido}`}`}>
                  <Figurinha carta={c} mini inclina />
                </button>
                <span className="mt-2.5 block text-center text-[14px] font-semibold text-[var(--fg-2)]">{VAGA_NOME[VAGAS[i]!]}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Ampliada carta={time.find((c) => c.id === vendo) ?? null} onFechar={fechar} />
    </div>
  );
}

/** A capa do jornal: fica pronta sozinha, para o botão responder na hora (o iPhone exige). */
function Capa({ r, time, jornal, olho, convite }: { r: Resultado; time: readonly CartaVista[]; jornal: Jornal; olho: boolean; convite?: string }) {
  // O link da turma nunca entra sozinho: quem recebe a imagem poderia entrar.
  const [comLink, setComLink] = useState(false);
  const link = comLink ? convite : undefined;
  const estudio = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vale = true;
    let feita: string | null = null;
    const timer = window.setTimeout(async () => {
      const casa = estudio.current;
      if (!casa) return;
      try {
        const canvas = await desenharCapa({
          manchete: jornal.manchete,
          pior: jornal.pior,
          olho,
          link: link?.replace(/^https?:\/\//, ""),
          data: new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }),
          gramado: casa.querySelector<SVGSVGElement>("[data-gramado] svg")!,
          time: time.map((c, i) => ({ nome: c.vetada ? "Reserva" : c.nome, u: LUGAR[VAGAS[i]!][0], v: LUGAR[VAGAS[i]!][1], el: casa.querySelector<HTMLElement>(`[data-peca="${i}"]`)! })),
          jogos: FASES.map((_, i) => {
            const j = r.jogos[i];
            return { rotulo: ROTULO[i]!, placar: j ? `${j.nos}×${j.eles}` : null, penaltis: j?.penaltis ? `${j.penaltis.nos}×${j.penaltis.eles}` : null, resultado: j ? j.resultado : null, adversario: adversarioDe(j ?? r.jogos[0]!) };
          }),
        });
        const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/png"));
        if (!vale || !blob) return;
        tela.current = canvas;
        feita = URL.createObjectURL(blob);
        setUrl(feita);
      } catch {
        if (vale) setAviso("Este aparelho não conseguiu fazer a imagem.");
      }
    }, 700);
    return () => {
      vale = false;
      window.clearTimeout(timer);
      if (feita) URL.revokeObjectURL(feita);
      tela.current = null;
      setUrl(null);
    };
  }, [r, time, jornal, olho, link]);

  const enviar = async () => {
    if (!tela.current) return;
    const como = await shareCanvas(tela.current, `${TIMINHO.slug}.png`, TIMINHO.name);
    if (como === "downloaded") setAviso("A capa foi baixada neste aparelho.");
  };
  const acoes = (
    <>
      <button className="btn btn-gema" disabled={!url} onClick={enviar}>
        Compartilhar
      </button>
      <p role="status" className="text-[14px] font-semibold text-[var(--fg-2)] empty:hidden">
        {url && aviso}
      </p>
    </>
  );
  return (
    <section className="tim-capa">
      <div className="tim-capa-foto">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={`Capa do jornal: ${jornal.manchete}. A pior jogada: ${jornal.pior}`} width={1080} height={1920} />
        ) : (
          <span className="grid h-full place-items-center px-3 text-center text-[15px] font-semibold text-[var(--color-tinta-2)]">{aviso ?? "Imprimindo o jornal…"}</span>
        )}
      </div>
      <div className="grid content-center gap-3">
        <h2>Saiu no jornal</h2>
        <p className="text-[15px] text-[var(--fg-2)]">A imagem mostra os nomes do time. Confira antes de mandar para fora da turma.</p>
        {!convite && acoes}
      </div>
      {convite && (
        <div className="col-span-full grid gap-3">
          <Toggle checked={comLink} onChange={setComLink}>
            Pôr o link da turma na imagem. Quem receber vai poder entrar.
          </Toggle>
          {acoes}
        </div>
      )}
      {/* Fora da tela, só para virar foto. */}
      <div ref={estudio} className="pointer-events-none fixed top-0 left-[-9999px] w-[400px]" aria-hidden="true">
        <div data-gramado="" className="relative h-[372px]">
          <Gramado />
        </div>
        {time.map((c, i) => (
          <span key={i} data-peca={i} className="block w-[74px]">
            <Botao kind={c.piece ?? "pino"} cor={c.cor ?? "tijolo"} acessorios={c.acessorios} mood={r.campeao ? "happy" : i === jornal.culpado ? "sad" : "neutral"} />
          </span>
        ))}
      </div>
    </section>
  );
}
