"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Monogram } from "@/brand/Monogram";
import { Piece } from "@/brand/Piece";
import { standings } from "@/engine/core";
import { FILM_H, FILM_W, faceKey, type FilmAssets } from "@/film/draw";
import type { FilmMoment, FilmPerson } from "@/film/moments";
import { canRecord, recordFilm, type Recording } from "@/film/record";
import { autoPick, buildTimeline, MAX_PICKS, pickLabel, type FilmPick, type FilmScene } from "@/film/script";
import { api } from "@/rooms/client";
import type { RoomGame, RoomView } from "@/rooms/room";
import { useSound } from "@/ui/sound";
import type { Room } from "./RoomScreen";

/** Espaço em volta do boneco na foto, para chapéu e coroa não saírem cortados. */
const FACE_BOX = "-8 -24 80 92";

/** Transforma um SVG da página em imagem, com as cores já resolvidas (o canvas não lê variáveis do CSS). */
async function photo(svg: SVGSVGElement, viewBox: string | null, scale: number): Promise<HTMLImageElement | null> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const src = [svg, ...svg.querySelectorAll("*")];
  const dst = [clone, ...clone.querySelectorAll("*")];
  src.forEach((node, k) => {
    const cs = getComputedStyle(node);
    const d = dst[k] as SVGElement;
    d.removeAttribute("style");
    d.removeAttribute("class");
    // Enfeites de outra época do ano ficam escondidos na página: não podem aparecer na foto.
    if (k > 0 && cs.display === "none") d.setAttribute("display", "none");
    if (cs.fill) d.setAttribute("fill", cs.fill);
    if (cs.stroke) d.setAttribute("stroke", cs.stroke);
  });
  if (viewBox) clone.setAttribute("viewBox", viewBox);
  const [, , w, h] = (clone.getAttribute("viewBox") ?? "0 0 64 64").split(" ").map(Number) as [number, number, number, number];
  clone.setAttribute("width", String(w * scale));
  clone.setAttribute("height", String(h * scale));
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(clone.outerHTML)}`;
  try {
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

/** Filme da noite em tela cheia: escolher as cenas, gravar, assistir e compartilhar. */
export function Filme({ view, room, gameName, onClose }: { view: RoomView; room: Room; gameName: Record<RoomGame, string>; onClose: () => void }) {
  const { muted } = useSound();
  const [moments, setMoments] = useState<FilmMoment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [progress, setProgress] = useState<number | null>(null);
  const [film, setFilm] = useState<{ url: string; blob: Blob } | null>(null);
  const [supported, setSupported] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  const studio = useRef<HTMLDivElement>(null);
  const rec = useRef<Recording | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const token = room.creds?.token ?? null;

  // A noite como estava ao abrir: se a sala mudar no meio, as cenas escolhidas não trocam de lugar.
  const [night] = useState(() => ({ matches: view.night.matches, scores: view.night.scores, players: view.players, name: view.name, code: view.code }));

  const picks = useMemo<FilmPick[]>(() => {
    const lines = night.matches.flatMap((m): FilmPick[] => (m.line ? [{ kind: "line", at: m.at, game: gameName[m.game], text: m.line }] : []));
    return [...(moments ?? []), ...lines].sort((a, b) => a.at - b.at);
  }, [moments, night, gameName]);

  useEffect(() => {
    setSupported(canRecord());
    let gone = false;
    void api<{ moments: FilmMoment[] }>(`/api/rooms/${night.code}/film`, { token }).then((r) => {
      if (gone) return;
      if (r.ok) setMoments(r.data.moments);
      else setError(r.message);
    });
    return () => {
      gone = true;
    };
  }, [night.code, token]);
  useEffect(() => {
    if (moments) setChosen(autoPick(picks));
  }, [moments, picks]);

  // Fechar no meio da gravação larga tudo.
  useEffect(() => () => rec.current?.cancel(), []);
  useEffect(() => () => void (film && URL.revokeObjectURL(film.url)), [film]);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [onClose]);

  const people = useMemo<FilmPerson[]>(() => night.players.map((p) => ({ name: p.nickname, piece: p.piece, accessory: p.accessory ?? null })), [night]);
  const rows = useMemo(
    () =>
      standings(
        night.players.map((p) => ({ id: p.id, name: p.nickname, piece: p.piece, accessory: p.accessory ?? undefined })),
        night.scores,
      )
        .filter((r) => r.score > 0)
        .map((r) => ({ name: r.player.name, piece: r.player.piece, accessory: r.player.accessory ?? null, score: r.score, position: r.position })),
    [night],
  );
  // Todos os bonecos que podem aparecer, cada combinação uma vez.
  const cast = useMemo(() => {
    const all: Pick<FilmPerson, "piece" | "accessory">[] = [...people, ...picks.flatMap((p) => ("who" in p ? [p.who] : [])), ...rows.map((r) => ({ piece: r.piece, accessory: "coroa" as const }))];
    return [...new Map(all.map((p) => [faceKey(p), p])).entries()];
  }, [people, picks, rows]);

  const assets = useCallback(async (): Promise<FilmAssets> => {
    const css = getComputedStyle(document.documentElement);
    const display = css.getPropertyValue("--font-rounded").trim() || "sans-serif";
    const ui = css.getPropertyValue("--font-onest").trim() || "sans-serif";
    // O canvas não espera a fonte carregar: sem isto, a primeira cena sai na letra padrão.
    await Promise.all([700, 800, 900].map((w) => document.fonts.load(`${w} 40px ${display}`, "Aá")).concat([600, 700].map((w) => document.fonts.load(`${w} 40px ${ui}`, "Aá")))).catch(() => {});
    const faces = new Map<string, HTMLImageElement>();
    await Promise.all(
      [...(studio.current?.querySelectorAll<HTMLElement>("[data-face]") ?? [])].map(async (el) => {
        const img = await photo(el.querySelector("svg")!, FACE_BOX, 5);
        if (img) faces.set(el.dataset.face!, img);
      }),
    );
    const mono = studio.current?.querySelector<SVGSVGElement>("[data-logo] svg");
    return { faces, logo: mono ? await photo(mono, null, 4) : null, display, ui };
  }, []);

  const make = async () => {
    // O contexto de áudio nasce aqui, ainda dentro do toque.
    const ac = new AudioContext();
    void ac.resume();
    setError(null);
    setFilm(null);
    setProgress(0);
    const scenes: FilmScene[] = [
      { kind: "intro", title: night.name ?? "DeResenha", date: new Date().toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }), people },
      { kind: "numbers", matches: night.matches.length, people: people.length },
      ...picks.filter((_, i) => chosen.has(i)),
      ...(rows.length > 0 ? [{ kind: "podium" as const, rows }] : []),
      { kind: "outro", host: window.location.host },
    ];
    const line = buildTimeline(scenes);
    let current: Recording | null = null;
    try {
      const a = await assets();
      if (!canvas.current) return void ac.close();
      current = recordFilm(canvas.current, ac, line, a, { silent: muted, onProgress: setProgress });
      rec.current = current;
      const blob = await current.done;
      if (rec.current !== current) return;
      if (blob) setFilm({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("Este aparelho não conseguiu gravar o vídeo. Tente em outro celular da turma.");
    } finally {
      if (rec.current === current) rec.current = null;
      setProgress(null);
    }
  };

  const mp4 = film?.blob.type.includes("mp4");
  const file = film ? new File([film.blob], `filme-da-noite.${mp4 ? "mp4" : "webm"}`, { type: film.blob.type.split(";")[0] }) : null;
  const canShare = !!file && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [file] });
  const recording = progress !== null;

  return (
    <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Filme da noite" data-tone="noite" className="fixed inset-0 z-[60] overflow-y-auto bg-[var(--bg)] text-[var(--fg)] outline-none">
      <div className="mx-auto grid max-w-[480px] gap-5 px-4 pt-[calc(16px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3">
          <h2>Filme da noite</h2>
          <button className="btn btn-ghost btn-small" onClick={onClose}>
            Fechar
          </button>
        </div>

        <div className={recording ? "grid justify-items-center gap-3" : "hidden"}>
          <canvas ref={canvas} width={FILM_W} height={FILM_H} className="h-[min(64dvh,760px)] w-auto rounded-[24px]" aria-hidden="true" />
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--card)]" role="progressbar" aria-label="Gravando o filme" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((progress ?? 0) * 100)}>
            <i className="block h-full rounded-full bg-[var(--color-gema)]" style={{ width: `${(progress ?? 0) * 100}%` }} />
          </div>
          <p className="muted text-center text-[15px]">Gravando enquanto passa. Fique nesta tela até o fim.</p>
          <button className="btn btn-ghost" onClick={() => rec.current?.cancel()}>
            Cancelar
          </button>
        </div>

        {film && !recording && (
          <div className="grid justify-items-center gap-3">
            <video src={film.url} controls playsInline autoPlay loop className="h-[min(64dvh,760px)] w-auto max-w-full rounded-[24px] bg-black" />
            {canShare && (
              <button className="btn btn-gema" onClick={() => navigator.share({ files: [file!], title: "Filme da noite" }).catch(() => {})}>
                Compartilhar
              </button>
            )}
            <a className={`btn ${canShare ? "btn-ghost" : "btn-gema"}`} href={film.url} download={file!.name}>
              Baixar o vídeo
            </a>
            {!mp4 && <p className="muted text-center text-[14px]">Este navegador grava em WebM, e alguns aplicativos não aceitam. Se der problema, faça o filme pelo Chrome ou Safari atualizado de outro celular.</p>}
            <button className="btn btn-ghost" onClick={() => setFilm(null)}>
              Mudar as cenas
            </button>
          </div>
        )}

        {!film && !recording && (
          <>
            {!supported ? (
              <p className="card rounded-[20px] p-4">Este navegador não grava vídeo. Abra a sala no Chrome ou no Safari de outro celular da turma.</p>
            ) : !moments && !error ? (
              <p className="muted" role="status">
                Juntando os momentos…
              </p>
            ) : (
              <>
                <p className="muted">
                  {picks.length > 0 ? `Escolha até ${MAX_PICKS} momentos. A abertura e o pódio entram sozinhos. O vídeo mostra os apelidos da turma.` : "Ainda não tem momento guardado, mas dá para fazer o filme com a turma e o pódio."}
                </p>
                <ul className="grid gap-2">
                  {picks.map((p, i) => {
                    const l = pickLabel(p);
                    const on = chosen.has(i);
                    return (
                      <li key={i}>
                        <button
                          role="checkbox"
                          aria-checked={on}
                          disabled={!on && chosen.size >= MAX_PICKS}
                          className={`grid w-full grid-cols-[1fr_auto] items-center gap-3 rounded-[18px] border-2 bg-[var(--card)] px-4 py-3 text-left disabled:opacity-45 ${on ? "border-[var(--color-gema)]" : "border-[var(--line)]"}`}
                          onClick={() =>
                            setChosen((c) => {
                              const next = new Set(c);
                              if (!next.delete(i)) next.add(i);
                              return next;
                            })
                          }
                        >
                          <span className="min-w-0">
                            <span className="muted block text-[14px] font-semibold">{l.tag}</span>
                            <b className="block [overflow-wrap:anywhere]">{l.text}</b>
                          </span>
                          <span aria-hidden="true" className={`grid size-7 place-items-center rounded-full font-black text-[var(--color-tinta)] ${on ? "bg-[var(--color-gema)]" : "bg-[var(--line)]"}`}>
                            {on ? "✓" : ""}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <button className="btn btn-gema" onClick={make}>
                  Gravar o filme
                </button>
              </>
            )}
          </>
        )}
        <p role="alert" className="font-semibold text-[var(--color-chiclete)] empty:hidden">
          {error}
        </p>
      </div>
      {/* Bonecos e logo fora da tela, só para virar foto. */}
      <div ref={studio} className="pointer-events-none fixed top-0 left-[-9999px]" aria-hidden="true">
        {cast.map(([key, p]) => (
          <span key={key} data-face={key}>
            <Piece kind={p.piece} accessory={p.accessory} mood="happy" size={64} />
          </span>
        ))}
        <span data-logo="">
          <Monogram className="w-[100px]" />
        </span>
      </div>
    </div>
  );
}
