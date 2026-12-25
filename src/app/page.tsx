import Link from "next/link";
import { Piece } from "@/brand/Piece";
import { SeasonPicker } from "@/brand/SeasonPicker";
import { SEASONS } from "@/brand/seasons";
import { Signature } from "@/brand/Signature";
import { GAMES, getGame } from "@/games/registry";
import { BackToRoom } from "./BackToRoom";
import { CodeEntry } from "./CodeEntry";
import { GamePieceTable } from "./GamePieceTable";
import { InstallApp } from "./InstallApp";
import { BackToTurma } from "./turma/BackToTurma";
import { TurmaBand } from "./TurmaBand";

/** Vitrine da página inicial: um jogo de cada jeito, para a pessoa achar o dela rápido. */
const SHOWCASE = ["quiz", "infiltrado", "desenha", "bomba", "mimica", "respostas", "truco", "dj"].flatMap((id) => getGame(id) ?? []);
const READY = GAMES.filter((g) => g.status === "ready").length;

/** O que a sala faz pela turma além dos jogos, na ordem em que aparece numa noite. */
const NIGHT = [
  { piece: "estrela", mood: "happy", title: "A TV vira o telão", text: "Código, placar e pódio em tela grande, para ninguém ficar de fora." },
  { piece: "capsula", mood: "happy", title: "A noite anda sozinha", text: "Diga o clima e o tempo. A sala escolhe os jogos e emenda até a grande final." },
  { piece: "pino", mood: "sus", title: "Missões secretas", text: "Cada um tem algo para aprontar sem ninguém perceber, no meio dos outros jogos." },
  { piece: "tijolo", mood: "wow", title: "Bolsa da Resenha", text: "Apostas de mentira sobre a noite: “Léo vai chegar atrasado?”. Quem acerta fica rico de resenha." },
  { piece: "bolota", mood: "wow", title: "O filme da noite", text: "No fim, os melhores momentos viram um vídeo para mandar no grupo." },
] as const;

const MORE = [
  { href: "/noite", title: "Campeonato num celular só", text: "Vários jogos seguidos, passando o celular", piece: "capsula" },
  { href: "/temas", title: "Meus temas", text: "Perguntas com as histórias da sua turma", piece: "bolota" },
  { href: "/historico", title: "Histórico", text: "Quem mais ganhou neste aparelho", piece: "tijolo" },
] as const;

/**
 * Início: primeiro as duas perguntas de quem chega ("tenho um código" e "quero começar"),
 * depois os jogos, o que a sala faz pela noite e, por fim, o resto.
 */
export default function Home() {
  return (
    <div className="mx-auto grid max-w-[1120px] gap-14 px-4 pt-5 pb-16 md:gap-20 md:pt-12">
      <section className="grid grid-cols-1 items-center gap-9 [&>*]:min-w-0 lg:grid-cols-[1.1fr_.9fr] lg:gap-16">
        <div className="grid content-start gap-5 lg:gap-7">
          <h1 className="sr-only">DeResenha</h1>
          <Signature className="block h-auto w-full max-w-[600px] cursor-pointer select-none" />
          <p className="max-w-[36ch] text-[clamp(18px,4.4vw,22px)] leading-[1.4] text-[var(--color-tinta-2)]">
            <span data-season-default="greeting">Jogos de festa para a turma toda, cada um no seu celular ou todo mundo num só. Sem cadastro.</span>
            {SEASONS.filter((s) => s.greeting).map((s) => (
              <span key={s.id} data-season-only={s.id}>
                {s.greeting}
              </span>
            ))}
          </p>
          <div className="grid max-w-[520px] gap-2.5">
            <BackToRoom />
            <BackToTurma />
            <Link href="/sala#criar" className="btn btn-gema">
              Criar uma sala
            </Link>
            <Link href="/jogos?num=celular" className="btn btn-ghost">
              Jogar num celular só
            </Link>
          </div>
        </div>
        <GamePieceTable>
          <CodeEntry />
        </GamePieceTable>
      </section>

      <section className="grid min-w-0 gap-5" aria-labelledby="jogos">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <h2 id="jogos" className="text-[clamp(26px,6vw,36px)] font-black">
            {READY} jogos prontos
          </h2>
          <Link href="/jogos" className="inline-flex min-h-11 items-center text-[17px] font-semibold underline underline-offset-4">
            Ver todos
          </Link>
        </div>
        {/* No celular, uma prateleira para passar o dedo; no computador, tudo à vista. */}
        <ul className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0">
          {SHOWCASE.map((g) => (
            <li key={g.id} className="w-[168px] shrink-0 snap-start md:w-auto">
              <Link href={`/jogos/${g.id}`} className="grid h-full grid-rows-[auto_1fr] gap-3 rounded-[26px] px-4 pt-5 pb-4 text-[var(--color-tinta)] transition-transform active:scale-[.97]" style={{ background: g.tint }}>
                <Piece kind={g.piece} mood="happy" size={84} />
                <span>
                  <b className="font-display block text-[20px] leading-tight font-black">{g.name}</b>
                  <span className="mt-1 block text-[15px] leading-snug">{g.tagline}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section data-tone="noite" className="grid gap-7 rounded-[32px] bg-[var(--color-noite-2)] px-5 py-8 text-[var(--fg)] shadow-[0_7px_0_var(--color-noite-3)] md:px-10 md:py-11" aria-labelledby="noite">
        <h2 id="noite" className="max-w-[18ch] text-[clamp(28px,7vw,42px)] font-black">
          Uma sala cuida da noite inteira
        </h2>
        <ul className="grid gap-x-12 gap-y-6 md:grid-cols-2">
          {NIGHT.map((x) => (
            <li key={x.title} className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-4">
              <Piece kind={x.piece} mood={x.mood} size={64} />
              <span>
                <b className="font-display block text-[20px] leading-tight font-extrabold">{x.title}</b>
                <span className="mt-0.5 block leading-snug text-[var(--fg-2)]">{x.text}</span>
              </span>
            </li>
          ))}
        </ul>
        <div className="grid gap-2.5 sm:flex">
          <Link href="/sala#criar" className="btn btn-gema sm:w-auto sm:px-10">
            Criar uma sala
          </Link>
          <Link href="/tv" className="btn sm:w-auto" style={{ "--c": "transparent", "--cd": "transparent", "--t": "var(--fg)" } as React.CSSProperties}>
            Abrir o telão
          </Link>
        </div>
      </section>

      <TurmaBand />

      <section id="visual" className="grid min-w-0 scroll-mt-20 gap-5" aria-labelledby="visual-titulo">
        <div className="grid gap-1">
          <h2 id="visual-titulo" className="text-[clamp(26px,6vw,36px)] font-black">
            Escolha a cara da festa
          </h2>
          <p className="max-w-[52ch] text-[17px] text-[var(--fg-2)]">Muda as cores, os enfeites e as peças do site inteiro, só neste aparelho.</p>
        </div>
        <SeasonPicker />
      </section>

      <InstallApp />

      <nav aria-label="Mais do DeResenha">
        <ul className="grid gap-x-8 md:grid-cols-3">
          {MORE.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="flex items-center gap-3 rounded-2xl py-2.5">
                <Piece kind={l.piece} size={40} />
                <span>
                  <b className="block leading-tight">{l.title}</b>
                  <span className="text-[14px] text-[var(--fg-2)]">{l.text}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/marca" className="mt-4 inline-flex min-h-11 items-center text-[15px] font-semibold text-[var(--fg-2)] underline underline-offset-4">
          Conheça a marca e as peças
        </Link>
        <p className="mt-3 max-w-[60ch] text-[14px] text-[var(--fg-2)]">Contamos quantas vezes cada jogo é aberto e os erros que aparecem, sem apelido nem identificação de ninguém.</p>
      </nav>
    </div>
  );
}
