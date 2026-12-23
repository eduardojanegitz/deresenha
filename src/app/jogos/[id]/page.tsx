import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Piece } from "@/brand/Piece";
import { Tile } from "../Library";
import { categoryOf } from "../filters";
import { GAMES, getGame, MODE_LABEL } from "@/games/registry";

export function generateStaticParams() {
  return GAMES.map((g) => ({ id: g.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const g = getGame((await params).id);
  return { title: g?.name ?? "Jogo", description: g?.tagline };
}

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const g = getGame((await params).id);
  if (!g) notFound();
  const ready = g.status === "ready";
  const shared = g.available.includes("shared");
  const room = g.available.includes("room");
  const category = categoryOf(g.id);
  const similar = GAMES.filter((x) => x.id !== g.id && x.status === "ready" && categoryOf(x.id) === category).slice(0, 4);
  const people = g.players.min === 1 ? `Sozinho ou até ${g.players.max} pessoas` : `De ${g.players.min} a ${g.players.max} pessoas`;
  return (
    <div className="mx-auto max-w-[560px] px-4 pt-5 pb-14 lg:max-w-[1000px]">
      <div className="grid gap-8 lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-14">
        <div className="lg:sticky lg:top-[84px] lg:self-start">
          <div className="grid justify-items-center gap-4 rounded-[32px] px-5 pt-8 pb-7 text-center text-[var(--color-tinta)]" style={{ background: g.tint }}>
            <Piece kind={g.piece} mood={ready ? "happy" : "sleep"} size={128} alive={ready} />
            <h1 className="[overflow-wrap:anywhere]">{g.name}</h1>
            <p className="max-w-[30ch] text-[19px] leading-snug">{g.tagline}</p>
          </div>
          {ready && (
            <div className="mt-4 hidden lg:block">
              <Actions id={g.id} shared={shared} room={room} />
            </div>
          )}
        </div>

        <div className="grid content-start gap-8">
          <div className="grid gap-3">
            <p className="text-[19px] leading-snug">{g.description}</p>
            <ul className="grid gap-1 text-[var(--fg-2)]">
              <li>{people}</li>
              {g.minutes && <li>{g.minutes}</li>}
              {ready && <li>{shared && room ? "Num celular só ou cada um no seu" : g.available.map((m) => MODE_LABEL[m]).join("")}</li>}
            </ul>
          </div>

          {ready ? (
            <>
              <section>
                <h2 className="mb-3">Como funciona</h2>
                <ol className="grid gap-3">
                  {g.rules.map((r, i) => (
                    <li key={i} className="grid grid-cols-[34px_1fr] items-start gap-3">
                      <span className="num grid size-[34px] place-items-center rounded-xl bg-[var(--color-tinta)] text-base text-white">{i + 1}</span>
                      <span className="pt-1">{r}</span>
                    </li>
                  ))}
                </ol>
              </section>
              {g.scoring && (
                <section>
                  <h2 className="mb-3">Pontos</h2>
                  <p>{g.scoring}</p>
                </section>
              )}
            </>
          ) : (
            <section className="card grid gap-3 rounded-[28px] p-5">
              <h2>Ainda não dá para jogar</h2>
              <p className="muted">{g.pendingNote ?? "Este jogo ainda está sendo feito."} Enquanto isso, que tal um dos que já estão prontos?</p>
              <Link href="/jogos" className="btn btn-ghost">
                Ver os jogos prontos
              </Link>
            </section>
          )}
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mt-12 grid gap-3.5" aria-labelledby="parecidos">
          <h2 id="parecidos">Se gostar deste, tente</h2>
          <ul className="grid gap-2.5 lg:grid-cols-4 lg:gap-4">
            {similar.map((x) => (
              <li key={x.id}>
                <Tile g={x} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {ready && (
        <div className="sticky-cta z-10 lg:hidden">
          <Actions id={g.id} shared={shared} room={room} />
        </div>
      )}
    </div>
  );
}

/** Uma sala já nasce com este jogo escolhido. Com os dois modos, os botões dividem a linha. */
function Actions({ id, shared, room }: { id: string; shared: boolean; room: boolean }) {
  const both = shared && room;
  return (
    <div className={both ? "grid grid-cols-2 gap-2" : "grid"}>
      {room && (
        <Link href={`/sala?jogo=${id}#criar`} className={`btn btn-gema ${both ? "!px-2" : ""}`}>
          {both ? "Criar sala" : "Criar sala com este jogo"}
        </Link>
      )}
      {shared && (
        <Link href={`/jogos/${id}/jogar`} className={`btn ${both ? "btn-ghost !px-2" : "btn-gema"}`}>
          {both ? "Num celular só" : "Jogar num celular só"}
        </Link>
      )}
    </div>
  );
}
