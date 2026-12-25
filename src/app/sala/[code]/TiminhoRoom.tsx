"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { PIECES } from "@/brand/Piece";
import { ACESSORIO_IDS, ACESSORIO_NOME, APELIDO_MAX, FRASE_MAX, MAX_ACESSORIOS, PODER_IDS, PODERES, TIMINHO, type AcessorioId, type PoderId } from "@/content/timinho";
import { APELIDOS_SUGERIDOS, EPOCAS_SUGERIDAS, FRASES_SUGERIDAS } from "@/content/timinho-convocacao";
import type { CopaView } from "@/engine/timinho-copa";
import { AVISO_VETO, type CartaVista } from "@/engine/timinho";
import { FIGURINHAS_MIN } from "@/engine/timinho-baralho";
import { AVALIAR_MS, CRIAR_MS, EPOCA_MAX, EPOCAS_MAX, EPOCAS_MIN, FOLGA_MS, lerEpocas, limparTexto, type BaralhoVista, type ConvView, type Voto } from "@/engine/timinho-convocacao";
import { Album, Ampliada } from "@/games/timinho/Album";
import { Craque } from "@/games/timinho/Craque";
import { Figurinha } from "@/games/timinho/Figurinha";
import { SOM_RARIDADE, SONS } from "@/games/timinho/sons";
import "@/games/timinho/convocacao.css";
import type { RoomView } from "@/rooms/room";
import { FitText } from "@/ui/FitText";
import { Progress, Sheet, useTone } from "@/ui/play";
import { useSound } from "@/ui/sound";
import { Shell, Status, useCommon, type Common } from "./ExtraRooms";
import { useDeadline, type Room } from "./RoomScreen";
import { useAbrirTreino } from "./TiminhoTreino";

// Montagem, campo e chave só baixam quando o mata-mata começa.
const CopaRoom = dynamic(() => import("./CopaRoom").then((m) => m.CopaRoom));

/* Hora da Convocação: a turma cria as figurinhas do Timinho (motor em src/engine/timinho-convocacao.ts). */

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
type Falta = ConvView["falta"];

/** "Faltam 6 figurinhas e 1 amigo", ou que já dá para jogar. */
export function textoFalta(f: Falta) {
  if (f.pronto) return f.paraIdeal > 0 ? `Já dá time. Com mais ${f.paraIdeal}, fica no ponto.` : "Baralho completo.";
  const partes = [f.figurinhas > 0 && plural(f.figurinhas, "figurinha", "figurinhas"), f.amigos > 0 && `${plural(f.amigos, "amigo diferente", "amigos diferentes")}`].filter(Boolean);
  const um = f.figurinhas + f.amigos === 1 || (f.figurinhas === 1 && f.amigos > 0) || (f.figurinhas === 0 && f.amigos === 1);
  return `${um ? "Falta" : "Faltam"} ${partes.join(" e ")}.`;
}
export const resumoBaralho = (b: BaralhoVista) => `${plural(b.cartas.length, "figurinha", "figurinhas")}. ${textoFalta(b.falta)}`;

const useVeto = (room: Room) => useCallback((id: string) => room.act({ type: "baralho", op: "apagar", id }), [room]);

export function TiminhoRoom({ view, room }: Common) {
  return "modo" in (view.match!.state as ConvView | CopaView) ? <CopaRoom view={view} room={room} /> : <Convocacao view={view} room={room} />;
}

function Convocacao({ view, room }: Common) {
  const s = view.match!.state as ConvView;
  const naMesa = s.phase === "mostrar" || s.phase === "nota";
  useTone(naMesa ? "noite" : null);
  const chave = naMesa ? `${s.round}-mesa-${s.vez}` : `${s.round}-${s.phase}`;
  if (s.phase === "end") return <Fim view={view} room={room} s={s} />;
  return (
    <Shell view={view} room={room} phaseKey={chave}>
      {s.phase === "aviso" && <Aviso view={view} room={room} s={s} />}
      {s.phase === "criar" && <Criar key={s.round} view={view} room={room} s={s} />}
      {naMesa && <NaMesa key={chave} view={view} room={room} s={s} />}
    </Shell>
  );
}

type Tela = Common & { s: ConvView };

/* ---------- antes de cada rodada ---------- */

function Aviso({ view, room, s }: Tela) {
  const { amHost, hostName, game } = useCommon({ view, room });
  const { play } = useSound();
  return (
    <>
      <Progress round={s.round} total={s.config.rounds} />
      <div className="grid justify-items-center gap-3 pt-1 text-center">
        <Fila s={s} />
        <h1 className="text-[clamp(34px,10vw,52px)] leading-[0.98] text-balance">{s.round === 1 ? "Hora da Convocação" : "Mais uma convocação"}</h1>
        <p className="max-w-[32ch] text-[17px] leading-snug text-balance">Você recebe alguém da turma e uma época. Em 60 segundos, crie a figurinha dessa pessoa.</p>
      </div>
      <p className="mx-auto max-w-[19ch] -rotate-2 rounded-[22px] bg-[var(--color-gema)] px-6 py-4 text-center font-display text-[24px] leading-[1.08] font-black text-balance text-[var(--color-tinta)] shadow-[0_6px_0_var(--color-gema-d)]">Só vale se a pessoa também for rir.</p>
      <AlbumVazio quantas={s.quantas} falta={s.falta} />
      {amHost ? (
        <button className="btn btn-gema" disabled={room.pending} onClick={() => game({ type: "seguir" }).then((ok) => ok && play(SONS.pula))}>
          Começar a criar
        </button>
      ) : (
        <p className="muted py-2 text-center">Esperando {hostName} começar.</p>
      )}
    </>
  );
}

/** A turma em fila, como time que entra em campo. */
function Fila({ s }: { s: ConvView }) {
  const reduce = useReducedMotion();
  const n = s.players.length;
  return (
    <div className="flex justify-center" aria-hidden="true">
      {s.players.map((p, i) => (
        <motion.span key={p.id} style={{ width: n > 8 ? 46 : 58, marginLeft: i ? (n > 6 ? -14 : -5) : 0, zIndex: n - i }} initial={reduce ? false : { y: 50, opacity: 0, rotate: 12 }} animate={{ y: i % 2 ? 5 : 0, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 380, damping: 17, delay: 0.1 + i * 0.07 }}>
          <Craque kind={p.piece} mood={i % 3 === 1 ? "wow" : "happy"} alive blinkDelay={i * 0.7} />
        </motion.span>
      ))}
    </div>
  );
}

/** Os espaços do álbum que ainda faltam: enche conforme a turma cria. */
function AlbumVazio({ quantas, falta }: { quantas: number; falta: Falta }) {
  const vagas = Math.max(FIGURINHAS_MIN, Math.min(24, quantas));
  return (
    <div className="grid gap-2.5 rounded-[24px] bg-[var(--card)] px-4 pt-3.5 pb-4 shadow-[inset_0_0_0_2.5px_var(--line)]">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[15px]">
        <b className="font-display text-[18px] font-extrabold">Baralho da turma</b>
        <span>{textoFalta(falta)}</span>
      </p>
      <div className="flex flex-wrap gap-1.5" aria-hidden="true">
        {Array.from({ length: vagas }, (_, i) => (
          <span key={i} className={`h-[27px] w-[19px] rounded-[5px] ${i < quantas ? "bg-[var(--color-gema)] shadow-[0_2.5px_0_var(--color-gema-d)]" : "border-2 border-dashed border-[var(--fg-2)] opacity-50"}`} />
        ))}
      </div>
    </div>
  );
}

/* ---------- criar ---------- */

const sorteia = <T,>(lista: readonly T[], menos?: T) => {
  const pode = lista.filter((x) => x !== menos);
  return pode[Math.floor(Math.random() * pode.length)]!;
};

function Criar({ view, room, s }: Tela) {
  const { offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = useReducedMotion();
  const left = useDeadline(view, room, FOLGA_MS);
  const [apelido, setApelido] = useState("");
  const [frase, setFrase] = useState("");
  const [poder, setPoder] = useState<PoderId | null>(null);
  const [acessorios, setAcessorios] = useState<AcessorioId[]>([]);
  const mandou = s.prontos.includes(view.me);
  const t = s.tarefa;

  // O tempo acabou: manda o que já foi escrito. Um atraso sorteado evita a turma inteira chegar no mesmo instante.
  const rascunho = useRef({ apelido, frase, poder, acessorios });
  rascunho.current = { apelido, frase, poder, acessorios };
  const enviar = useRef((parcial: boolean) => game({ type: "criar", ...rascunho.current, parcial }, parcial));
  enviar.current = (parcial) => game({ type: "criar", ...rascunho.current, parcial }, parcial);
  const acabou = left === 0 && !!t && !mandou;
  useEffect(() => {
    if (!acabou) return;
    let vivo = true;
    let id = 0;
    const tenta = async (vezes: number) => {
      const ok = await enviar.current(true);
      if (!ok && vivo && vezes > 1) id = window.setTimeout(() => tenta(vezes - 1), 350);
    };
    id = window.setTimeout(() => tenta(3), Math.random() * 900);
    return () => {
      vivo = false;
      window.clearTimeout(id);
    };
  }, [acabou]);

  const status = <Status players={s.players.filter((p) => s.esperados.includes(p.id))} done={s.prontos} offline={offline} label="Quem já criou" me={view.me} />;
  if (!t || mandou)
    return (
      <>
        <Relogio left={left} total={CRIAR_MS / 1000} />
        <div className="grid justify-items-center gap-5 pt-2 text-center">
          <h1>{t ? "Convocação enviada" : "A turma está criando"}</h1>
          <motion.div className="w-[min(46vw,190px)]" initial={reduce ? false : { y: -40, rotate: -14, scale: 1.25 }} animate={{ y: 0, rotate: -4, scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 15 }}>
            <Figurinha carta={VERSO} virada={false} />
          </motion.div>
          <p className="max-w-[28ch] text-[17px] text-balance">{t ? "Ninguém vai saber que foi você. Disfarce bem." : "Você entra na próxima rodada."}</p>
        </div>
        {status}
      </>
    );

  const cor = PIECES[t.cor ?? "bolota"];
  const vestir = (id: AcessorioId) => {
    play(acessorios.includes(id) ? "tap" : SONS.pula);
    // Já tem dois? O mais antigo sai para o novo entrar.
    setAcessorios((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id].slice(-MAX_ACESSORIOS)));
  };
  const falta = !limparTexto(apelido, APELIDO_MAX) ? "apelido" : !limparTexto(frase, FRASE_MAX) ? "frase" : !poder ? "poder" : null;
  // Faltou algo? O botão leva até lá em vez de ficar apagado.
  const irPara = (id: string) => {
    const el = document.getElementById(`conv-${id}`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  };
  return (
    <>
      <Relogio left={left} total={CRIAR_MS / 1000} />
      <h1 className="text-center !text-[clamp(22px,6.2vw,30px)] leading-[1.08] text-balance [overflow-wrap:anywhere]">
        Convoque {t.nome}, versão {t.epoca}
      </h1>
      <div className="grid gap-5 lg:grid-cols-[1.05fr_1fr] lg:items-start">
        <div className="conv-ficha" style={{ "--amigo": cor.c, "--amigo-d": cor.d, "--amigo-t": cor.t } as React.CSSProperties}>
          <div className="conv-janela">
            <div className="conv-raios" />
            <motion.div key={acessorios.join()} className="relative z-[1] mb-[10px] h-[72%]" initial={reduce ? false : { scale: 0.86, rotate: -5 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 480, damping: 13 }}>
              <Craque kind={t.piece ?? "bolota"} cor={t.cor} acessorios={acessorios} mood={apelido && frase ? "happy" : "neutral"} alive className="h-full" />
            </motion.div>
            <div className="absolute inset-y-2 right-2 z-[2] flex flex-col justify-between" role="group" aria-label={`Acessórios, até ${MAX_ACESSORIOS}`}>
              {ACESSORIO_IDS.slice(0, 3).map((id) => (
                <BotaoAcessorio key={id} id={id} on={acessorios.includes(id)} onClick={() => vestir(id)} />
              ))}
            </div>
            <div className="absolute inset-y-2 left-2 z-[2] flex flex-col justify-end gap-2">
              {ACESSORIO_IDS.slice(3).map((id) => (
                <BotaoAcessorio key={id} id={id} on={acessorios.includes(id)} onClick={() => vestir(id)} />
              ))}
            </div>
          </div>
          <div className="relative z-[2] -mt-7">
            <FitText text={t.nome} min={20} max={38} minHeight="44px" className="fig-nome text-center" />
          </div>
          <Campo id="apelido" valor={apelido} setValor={setApelido} max={APELIDO_MAX} rotulo="Apelido desta versão" dica="do último pedaço" sugestoes={APELIDOS_SUGERIDOS} destaque />
          <Campo id="frase" valor={frase} setValor={setFrase} max={FRASE_MAX} rotulo={`Lá vem ${t.nome}, que…`} dica="chegou por último e reclamou da demora" sugestoes={FRASES_SUGERIDAS} linhas={2} />
        </div>

        <fieldset className="grid min-w-0 gap-2">
          <legend className="label mb-1">Poder em campo</legend>
          <p id="conv-poder" tabIndex={-1} className="min-h-[21px] text-[15px] leading-snug outline-none" aria-live="polite">
            {poder ? PODERES[poder].text : "Escolha um. O efeito aparece aqui."}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {PODER_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={poder === id}
                onClick={() => {
                  setPoder(id);
                  play("tap");
                }}
                className={`min-h-[50px] rounded-[18px] border-[2.5px] px-3 py-1.5 text-left transition-transform active:scale-95 ${poder === id ? "border-[var(--color-tinta)] bg-[var(--color-gema)] text-[var(--color-tinta)] shadow-[0_4px_0_var(--color-gema-d)]" : "border-[var(--line)] bg-[var(--card)]"}`}
              >
                <b className="block font-display text-[15.5px] leading-tight font-extrabold">{PODERES[id].name}</b>
              </button>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="sticky-cta z-20 !mt-0">
        <button className={`btn ${falta ? "" : "btn-gema"}`} disabled={room.pending || acabou} onClick={() => (falta ? irPara(falta) : enviar.current(false).then((ok) => ok && play(SONS.cai)))}>
          {acabou ? "Tempo! Enviando…" : falta ? { apelido: "Falta o apelido", frase: "Falta a frase", poder: "Falta o poder" }[falta] : "Convocar"}
        </button>
      </div>
    </>
  );
}

const VERSO: CartaVista = { id: "verso", vetada: false, nome: "", piece: "tijolo", cor: null, apelido: "", frase: "", epoca: "", acessorios: [], raridade: null, atributos: null, poder: null };

/** Barra que esvazia, com os segundos em número grande. */
function Relogio({ left, total }: { left: number | null; total: number }) {
  const l = Math.min(total, left ?? total);
  const fim = l <= 10;
  return (
    <div className="sticky top-[60px] z-20 -mx-1 flex items-center gap-3 rounded-full bg-[var(--card)] py-1.5 pr-4 pl-5 shadow-[0_3px_0_var(--line)]" role="timer" aria-label={`${l} segundos`}>
      <span className="h-3 flex-1 overflow-hidden rounded-full bg-[var(--line)]" aria-hidden="true">
        <i className={`block h-full origin-left rounded-full transition-transform duration-300 ease-linear ${fim ? "bg-[var(--color-erro)]" : "bg-[var(--color-gema)]"}`} style={{ transform: `scaleX(${l / total})` }} />
      </span>
      <span className={`num w-[1.4em] text-right text-[28px] leading-none ${fim ? "text-[var(--color-erro)]" : ""}`} aria-hidden="true">
        {l}
      </span>
    </div>
  );
}

function BotaoAcessorio({ id, on, onClick }: { id: AcessorioId; on: boolean; onClick: () => void }) {
  return (
    <motion.button type="button" whileTap={{ scale: 0.85 }} aria-pressed={on} aria-label={ACESSORIO_NOME[id]} title={ACESSORIO_NOME[id]} onClick={onClick} className={`grid size-11 place-items-center rounded-full border-[2.5px] ${on ? "border-[var(--color-tinta)] bg-[var(--color-gema)] shadow-[0_3px_0_var(--color-tinta)]" : "border-[rgba(20,36,30,.25)] bg-white"}`}>
      <IconeAcessorio id={id} />
    </motion.button>
  );
}

function IconeAcessorio({ id }: { id: AcessorioId }) {
  const t = { stroke: "#14241e", strokeWidth: 2, strokeLinejoin: "round", strokeLinecap: "round" } as const;
  return (
    <svg viewBox="0 0 32 32" width={30} height={30} aria-hidden="true">
      {id === "escuros" && <path d="M3 12h26M5 12v4a5 5 0 0 0 10 0v-4M17 12v4a5 5 0 0 0 10 0v-4" {...t} fill="#14241e" />}
      {id === "gravata" && <path d="M12 5h8l-2.500 5L22 22l-6 6-6-6 4.500-12Z" {...t} fill="#e2434b" />}
      {id === "avental" && <path d="M11 13 8 5M21 13l3-8M9 13h14l3 13q-10 4-20 0ZM12 18h8v3q-4 2.500-8 0Z" {...t} fill="#fff" />}
      {id === "olheira" && (
        <g fill="none" {...t}>
          <path d="M5 13h9M18 13h9" />
          <path d="M6 18q3.500 4 7.500 0M19 18q3.500 4 7.500 0M7.500 23q2 2 4.500 0M20.500 23q2 2 4.500 0" stroke="#5b3a94" />
        </g>
      )}
      {id === "fone" && (
        <g {...t}>
          <path d="M6 18v-3a10 10 0 0 1 20 0v3" fill="none" strokeWidth={3} />
          <rect x={3} y={16} width={7} height={11} rx={3.5} fill="#e2434b" />
          <rect x={22} y={16} width={7} height={11} rx={3.5} fill="#e2434b" />
        </g>
      )}
    </svg>
  );
}

/** Campo escrito direto na figurinha. O dado dá uma ideia, mas nunca passa por cima do que a pessoa escreveu. */
function Campo({ id, valor, setValor, max, rotulo, dica, sugestoes, linhas = 1, destaque = false }: { id: string; valor: string; setValor: (v: string) => void; max: number; rotulo: string; dica: string; sugestoes: readonly string[]; linhas?: number; destaque?: boolean }) {
  const { play } = useSound();
  const [giro, setGiro] = useState(0);
  const dado = valor === "" || sugestoes.includes(valor);
  return (
    <div className={`conv-linha flex items-center gap-1 pr-1.5 ${destaque ? "bg-[var(--amigo)]" : "bg-[var(--amigo-t)]"}`}>
      <label className="grid min-w-0 flex-1 gap-0.5 py-2 pl-3.5">
        <span className="flex justify-between gap-2 text-[13px] leading-tight font-semibold">
          <span className="min-w-0 truncate">{rotulo}</span>
          {valor.length > max * 0.7 && <span aria-hidden="true">{max - valor.length}</span>}
        </span>
        <textarea
          id={`conv-${id}`}
          rows={linhas}
          className={`conv-campo leading-[1.2] ${destaque ? "font-display text-[21px] font-extrabold" : "text-[17px] font-semibold"}`}
          value={valor}
          maxLength={max}
          placeholder={`Ex.: ${dica}`}
          enterKeyHint="done"
          autoComplete="off"
          onChange={(e) => setValor(e.target.value.replace(/\n/g, " "))}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            e.currentTarget.blur();
          }}
        />
      </label>
      {dado && (
        <button
          type="button"
          className="grid w-[58px] shrink-0 justify-items-center gap-0.5 self-stretch py-1.5 text-[13px] font-bold"
          onClick={() => {
            setGiro((g) => g + 1);
            setValor(sorteia(sugestoes, valor));
            play(SONS.dado);
          }}
        >
          <motion.svg viewBox="0 0 32 32" width={30} height={30} className="self-end" animate={{ rotate: giro * 180 }} transition={{ type: "spring", stiffness: 260, damping: 14 }} aria-hidden="true">
            <rect x={4} y={4} width={24} height={24} rx={7} fill="#fff" stroke="#14241e" strokeWidth={2.2} />
            <g fill="#14241e">
              <circle cx={11} cy={11} r={2.3} />
              <circle cx={21} cy={21} r={2.3} />
              <circle cx={16} cy={16} r={2.3} />
            </g>
          </motion.svg>
          <span className="self-start leading-none">Ideia</span>
        </button>
      )}
    </div>
  );
}

/* ---------- uma figurinha por vez ---------- */

const CONTROLES = [
  ["chute", "Chute", "var(--color-chiclete)"],
  ["marcacao", "Marcação", "var(--color-ceu)"],
  ["folego", "Fôlego", "var(--color-menta)"],
] as const;
const BOLA = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18.500" fill="#fff" stroke="#14241e" stroke-width="2.500"/><path d="M20 12.500l7 5.100-2.700 8.300h-8.600L13 17.600Z" fill="#14241e"/><path d="M20 12.500V3M27 17.600l9-3.500M24.300 25.900l5.700 7.600M15.700 25.900 10 33.500M13 17.600l-9-3.500" stroke="#14241e" stroke-width="2.500"/></svg>')}")`;

function NaMesa({ view, room, s }: Tela) {
  const { amHost, offline, game } = useCommon({ view, room });
  const { play } = useSound();
  const reduce = !!useReducedMotion();
  const left = useDeadline(view, room, s.phase === "mostrar" ? FOLGA_MS : 0);
  const apagar = useVeto(room);
  const [virada, setVirada] = useState(reduce);
  const carta: CartaVista = s.carta ?? { ...VERSO, vetada: true };
  const avaliando = s.phase === "mostrar";

  useEffect(() => {
    const id = window.setTimeout(() => {
      setVirada(true);
      play(SONS.pula);
    }, 420);
    return () => window.clearTimeout(id);
  }, [play]);
  const antes = useRef(s.phase);
  useEffect(() => {
    if (antes.current === s.phase) return;
    antes.current = s.phase;
    if (s.vetada) return play(SONS.poxa);
    play(s.carta?.raridade ? SOM_RARIDADE[s.carta.raridade] : SONS.cai);
    if (s.carta?.raridade === "lenda") navigator.vibrate?.([30, 40, 60]);
  }, [s.phase, s.vetada, s.carta, play]);

  return (
    <>
      <div className="flex items-center justify-between gap-3 text-[15px] font-bold text-[var(--fg-2)]">
        <span>
          Figurinha {s.vez} de {s.de}
        </span>
        {avaliando && left !== null && <span className={`num text-[24px] leading-none ${left <= 5 ? "text-[var(--color-gema)]" : ""}`}>{Math.min(left, AVALIAR_MS / 1000)}</span>}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-10">
        <div className="relative grid justify-items-center">
          {carta.raridade === "lenda" && <div className="lenda-luz pointer-events-none absolute top-1/2 left-1/2 -mt-[300px] -ml-[300px] size-[600px]" />}
          <motion.div key={s.phase} className="conv-carta relative w-[min(72vw,37dvh,300px)] lg:w-[min(360px,50dvh)]" initial={reduce ? false : avaliando ? { y: -120, rotate: -10, opacity: 0 } : { scale: 0.82, rotate: 5 }} animate={{ y: 0, rotate: 0, scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: avaliando ? 19 : 12 }}>
            <Figurinha carta={carta} virada={virada} inclina />
            <AnimatePresence>
              {!avaliando && s.nota !== null && (
                <motion.div className="absolute top-[13%] -right-7 z-10 grid size-[92px] place-items-center rounded-full border-4 border-[var(--color-tinta)] bg-[var(--color-gema)] text-[var(--color-tinta)] shadow-[0_5px_0_var(--color-tinta)]" initial={reduce ? false : { scale: 2.6, rotate: 30, opacity: 0 }} animate={{ scale: 1, rotate: 9, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 17, delay: 0.15 }}>
                  <span className="text-center">
                    <b className="num block text-[36px] leading-none">{s.nota.toLocaleString("pt-BR")}</b>
                    <span className="block text-[13px] leading-none font-bold">nota</span>
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>

        <div className="grid min-w-0 gap-4">
          {avaliando ? (
            s.souEu ? (
              <div className="grid gap-3 text-center">
                <h2>É você, versão {carta.epoca}</h2>
                <p className="text-[16px] text-balance text-[var(--fg-2)]">A turma está dando a nota. Não gostou? Um toque e ela some para sempre.</p>
              </div>
            ) : s.esperados.includes(view.me) ? (
              <Notas key={s.vez} s={s} pendente={room.pending} acabou={left === 0} enviar={(voto, quieto) => game({ type: "avaliar", voto }, quieto)} />
            ) : (
              <p className="text-center">A turma está dando a nota.</p>
            )
          ) : (
            <h2 className={s.vetada ? "sr-only" : "text-center text-balance"} aria-live="polite">
              {s.vetada ? AVISO_VETO : carta.raridade ? { lenda: "Lenda! Pode emoldurar.", craque: "Craque da turma.", titular: "Titular garantido.", bagre: "Bagre. Todo time precisa de um." }[carta.raridade] : "Convocação aceita. A raridade sai quando houver mais figurinhas."}
            </h2>
          )}
          {s.souEu && (
            <button className="btn btn-rosa" onClick={() => apagar(carta.id)}>
              Apagar esta figurinha
            </button>
          )}
          {avaliando && <Status players={s.players.filter((p) => s.esperados.includes(p.id))} done={s.prontos} offline={offline} label="Quem já deu nota" me={view.me} />}
          {amHost && (
            <button className="min-h-11 justify-self-center px-3 text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" disabled={room.pending} onClick={() => game({ type: "seguir" })}>
              {avaliando ? "Fechar a nota com quem já votou" : s.vez < s.de ? "Próxima figurinha" : "Seguir"}
            </button>
          )}
        </div>
      </div>
    </>
  );
}

function Notas({ s, pendente, acabou, enviar }: { s: ConvView; pendente: boolean; acabou: boolean; enviar: (v: Voto, quieto?: boolean) => Promise<boolean> }) {
  const { play } = useSound();
  const [voto, setVoto] = useState<Voto>(s.meuVoto ?? { nota: 5, chute: 5, marcacao: 5, folego: 5 });
  const [mexeu, setMexeu] = useState(false);
  const mudou = !s.meuVoto || (Object.keys(voto) as (keyof Voto)[]).some((k) => voto[k] !== s.meuVoto![k]);
  const mudar = (k: keyof Voto, v: number) => {
    if (v !== voto[k]) play([[300 + v * 55, 0, 0.03, "triangle", 0.07]]);
    if (k === "nota") setMexeu(true);
    setVoto({ ...voto, [k]: v });
  };
  // Acabou o tempo com a nota escolhida e o botão sem tocar: a nota vale.
  const ultimo = useRef(() => {});
  ultimo.current = () => void (mexeu && mudou && enviar(voto, true));
  useEffect(() => {
    if (!acabou) return;
    const id = window.setTimeout(() => ultimo.current(), Math.random() * 900);
    return () => window.clearTimeout(id);
  }, [acabou]);
  return (
    <div className="grid gap-2" style={{ "--bola": BOLA } as React.CSSProperties}>
      <Trilho rotulo="Nota" valor={voto.nota} cor="var(--color-gema)" grande onChange={(v) => mudar("nota", v)} />
      {CONTROLES.map(([k, nome, cor]) => (
        <Trilho key={k} rotulo={nome} valor={voto[k]} cor={cor} onChange={(v) => mudar(k, v)} />
      ))}
      <button className="btn btn-gema mt-1" disabled={pendente || acabou || (!mexeu && !s.meuVoto) || !mudou} onClick={() => enviar(voto).then((ok) => ok && play(SONS.cai))}>
        {!mexeu && !s.meuVoto ? "Arraste a nota" : mudou ? `Dar nota ${voto.nota}` : `Você deu ${voto.nota}`}
      </button>
    </div>
  );
}

function Trilho({ rotulo, valor, cor, grande = false, onChange }: { rotulo: string; valor: number; cor: string; grande?: boolean; onChange: (v: number) => void }) {
  return (
    <label className={`grid grid-cols-[82px_1fr_38px] items-center gap-2 ${grande ? "" : "-my-1"}`}>
      <span className={`font-display font-extrabold ${grande ? "text-[20px]" : "text-[16px]"}`}>{rotulo}</span>
      <input type="range" min={0} max={10} step={1} value={valor} data-grande={grande || undefined} onChange={(e) => onChange(Number(e.target.value))} className="trilho" style={{ "--v": `${valor * 10}%`, "--n": valor, "--cheio": cor } as React.CSSProperties} />
      <output className={`num text-right leading-none ${grande ? "text-[34px]" : "text-[22px]"}`}>{valor}</output>
    </label>
  );
}

/* ---------- fim e baralho guardado ---------- */

export function useBaralho({ b, view, room }: { b: BaralhoVista; view: RoomView; room: Room }) {
  const [vendo, setVendo] = useState<string | null>(null);
  const fechar = useCallback(() => setVendo(null), []);
  const apagar = useVeto(room);
  const carta = b.cartas.find((c) => c.id === vendo) ?? null;
  const minha = !!carta && b.minhas.includes(carta.id);
  const saiu = !!carta && view.me === view.hostId && !view.players.some((p) => p.id === b.donos[carta.id] && !p.left);
  return {
    album: <Album cartas={b.cartas} minhas={b.minhas} abrir={(c) => setVendo(c.id)} estreito />,
    ampliada: (
      <Ampliada carta={carta} onFechar={fechar}>
        {(minha || saiu) && (
          <button className="btn btn-rosa" onClick={() => apagar(carta!.id).then(fechar)}>
            Apagar
          </button>
        )}
      </Ampliada>
    ),
  };
}

function Fim({ view, room, s }: Tela) {
  const { amHost, hostName } = useCommon({ view, room });
  const { play } = useSound();
  const tocou = useRef(false);
  useEffect(() => {
    if (tocou.current) return;
    tocou.current = true;
    if (s.falta.pronto) play("win");
  }, [s.falta.pronto, play]);
  const treinar = useAbrirTreino();
  const copa = async () => {
    if (!(await room.act({ type: "back-to-lobby" }))) return;
    if (await room.act({ type: "configure", extra: { modo: "copa" } })) await room.act({ type: "start" });
  };
  const { album, ampliada } = useBaralho({ b: s.baralho!, view, room });
  return (
    <>
      <Shell view={view} room={room} phaseKey="end">
        <div className="grid justify-items-center gap-2 text-center">
          <h1 className="text-[clamp(32px,9vw,48px)] leading-none text-balance">{s.falta.pronto ? "O baralho está pronto" : "Baralho a caminho"}</h1>
          <p className="text-[17px]">{resumoBaralho(s.baralho!)}</p>
          {s.falta.amigos > 0 && <p className="max-w-[34ch] text-[15px] text-balance text-[var(--fg-2)]">Só entra no baralho quem está na sala, porque só assim a pessoa pode apagar o que não gostar. Chame mais gente.</p>}
        </div>
        {treinar && (
          <button className="btn btn-gema" onClick={treinar}>
            Montar meu time
          </button>
        )}
        {amHost ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {s.falta.pronto && (
              <button className="btn btn-ceu sm:col-span-2" disabled={room.pending} onClick={copa}>
                Mata-mata com todo mundo
              </button>
            )}
            <button className={`btn ${treinar ? "btn-ghost" : "btn-gema"}`} disabled={room.pending} onClick={() => room.act({ type: "rematch" })}>
              Convocar mais
            </button>
            <button className="btn btn-ghost" disabled={room.pending} onClick={() => room.act({ type: "back-to-lobby" })}>
              Voltar ao lobby
            </button>
          </div>
        ) : (
          <p className="muted text-center">Esperando {hostName} decidir se tem mais convocação.</p>
        )}
        {s.baralho!.minhas.length > 0 && <p className="rounded-[20px] bg-[var(--color-chiclete-t)] px-4 py-3 text-center text-[15px] text-[var(--color-tinta)]">As marcadas com “Você” são suas. Abra e toque em Apagar se não gostou.</p>}
        {album}
      </Shell>
      {ampliada}
    </>
  );
}

/** No lobby: o álbum da turma, para rever, apagar as próprias ou recomeçar. */
export function FigurinhasSheet({ open, onClose, view, room }: { open: boolean; onClose: () => void; view: RoomView; room: Room }) {
  const vazio: BaralhoVista = { cartas: [], minhas: [], donos: {}, falta: { figurinhas: 0, amigos: 0, paraIdeal: 0, pronto: false } };
  const b = view.baralho ?? vazio;
  const { album, ampliada } = useBaralho({ b, view, room });
  const [certeza, setCerteza] = useState(false);
  useEffect(() => setCerteza(false), [open]);
  const vivo = open && !!view.baralho;
  return (
    <>
      <Sheet open={vivo} onClose={onClose} title={`Figurinhas do ${TIMINHO.name}`} tall>
        <p className="text-[16px]">
          {resumoBaralho(b)} {b.minhas.length > 0 && "As marcadas com “Você” são suas: abra para apagar."}
        </p>
        {album}
        {view.me === view.hostId &&
          (certeza ? (
            <div className="grid gap-2.5 rounded-[22px] bg-[var(--color-sup-2)] p-4">
              <b>Apagar as {b.cartas.length} figurinhas da turma? Não tem volta.</b>
              <button className="btn btn-rosa" onClick={() => room.act({ type: "baralho", op: "zerar" }).then(onClose)}>
                Apagar todas
              </button>
              <button className="btn btn-ghost" onClick={() => setCerteza(false)}>
                Ficar com elas
              </button>
            </div>
          ) : (
            <button className="min-h-11 justify-self-center text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4" onClick={() => setCerteza(true)}>
              Começar outro baralho
            </button>
          ))}
      </Sheet>
      {vivo && ampliada}
    </>
  );
}

/* ---------- épocas, nos ajustes do lobby ---------- */

export function EpocasFields({ view, room }: { view: RoomView; room: Room }) {
  // Vários toques seguidos: a tela responde na hora e a lista vai uma vez só.
  const [draft, setDraft] = useState<string[] | null>(null);
  const timer = useRef<number | null>(null);
  const [nova, setNova] = useState("");
  const [nota, setNota] = useState<string | null>(null);
  const chosen = draft ?? lerEpocas(String(view.config.extra?.timinho?.epocas ?? ""));
  const igual = (a: string, b: string) => lerEpocas(`${a}|${b}`).length === 1;
  const tem = (e: string) => chosen.some((x) => igual(x, e));
  const enviar = (lista: string[]) => {
    setNota(null);
    setDraft(lista);
    if (timer.current) window.clearTimeout(timer.current);
    const id = window.setTimeout(async () => {
      await room.act({ type: "configure", extra: { epocas: lista.join("|") } }, { quiet: true });
      if (timer.current === id) setDraft(null);
    }, 350);
    timer.current = id;
  };
  const alternar = (e: string) => {
    if (tem(e)) return chosen.length <= EPOCAS_MIN ? setNota(`Precisa de pelo menos ${EPOCAS_MIN} épocas.`) : enviar(chosen.filter((x) => !igual(x, e)));
    if (chosen.length >= EPOCAS_MAX) return setNota(`Cabem até ${EPOCAS_MAX} épocas. Tire uma antes.`);
    enviar([...chosen, e]);
  };
  const opcoes = [...EPOCAS_SUGERIDAS, ...chosen.filter((c) => !EPOCAS_SUGERIDAS.some((x) => igual(x, c)))];
  return (
    <div className="grid gap-2.5">
      <span className="label" id="epocas">
        Épocas da turma ({chosen.length} de {EPOCAS_MAX})
      </span>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby="epocas">
        {opcoes.map((e) => (
          <button key={e} className="chip min-h-11" aria-pressed={tem(e)} onClick={() => alternar(e)}>
            {e}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(ev) => {
          ev.preventDefault();
          const e = lerEpocas(nova)[0];
          if (!e) return;
          if (!tem(e)) {
            if (chosen.length >= EPOCAS_MAX) return setNota(`Cabem até ${EPOCAS_MAX} épocas. Tire uma antes.`);
            enviar([...chosen, e]);
          }
          setNova("");
        }}
      >
        <input className="input min-w-0 flex-1" value={nova} maxLength={EPOCA_MAX} placeholder="Ex.: Viagem para a praia" aria-label="Inventar uma época" onChange={(e) => setNova(e.target.value)} />
        <button className="btn btn-ghost !w-auto shrink-0 px-5" disabled={!nova.trim()}>
          Pôr
        </button>
      </form>
      <p role="status" className="text-[14px] text-[var(--fg-2)]">
        {nota ?? "Escolha momentos que todo mundo aqui viveu junto."}
      </p>
    </div>
  );
}
