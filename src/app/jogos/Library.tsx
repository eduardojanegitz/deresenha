"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Piece } from "@/brand/Piece";
import { CATEGORIES } from "@/games/categories";
import { GAMES, type GameDefinition } from "@/games/registry";
import { IconPhone } from "@/ui/Icons";
import { ALL, categoryOf, filterGames, readFilters, writeFilters, type Filters } from "./filters";

const PEOPLE = [
  { value: 0, label: "Tanto faz" },
  { value: 1, label: "Só eu" },
  { value: 2, label: "2" },
  { value: 3, label: "3" },
  { value: 4, label: "4+" },
];

/** Todos os jogos, com as três perguntas que decidem a escolha: qual, quantos são e com quantos celulares. */
export function Library() {
  const router = useRouter();
  const [f, setF] = useState<Filters>(ALL);
  // Os filtros ficam no endereço: abrir um jogo e voltar não desfaz a escolha.
  useEffect(() => setF(readFilters(window.location.search)), []);
  const set = (patch: Partial<Filters>) => {
    const next = { ...f, ...patch };
    setF(next);
    window.history.replaceState(null, "", `/jogos${writeFilters(next)}`);
  };
  const found = filterGames(f);
  const groups = CATEGORIES.map((c) => ({ ...c, games: found.filter((g) => categoryOf(g.id) === c.id) })).filter((c) => c.games.length > 0);
  const filtered = writeFilters(f) !== "";
  const soon = GAMES.filter((g) => g.status !== "ready");

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:items-end lg:gap-8">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <input className="input" type="search" value={f.query} placeholder="Buscar jogo" aria-label="Buscar jogo" onChange={(e) => set({ query: e.target.value })} />
          <button
            className="btn btn-gema btn-small !min-h-[48px]"
            disabled={found.length === 0}
            onClick={() => {
              const g = found[Math.floor(Math.random() * found.length)];
              if (g) router.push(`/jogos/${g.id}`);
            }}
          >
            Sortear
          </button>
        </div>
        <div className="grid gap-2">
          <span className="label" id="gente">
            Quantos vão jogar?
          </span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="gente">
            {PEOPLE.map((p) => (
              <button key={p.value} className="chip min-h-11 !px-3.5" aria-pressed={f.people === p.value} aria-label={p.value === 4 ? "4 ou mais" : undefined} onClick={() => set({ people: p.value })}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
          <input
            type="checkbox"
            checked={f.onePhone}
            onChange={(e) => set({ onePhone: e.target.checked })}
            className="relative h-8 w-[52px] flex-none cursor-pointer appearance-none rounded-full bg-[var(--color-linha)] transition-colors after:absolute after:top-1 after:left-1 after:size-6 after:rounded-full after:bg-white after:transition-transform checked:bg-[var(--color-feltro)] checked:after:translate-x-5"
          />
          Temos um celular só
        </label>
      </div>

      <div className="sticky top-[62px] z-10 -mx-4 mt-3 bg-[var(--bg)] pt-4 pb-3">
        <div className="flex gap-2 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label="Assunto">
          <button className="chip min-h-11 shrink-0" aria-pressed={f.category === null} onClick={() => set({ category: null })}>
            Todos
          </button>
          {CATEGORIES.map((c) => (
            <button key={c.id} className="chip min-h-11 shrink-0" aria-pressed={f.category === c.id} onClick={() => set({ category: c.id })}>
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <p className="flex min-h-11 flex-wrap items-center gap-x-4 text-[15px] text-[var(--fg-2)]" role="status">
        {found.length === 1 ? "1 jogo" : `${found.length} jogos`}
        {filtered && (
          <button className="min-h-11 font-semibold underline underline-offset-4" onClick={() => set(ALL)}>
            Limpar filtros
          </button>
        )}
      </p>

      <div className="grid gap-10">
        {groups.map((c) => (
          <section key={c.id} className="grid gap-3.5" aria-labelledby={`g-${c.id}`}>
            <h2 id={`g-${c.id}`} className="text-[clamp(23px,5.5vw,30px)] font-black">
              {c.label}
            </h2>
            <ul className="grid gap-2.5 sm:grid-cols-2 md:gap-4 lg:grid-cols-4">
              {c.games.map((g) => (
                <li key={g.id}>
                  <Tile g={g} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {groups.length === 0 && (
        <div className="grid justify-items-center gap-4 py-10 text-center">
          <Piece kind="meialua" mood="sad" size={84} />
          <p className="max-w-[34ch]">Nenhum jogo combina com tudo isso junto. Tire um filtro ou busque outra palavra.</p>
          <button className="btn w-auto" onClick={() => set(ALL)}>
            Ver todos os jogos
          </button>
        </div>
      )}

      {!filtered &&
        soon.map((g) => (
          <Link key={g.id} href={`/jogos/${g.id}`} className="mt-10 flex items-center gap-3 border-t-2 border-[var(--line)] pt-5">
            <Piece kind={g.piece} mood="sleep" size={48} />
            <span>
              <b className="block leading-tight">Ainda dormindo: {g.name}</b>
              <span className="text-[15px] text-[var(--fg-2)]">Veja o que falta para ele chegar</span>
            </span>
          </Link>
        ))}
    </>
  );
}

/** No celular, uma linha larga para correr o olho; em telas maiores, a peça sobe e o cartão fica em pé. */
export function Tile({ g }: { g: GameDefinition }) {
  return (
    <Link
      href={`/jogos/${g.id}`}
      className="grid h-full grid-cols-[72px_minmax(0,1fr)] items-center gap-4 rounded-[26px] px-4 py-4 text-[var(--color-tinta)] transition-transform active:scale-[.98] lg:grid-cols-1 lg:grid-rows-[auto_1fr] lg:items-start lg:gap-3 lg:pt-5"
      style={{ background: g.tint }}
    >
      <Piece kind={g.piece} mood="happy" size={72} />
      <span className="grid h-full content-center gap-1 lg:grid-rows-[auto_1fr_auto]">
        <b className="font-display text-[20px] leading-tight font-black">{g.name}</b>
        <span className="text-[15px] leading-snug">{g.tagline}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-3 text-[14px] font-semibold">
          {g.players.min === 1 ? "Dá para jogar sozinho" : `${g.players.min} a ${g.players.max} pessoas`}
          {g.available.includes("shared") && (
            <span className="inline-flex items-center gap-0.5">
              <IconPhone />
              Num celular só
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}
