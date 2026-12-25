"use client";

import { motion, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Piece } from "@/brand/Piece";
import { TIMINHO } from "@/content/timinho";
import type { CartaVista } from "@/engine/timinho";
import { textoFalta } from "@/engine/timinho-convocacao";
import type { Posicao, Resumo } from "@/engine/timinho-turma";
import { Album, Ampliada } from "@/games/timinho/Album";
import { Botao, Craque } from "@/games/timinho/Craque";
import { Figurinha } from "@/games/timinho/Figurinha";
import { Caneca } from "@/games/timinho/FinalCampo";
import { fotoDaSala } from "@/games/timinho/fotoDaSala";
import { useIgual } from "@/games/timinho/useIgual";
import { leftText } from "@/games/bolsa/util";
import { inviteUrl } from "@/turma/client";
import { monthName } from "@/turma/prazos";
import { useTiminho } from "@/turma/timinho";
import type { TimResposta } from "@/server/timinho";
import { ErrorNote, Sheet } from "@/ui/play";
import { Barrado, Loading } from "../../parts";
import "./timinho.css";

const Campanha = dynamic(() => import("@/games/timinho/Campanha").then((m) => m.Campanha), { loading: () => <Loading label="Arrumando o campo…" /> });
const Jogos = dynamic(() => import("@/games/timinho/Campanha").then((m) => m.Jogos), { loading: () => <Loading label="Arrumando o campo…" /> });
const Montagem = dynamic(() => import("@/games/timinho/Montagem").then((m) => m.Montagem), { loading: () => <Loading label="Arrumando o campo…" /> });

type Tim = ReturnType<typeof useTiminho>;
type Dados = TimResposta;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const saldo = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
/** Até onde o time foi, em uma palavra. */
const alcance = (r: Resumo) => (r.perfeita ? "Sete vitórias" : r.campeao ? "Campeão" : r.jogos <= 3 ? "Caiu no grupo" : ["Oitavas", "Quartas", "Semifinal", "Final"][r.jogos - 4]!);

/** O Timinho da turma permanente: Rodada do Dia, treino, ranking do mês e o álbum. */
export function TiminhoTurma({ id }: { id: string }) {
  const tim = useTiminho(id);
  const [tela, setTela] = useState<"casa" | "rodada" | "treino">("casa");
  const [emCampo, setEmCampo] = useState(false);
  const voltar = useCallback(() => {
    setTela("casa");
    window.scrollTo({ top: 0 });
  }, []);
  if (tim.fatal) return <Barrado error={tim.fatal} />;
  if (!tim.r) return tim.erro ? <ErroDeRede texto={tim.erro} /> : <Loading label="Abrindo o álbum da turma…" />;
  const r = tim.r;
  if (tela === "casa") return <Casa id={id} r={r} tim={tim} abrir={setTela} />;
  return (
    <div className="mx-auto max-w-[1240px] px-4 pb-8">
      {!emCampo && (
        <div className="flex items-center justify-between gap-3 pt-3 pb-1">
          <h1 className="!text-[24px]">{tela === "rodada" ? "Rodada do Dia" : "Treino"}</h1>
          <button className="btn btn-ghost btn-small !w-auto" onClick={voltar}>
            Voltar
          </button>
        </div>
      )}
      {tela === "rodada" ? <Rodada r={r} tim={tim} onCampo={setEmCampo} sair={voltar} /> : <Treino r={r} onCampo={setEmCampo} sair={voltar} />}
    </div>
  );
}

const ErroDeRede = ({ texto }: { texto: string }) => (
  <div className="grid justify-items-center gap-4 px-4 pt-24 text-center" role="alert">
    <Piece kind="meialua" mood="sad" size={92} />
    <p className="font-semibold">{texto}</p>
  </div>
);

/* ---------- jogar ---------- */

function Rodada({ r, tim, onCampo, sair }: { r: Dados; tim: Tim; onCampo: (v: boolean) => void; sair: () => void }) {
  const { hoje } = r.vista;
  const jogada = useIgual(hoje?.jogada ?? null);
  const time = useIgual(hoje?.jogada && hoje.minha ? hoje.minha.time.map((t) => t.carta!) : null);
  if (jogada && time)
    return (
      <Jogos time={time} jogada={jogada} olho={hoje!.minha!.modo === "olho"} convite={inviteUrl(r.invite)} onCampo={onCampo}>
        <button className="btn btn-gema sm:col-span-2" onClick={sair}>
          Ver como a turma foi
        </button>
      </Jogos>
    );
  if (!hoje && !tim.v) return <p className="py-10 text-center text-[17px]">{textoFalta(r.vista.baralho.falta)} A Rodada do Dia volta quando o baralho crescer.</p>;
  return (
    <>
      <Montagem v={tim.v} agir={tim.montar}>
        {() => (
          <>
            <button className="btn btn-gema" disabled={tim.ocupado} onClick={() => tim.agir({ type: "jogar", dia: hoje!.dia })}>
              {tim.ocupado ? "Chamando o juiz…" : "Entrar em campo"}
            </button>
            <p className="text-center text-[15px]">É a sua tentativa de hoje. Depois disso, não dá para trocar.</p>
          </>
        )}
      </Montagem>
      <ErrorNote message={tim.erro} />
    </>
  );
}

function Treino({ r, onCampo, sair }: { r: Dados; onCampo: (v: boolean) => void; sair: () => void }) {
  const baralho = useIgual(r.vista.baralho);
  const foto = useMemo(() => fotoDaSala(baralho), [baralho]);
  return <Campanha foto={foto} onCampo={onCampo} sair={sair} voltar="Voltar para a turma" />;
}

/* ---------- a casa ---------- */

function Casa({ id, r, tim, abrir }: { id: string; r: Dados; tim: Tim; abrir: (t: "rodada" | "treino") => void }) {
  const { vista } = r;
  const [vendo, setVendo] = useState<CartaVista | null>(null);
  const fechar = useCallback(() => setVendo(null), []);
  const album = vista.baralho;
  const minha = !!vendo && album.minhas.includes(vendo.id);
  // Quem cuida da turma apaga por quem não tem conta aqui.
  const semDono = !!vendo && r.dono === r.me && vista.semConta.some((a) => a.id === album.donos[vendo.id]);
  const noOlho = vista.hoje?.minha?.modo === "olho" && !vista.hoje.jogada;
  return (
    <div className="mx-auto grid max-w-[1080px] gap-x-12 gap-y-9 px-4 pt-4 pb-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <header className="flex items-end justify-between gap-4 lg:col-span-2">
        <div className="min-w-0">
          <p className="font-semibold text-[var(--fg-2)] [overflow-wrap:anywhere]">{r.nome}</p>
          <h1 className="fig-nome !text-[clamp(38px,11vw,64px)] !leading-none">{TIMINHO.name}</h1>
        </div>
        <Link href={`/turma/${id}`} className="min-h-11 shrink-0 content-center font-semibold underline underline-offset-4">
          Bolsa e ajustes
        </Link>
      </header>
      <div className="grid min-w-0 content-start gap-6">
        <Hoje r={r} agora={tim.agora} abrir={() => abrir("rodada")} />
        {album.falta.pronto && (
          <div className="grid gap-1.5">
            <button className="btn btn-ceu" disabled={noOlho} onClick={() => abrir("treino")}>
              Treinar
            </button>
            <p className="text-center text-[15px] text-[var(--fg-2)]">{noOlho ? "Você está montando no olho: o treino mostraria os números." : "Sem limite, e não vale para o ranking."}</p>
          </div>
        )}
        <ErrorNote message={tim.erro} />
        {vista.hoje && vista.hoje.jogaram.length > 0 && <Comparar r={r} abrir={setVendo} />}
      </div>
      <div className="grid min-w-0 content-start gap-9">
        <Ranking r={r} />
        {vista.convocada && (
          <section className="flex items-center gap-5">
            <button className="w-[118px] shrink-0 -rotate-3 rounded-xl text-left transition-transform active:scale-95" onClick={() => setVendo(vista.convocada!.carta)} aria-label={`Ver ${vista.convocada.carta.nome} ${vista.convocada.carta.apelido}`}>
              <Figurinha carta={vista.convocada.carta} mini inclina />
            </button>
            <div className="min-w-0">
              <h2>A mais convocada</h2>
              <p className="mt-1 text-[16px] [overflow-wrap:anywhere]">
                <b>
                  {vista.convocada.carta.nome} {vista.convocada.carta.apelido}
                </b>{" "}
                entrou em {plural(vista.convocada.vezes, "time", "times")} neste mês.
              </p>
            </div>
          </section>
        )}
        <Passado r={r} />
      </div>
      {album.cartas.length > 0 && (
        <section className="grid gap-3 lg:col-span-2">
          <h2>O álbum da turma</h2>
          <p className="text-[16px]">
            {plural(album.cartas.length, "figurinha", "figurinhas")}. {textoFalta(album.falta)} {album.minhas.length > 0 && "As marcadas com “Você” são suas: abra para apagar."}
          </p>
          {r.dono === r.me && vista.semConta.length > 0 && <SemConta r={r} tim={tim} />}
          <Album cartas={album.cartas} minhas={album.minhas} abrir={setVendo} />
        </section>
      )}
      <Ampliada carta={vendo && (album.cartas.find((c) => c.id === vendo.id) ?? vendo)} onFechar={fechar}>
        {(minha || semDono) && (
          <button className="btn btn-rosa" disabled={tim.ocupado} onClick={() => tim.agir({ type: "vetar", id: vendo!.id }).then((ok) => ok && fechar())}>
            Apagar
          </button>
        )}
      </Ampliada>
    </div>
  );
}

/** O cartaz da Rodada do Dia: jogar, continuar ou o resultado. */
function Hoje({ r, agora, abrir }: { r: Dados; agora: () => number; abrir: () => void }) {
  const reduce = !!useReducedMotion();
  const { hoje, baralho } = r.vista;
  const [, bate] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => bate((n) => n + 1), 30_000);
    return () => window.clearInterval(t);
  }, []);
  if (!hoje)
    return (
      <section className="tim-cartaz" data-tone="noite">
        <h2>{baralho.cartas.length === 0 ? "O álbum está vazio" : "Falta gente no álbum"}</h2>
        <p>
          {baralho.cartas.length > 0 && textoFalta(baralho.falta)} As figurinhas nascem numa sala, na Hora da Convocação. No lobby, abra “Guardar as figurinhas” e escolha esta turma.
        </p>
        <Link href="/sala?jogo=timinho#criar" className="btn btn-gema">
          Criar uma sala
        </Link>
      </section>
    );
  const eu = hoje.jogaram.find((x) => x.pessoa === r.me);
  const falta = hoje.fim - agora();
  const meia = hoje.minha && !hoje.jogada;
  const quantos = hoje.jogaram.length;
  return (
    <section className="tim-cartaz" data-tone="noite">
      <div className="flex items-center justify-between gap-3">
        <h2>Rodada do Dia</h2>
        <span className="num shrink-0 rounded-full bg-[var(--card)] px-3 py-1 text-[15px]">{falta > 0 ? `acaba em ${leftText(falta)}` : "virando o dia…"}</span>
      </div>
      {eu?.fim ? (
        <>
          <div className="flex items-end gap-4">
            <b className="num text-[76px] leading-[0.8]">{eu.fim.vitorias}</b>
            <p className="text-[17px] leading-tight">
              <b className="font-display block text-[21px] font-extrabold">{eu.fim.vitorias === 1 ? "vitória" : "vitórias"}</b>
              {alcance(eu.fim)}, saldo {saldo(eu.fim.saldo)}
              {quantos > 1 && <span className="block">{eu.fim.lugar}º de {quantos} na turma</span>}
            </p>
          </div>
          <Fila time={eu.fim.time} />
          <button className="btn btn-gema" onClick={abrir}>
            Rever a campanha
          </button>
        </>
      ) : (
        <>
          <div className="flex justify-center" aria-hidden="true">
            {r.pessoas.slice(0, 5).map((p, i) => (
              <motion.span key={p.id} className="w-[58px]" style={{ marginLeft: i ? -6 : 0 }} initial={reduce ? false : { y: 46, opacity: 0, rotate: 10 }} animate={{ y: i % 2 ? 6 : 0, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 380, damping: 17, delay: 0.1 + i * 0.07 }}>
                <Craque kind={p.piece} mood={i % 3 === 1 ? "wow" : "happy"} alive blinkDelay={i * 0.7} />
              </motion.span>
            ))}
          </div>
          <p className="text-center text-[17px] text-balance">Todo mundo recebe os mesmos sorteios, e cada um tem uma tentativa. Quem escolhe melhor?</p>
          <button className="btn btn-gema" onClick={abrir}>
            {meia ? "Continuar o meu time" : "Jogar a rodada de hoje"}
          </button>
          {quantos > 0 && <p className="text-center text-[15px] text-[var(--fg-2)]">{plural(quantos, "pessoa já jogou", "pessoas já jogaram")}. Você vê os times depois da sua.</p>}
        </>
      )}
    </section>
  );
}

const Fila = ({ time, abrir }: { time: readonly CartaVista[]; abrir?: (c: CartaVista) => void }) => (
  <ul className="grid grid-cols-5 gap-2">
    {time.map((c) => {
      const nome = c.vetada ? "Reserva" : c.nome;
      const miolo = (
        <>
          <span className="mx-auto block w-[42px] pb-1">
            <Botao kind={c.piece ?? "pino"} cor={c.cor ?? "tijolo"} acessorios={c.acessorios} />
          </span>
          <span className="mt-1 block text-center text-[13px] leading-[1.1] font-semibold [overflow-wrap:anywhere]">{nome}</span>
        </>
      );
      return (
        <li key={c.id} className="min-w-0">
          {abrir ? (
            <button className="block w-full rounded-xl transition-transform active:scale-95" onClick={() => abrir(c)} aria-label={`Ver ${c.vetada ? "a reserva" : `${c.nome} ${c.apelido}`}`}>
              {miolo}
            </button>
          ) : (
            miolo
          )}
        </li>
      );
    })}
  </ul>
);

/** Os times de hoje lado a lado. É o motivo de voltar: a sorte foi igual, a escolha não. */
function Comparar({ r, abrir }: { r: Dados; abrir: (c: CartaVista) => void }) {
  const joguei = !!r.vista.hoje!.jogada;
  const quem = (id: string) => r.pessoas.find((p) => p.id === id);
  if (!joguei)
    return (
      <ul className="flex flex-wrap gap-2" aria-label="Quem já jogou hoje">
        {r.vista.hoje!.jogaram.map((x) => (
          <li key={x.pessoa} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--card)] py-1 pr-3 pl-1.5 font-semibold">
            <Piece kind={quem(x.pessoa)?.piece ?? "bolota"} size={28} />
            {quem(x.pessoa)?.nickname}
          </li>
        ))}
      </ul>
    );
  return (
    <section className="grid gap-3">
      <h2>Os times de hoje</h2>
      <ol className="grid gap-3">
        {r.vista.hoje!.jogaram.map(({ pessoa, olho, fim }) => (
          <li key={pessoa} className="grid gap-3 rounded-[24px] bg-[var(--card)] px-4 py-3.5">
            <div className="flex items-center gap-3">
              <span className="num w-6 text-center text-[19px] text-[var(--fg-2)]">{fim!.lugar}º</span>
              <Piece kind={quem(pessoa)?.piece ?? "bolota"} mood={fim!.lugar === 1 ? "happy" : "neutral"} size={34} />
              <b className="min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">
                {pessoa === r.me ? "Você" : quem(pessoa)?.nickname}
                {olho && <Estrela />}
              </b>
              <span className="text-right text-[15px] leading-tight">
                <b className="num block text-[18px]">{plural(fim!.vitorias, "vitória", "vitórias")}</b>
                {alcance(fim!)}, {saldo(fim!.saldo)}
              </span>
            </div>
            <Fila time={fim!.time} abrir={abrir} />
          </li>
        ))}
      </ol>
    </section>
  );
}
const Estrela = () => (
  <span className="ml-1.5 text-[var(--color-gema-d)]" role="img" aria-label="Jogou no olho" title="No olho">
    ★
  </span>
);

/* ---------- ranking ---------- */

function Ranking({ r }: { r: Dados }) {
  const { ranking, mes } = r.vista;
  const quem = (l: Posicao) => r.pessoas.find((p) => p.id === l.pessoa);
  return (
    <section className="grid gap-3">
      <h2>Ranking de {monthName(mes)}</h2>
      {ranking.length === 0 ? (
        <p className="text-[16px] text-[var(--fg-2)]">Ainda não tem ninguém. A primeira Rodada do Dia abre o placar.</p>
      ) : (
        <ol className="grid gap-1.5">
          {ranking.map((l) => (
            <li key={l.pessoa} className={`tim-posto ${l.pessoa === r.me ? "bg-[var(--card)]" : ""}`} data-lanterna={l.lanterna || undefined}>
              <span className="num text-center text-[19px]">{l.lugar}º</span>
              {l.lanterna ? <Lanterninha className="w-[38px]" /> : l.lugar === 1 ? <span className="w-[38px]"><Caneca /></span> : <Piece kind={quem(l)?.piece ?? "bolota"} size={38} />}
              <span className="min-w-0 leading-tight">
                <b className="[overflow-wrap:anywhere]">{l.pessoa === r.me ? `${quem(l)?.nickname} (você)` : quem(l)?.nickname}</b>
                {l.estrelas > 0 && <Estrela />}
                <span className="block text-[14px] text-[var(--tim-2,var(--fg-2))]">
                  {l.lanterna ? <b>Lanterninha de Ouro</b> : `Melhor campanha: ${alcance(l.melhor)}`}
                </span>
              </span>
              <span className="text-right text-[14px] leading-tight">
                <b className="num block text-[20px]">{l.vitorias}</b>
                saldo {saldo(l.saldo)}
              </span>
            </li>
          ))}
        </ol>
      )}
      {ranking.length > 0 && <p className="text-[14px] text-[var(--fg-2)]">Contam as vitórias da Rodada do Dia. Empatou? Vale o saldo e, depois, a melhor campanha.</p>}
    </section>
  );
}

/** O troféu do último lugar: uma lanterna de mão, de ouro, com muito orgulho. */
export function Lanterninha({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 60 72" className={`h-auto overflow-visible ${className}`} role="img" aria-label="Lanterninha de Ouro" strokeLinejoin="round" strokeLinecap="round">
      <path d="M17 20a13 13 0 0 1 26 0" fill="none" stroke="#14241e" strokeWidth={6} />
      <path d="M17 20a13 13 0 0 1 26 0" fill="none" stroke="#d99a12" strokeWidth={2.500} />
      <circle className="tim-chama-luz" cx={30} cy={41} r={25} fill="#ffc23d" opacity={0.3} />
      <path d="M16 26h28l3 30H13Z" fill="#fff0c9" stroke="#14241e" strokeWidth={2.600} />
      <path className="tim-chama" d="M30 31c6 6 8 10 8 14a8 8 0 0 1-16 0c0-3 2-5 4-7 1 2 2 3 3 3 1-3 0-6 1-10Z" fill="#ff8a3d" stroke="#14241e" strokeWidth={2} />
      <path d="M22 26l-2 30M38 26l2 30" stroke="#14241e" strokeWidth={2} />
      <path d="M20 18h20l5 9H15Z" fill="#ffc23d" stroke="#14241e" strokeWidth={2.600} />
      <rect x={10} y={55} width={40} height={11} rx={4} fill="#ffc23d" stroke="#14241e" strokeWidth={2.600} />
    </svg>
  );
}

function Passado({ r }: { r: Dados }) {
  const p = r.vista.passado;
  const nome = (id: string) => r.pessoas.find((x) => x.id === id)?.nickname;
  const primeiros = p?.primeiros.map(nome).filter(Boolean) ?? [];
  if (!p || primeiros.length === 0) return null;
  const lanterna = p.lanterna && nome(p.lanterna);
  return (
    <section className="grid gap-1.5">
      <h2 className="first-letter:uppercase">{monthName(p.mes)}</h2>
      <p className="text-[16px] [overflow-wrap:anywhere]">
        {primeiros.map((n, i) => (
          <span key={i} className="block">
            {i + 1}º {n}
          </span>
        ))}
        {lanterna && <span className="block">Lanterninha de Ouro: {lanterna}</span>}
      </p>
    </section>
  );
}

/* ---------- figurinhas de quem ainda não tinha conta ---------- */

function SemConta({ r, tim }: { r: Dados; tim: Tim }) {
  const [amigo, setAmigo] = useState<string | null>(null);
  const fechar = useCallback(() => setAmigo(null), []);
  const a = r.vista.semConta.find((x) => x.id === amigo);
  return (
    <div className="grid gap-2 rounded-[22px] bg-[var(--color-gema-t)] p-4 text-[var(--color-tinta)]">
      <b className="text-[17px]">De quem são estas figurinhas?</b>
      <p className="text-[15px]">Diga quem é quem, para a pessoa poder apagar as dela.</p>
      <div className="flex flex-wrap gap-2">
        {r.vista.semConta.map((x) => (
          <button key={x.id} className="min-h-11 rounded-full bg-white px-4 font-semibold [overflow-wrap:anywhere]" aria-haspopup="dialog" onClick={() => setAmigo(x.id)}>
            {x.nome} ({x.quantas})
          </button>
        ))}
      </div>
      <Sheet open={!!a} onClose={fechar} title={`Quem é ${a?.nome ?? ""}?`}>
        <div className="grid gap-2">
          {r.pessoas.map((p) => (
            <button key={p.id} className="flex min-h-14 items-center gap-3 rounded-[18px] border-[2.5px] border-[var(--line)] px-3 text-left font-semibold" disabled={tim.ocupado} onClick={() => tim.agir({ type: "ligar", amigo: a!.id, pessoa: p.id }).then((ok) => ok && fechar())}>
              <Piece kind={p.piece} size={36} />
              <span className="min-w-0 [overflow-wrap:anywhere]">{p.nickname}</span>
            </button>
          ))}
        </div>
        <p className="text-[15px] text-[var(--fg-2)]">Não está na lista? Mande o convite da turma para a pessoa.</p>
        <ErrorNote message={tim.erro} />
        <button className="btn btn-ghost" onClick={fechar}>
          Agora não
        </button>
      </Sheet>
    </div>
  );
}
