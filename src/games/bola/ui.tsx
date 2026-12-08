"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CLUB_BY_ID, COND_BY_ID, FOOTBALLER_BY_ID, FOOTBALLERS, NATIONS, POS_ICON, TAG_ICON, type FutPos, type FutTag, type Footballer } from "@/content/futebol";

/* Peças de tela do Bingo da Bola e da Grade da Bola, usadas no modo sozinho e na sala:
   foto do jogador, escudo, casa da cartela, cartela 4x4, grade 3x3 e busca de jogador.
   Fotos e escudos vêm da Wikipédia na hora (nada fica guardado no projeto); se não
   carregarem, aparecem as iniciais ou um selo com as cores do clube. */

const cache = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();
const KEY = "deresenha:foto:";

async function fetchPhoto(q: string): Promise<string | null> {
  if (cache.has(q)) return cache.get(q)!;
  try {
    const saved = localStorage.getItem(KEY + q);
    if (saved !== null) {
      const v = saved || null;
      cache.set(q, v);
      return v;
    }
  } catch {}
  if (!pending.has(q)) {
    const url = `https://pt.wikipedia.org/w/api.php?action=query&format=json&origin=*&generator=search&gsrlimit=1&prop=pageimages&piprop=thumbnail&pithumbsize=240&gsrsearch=${encodeURIComponent(q)}`;
    pending.set(
      q,
      fetch(url)
        .then((r) => r.json())
        .then((j: { query?: { pages?: Record<string, { thumbnail?: { source?: string } }> } }) => {
          const src = Object.values(j.query?.pages ?? {})[0]?.thumbnail?.source ?? null;
          cache.set(q, src);
          try {
            localStorage.setItem(KEY + q, src ?? "");
          } catch {}
          return src;
        })
        .catch(() => null),
    );
  }
  return pending.get(q)!;
}

export function usePhoto(q: string | null) {
  const [src, setSrc] = useState<string | null>(() => (q && cache.has(q) ? cache.get(q)! : null));
  useEffect(() => {
    if (!q) return;
    let live = true;
    void fetchPhoto(q).then((v) => live && setSrc(v));
    return () => {
      live = false;
    };
  }, [q]);
  return src;
}

/** Já pede as fotos dos próximos, para não piscar na hora. */
export function prefetchPhotos(ids: string[]) {
  for (const id of ids) {
    const f = FOOTBALLER_BY_ID.get(id);
    if (f) void fetchPhoto(f.foto);
  }
}

const initials = (name: string) =>
  name
    .split(" ")
    .filter((w) => w.length > 2 || w === name)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

export function PlayerPhoto({ f, size = 56, ring }: { f: Footballer; size?: number; ring?: string }) {
  const src = usePhoto(f.foto);
  const [broken, setBroken] = useState(false);
  return (
    <span className="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-[var(--color-tinta)] font-display font-black text-white" style={{ width: size, height: size, fontSize: size * 0.34, boxShadow: ring ? `0 0 0 3px ${ring}` : undefined }}>
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover object-top" onError={() => setBroken(true)} />
      ) : (
        initials(f.name)
      )}
    </span>
  );
}

export function ClubBadge({ id, size = 36 }: { id: string; size?: number }) {
  const club = CLUB_BY_ID.get(id);
  const src = usePhoto(club?.wiki ?? null);
  const [broken, setBroken] = useState(false);
  if (!club) return null;
  if (src && !broken) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" className="shrink-0 object-contain" style={{ width: size, height: size }} onError={() => setBroken(true)} />;
  }
  return (
    <span className="inline-grid shrink-0 place-items-center rounded-full border-2 font-display font-black" style={{ width: size, height: size, fontSize: size * 0.3, background: club.colors[0], color: club.colors[1], borderColor: club.colors[1] }}>
      {club.short}
    </span>
  );
}

/** Ícone + nome de uma casa (clube, país, posição ou título). */
export function CondIcon({ id, size = 34 }: { id: string; size?: number }) {
  const c = COND_BY_ID.get(id);
  if (!c) return null;
  if (c.kind === "club") return <ClubBadge id={c.value} size={size} />;
  const emoji = c.kind === "nat" ? NATIONS[c.value]?.flag : c.kind === "pos" ? POS_ICON[c.value as FutPos] : TAG_ICON[c.value as FutTag];
  return (
    <span className="leading-none" style={{ fontSize: size * 0.85 }} aria-hidden="true">
      {emoji}
    </span>
  );
}
export const condLabel = (id: string) => {
  const c = COND_BY_ID.get(id);
  if (!c) return "";
  return c.kind === "club" ? `Jogou no ${c.label}` : c.label;
};
const shortLabel = (id: string) => COND_BY_ID.get(id)?.label ?? "";

/* ---------- jogador da vez ---------- */

export function FootballerCard({ f, compact = false }: { f: Footballer; compact?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      key={f.id}
      initial={reduce ? false : { scale: 0.85, opacity: 0, y: 10 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 22 }}
      className={`flex items-center gap-4 rounded-[26px] border-[3px] border-[var(--color-tinta)] bg-[var(--card)] ${compact ? "p-3" : "p-4"} shadow-[0_6px_0_var(--color-tinta)]`}
    >
      <PlayerPhoto f={f} size={compact ? 64 : 92} />
      <div className="min-w-0">
        <p className={`font-display leading-tight font-black ${compact ? "text-[22px]" : "text-[clamp(24px,7vw,32px)]"}`}>{f.name}</p>
        <p className="text-[15px] text-[var(--fg-2)]">{NATIONS[f.nat]?.flag} Onde ele entra na sua cartela?</p>
      </div>
    </motion.div>
  );
}

/* ---------- cartela 4x4 ---------- */

export function BingoCard({
  cells,
  board,
  onPick,
  fitsCells,
  wrongCell,
  lastCell,
  disabled,
}: {
  cells: string[];
  board: (string | null)[];
  onPick?: (i: number) => void;
  /** Na revelação: onde o jogador cabia (anel verde). */
  fitsCells?: number[];
  wrongCell?: number | null;
  lastCell?: number | null;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-4 gap-1.5 lg:gap-2.5" role="grid" aria-label="Sua cartela">
      {cells.map((c, i) => {
        const fid = board[i];
        const f = fid ? FOOTBALLER_BY_ID.get(fid) : null;
        const fit = fitsCells?.includes(i);
        const wrong = wrongCell === i;
        const can = !disabled && !fid && !!onPick;
        return (
          <button
            key={c}
            type="button"
            disabled={!can}
            onClick={() => onPick?.(i)}
            aria-label={f ? `${condLabel(c)}: ${f.name}` : condLabel(c)}
            className={`relative grid aspect-square min-w-0 content-center justify-items-center gap-1 rounded-[16px] border-[2.5px] p-1 text-center transition-transform lg:rounded-[20px] ${
              f ? "border-[var(--color-ok)] bg-[var(--color-menta-t)] text-[var(--color-tinta)]" : wrong ? "border-[var(--color-erro)] bg-[var(--color-chiclete-t)] text-[var(--color-tinta)]" : "border-[var(--line)] bg-[var(--card)]"
            } ${can ? "active:scale-95 hover:border-[var(--fg)]" : ""} ${fit && !f ? "ring-4 ring-[var(--color-ok)]" : ""} ${lastCell === i ? "ring-4 ring-[var(--color-gema)]" : ""}`}
          >
            {f ? (
              <>
                <PlayerPhoto f={f} size={40} />
                <span className="line-clamp-1 w-full text-[10.5px] leading-tight font-bold lg:text-[12px]">{f.name}</span>
                <span className="absolute top-1 right-1 opacity-70">
                  <CondIcon id={c} size={14} />
                </span>
              </>
            ) : (
              <>
                <CondIcon id={c} size={30} />
                <span className="line-clamp-2 w-full text-[11px] leading-tight font-bold lg:text-[13px]">{shortLabel(c)}</span>
              </>
            )}
            {wrong && <span className="absolute inset-0 grid place-items-center text-[34px]">❌</span>}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- grade 3x3 ---------- */

export const TEAM_COLORS = [
  { c: "var(--color-gema)", t: "var(--color-gema-t)", name: "Time Amarelo" },
  { c: "var(--color-ceu)", t: "var(--color-ceu-t)", name: "Time Azul" },
];

export function GradeBoard({
  rows,
  cols,
  cells,
  onCell,
  selected,
  winLine,
  examples,
  solo,
}: {
  rows: string[];
  cols: string[];
  cells: ({ team: number; fid: string } | null)[];
  onCell?: (i: number) => void;
  selected?: number | null;
  winLine?: number[] | null;
  /** No fim: um exemplo de resposta para os quadrados vazios. */
  examples?: (string | null)[];
  solo?: boolean;
}) {
  const head = (id: string) => (
    <div className="grid content-center justify-items-center gap-1 p-1 text-center">
      <CondIcon id={id} size={34} />
      <span className="line-clamp-2 text-[11px] leading-tight font-bold lg:text-[13px]">{shortLabel(id)}</span>
    </div>
  );
  return (
    <div className="grid grid-cols-[minmax(0,0.8fr)_repeat(3,minmax(0,1fr))] gap-1.5 lg:gap-2.5">
      <div />
      {cols.map((c) => (
        <div key={c}>{head(c)}</div>
      ))}
      {rows.map((r, ri) => (
        <Row key={r}>
          {head(r)}
          {cols.map((c, ci) => {
            const i = ri * 3 + ci;
            const cell = cells[i];
            const f = cell ? FOOTBALLER_BY_ID.get(cell.fid) : null;
            const ex = !cell && examples?.[i] ? FOOTBALLER_BY_ID.get(examples[i]!) : null;
            const team = cell ? TEAM_COLORS[solo ? 0 : cell.team]! : null;
            return (
              <button
                key={c}
                type="button"
                disabled={!onCell || !!cell}
                onClick={() => onCell?.(i)}
                aria-label={f ? `${condLabel(r)} e ${condLabel(c)}: ${f.name}` : `${condLabel(r)} e ${condLabel(c)}`}
                className={`relative grid aspect-square min-w-0 content-center justify-items-center gap-1 rounded-[16px] border-[3px] p-1 text-center lg:rounded-[20px] ${selected === i ? "border-[var(--fg)] bg-[var(--color-gema-t)]" : "border-[var(--line)] bg-[var(--card)]"} ${onCell && !cell ? "hover:border-[var(--fg)] active:scale-95" : ""} ${winLine?.includes(i) ? "ring-4 ring-[var(--color-ok)]" : ""}`}
                style={team ? { background: team.t, borderColor: team.c, color: "var(--color-tinta)" } : undefined}
              >
                {f ? (
                  <>
                    <PlayerPhoto f={f} size={46} />
                    <span className="line-clamp-1 w-full text-[11px] leading-tight font-bold lg:text-[13px]">{f.name}</span>
                  </>
                ) : ex ? (
                  <span className="text-[11px] leading-tight text-[var(--fg-2)] lg:text-[13px]">
                    dava:
                    <br />
                    <b>{ex.name}</b>
                  </span>
                ) : (
                  <span className="text-[26px] text-[var(--fg-2)] opacity-40">{selected === i ? "✍️" : "+"}</span>
                )}
              </button>
            );
          })}
        </Row>
      ))}
    </div>
  );
}
const Row = ({ children }: { children: React.ReactNode }) => <>{children}</>;

/* ---------- busca de jogador (com autocompletar) ---------- */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, "");

export function PlayerSearch({ onPick, used = [], autoFocus = true, placeholder = "Digite o nome do jogador" }: { onPick: (f: Footballer) => void; used?: string[]; autoFocus?: boolean; placeholder?: string }) {
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);
  const results = useMemo(() => {
    const n = norm(q.trim());
    if (n.length < 2) return [];
    return FOOTBALLERS.filter((f) => norm(f.name).split(" ").some((w) => w.startsWith(n)) || norm(f.name).startsWith(n) || norm(f.name).includes(n)).slice(0, 6);
  }, [q]);
  return (
    <div className="grid gap-2">
      <input
        ref={input}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0] && !used.includes(results[0].id)) onPick(results[0]);
        }}
        placeholder={placeholder}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        aria-label="Nome do jogador"
        className="w-full rounded-[18px] border-[3px] border-[var(--line)] bg-[var(--card)] px-4 py-3 text-[19px] font-semibold outline-none focus:border-[var(--fg)]"
      />
      {q.trim().length >= 2 && results.length === 0 && <p className="muted text-center text-[14px]">Nenhum jogador com esse nome no nosso banco.</p>}
      <ul className="grid gap-1.5">
        {results.map((f) => {
          const isUsed = used.includes(f.id);
          return (
            <li key={f.id}>
              <button type="button" disabled={isUsed} onClick={() => onPick(f)} className="flex w-full items-center gap-3 rounded-[16px] border-2 border-[var(--line)] bg-[var(--card)] px-3 py-2 text-left hover:border-[var(--fg)] disabled:opacity-40">
                <PlayerPhoto f={f} size={36} />
                <span className="flex-1 font-semibold">{f.name}</span>
                <span>{NATIONS[f.nat]?.flag}</span>
                {isUsed && <span className="text-[13px] text-[var(--fg-2)]">já usado</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Vidas em corações. */
export function Lives({ n, max = 3 }: { n: number; max?: number }) {
  return (
    <span className="text-[18px] tracking-tight" aria-label={`${n} de ${max} vidas`}>
      {Array.from({ length: max }, (_, i) => (i < n ? "❤️" : "🤍")).join("")}
    </span>
  );
}

/** Barra de tempo que esvazia. */
export function TimeBar({ left, total }: { left: number; total: number }) {
  const p = Math.max(0, Math.min(1, left / total));
  return (
    <div className="h-2.5 overflow-hidden rounded-full bg-[var(--line)]" role="timer" aria-label={`${Math.ceil(left / 1000)} segundos`}>
      <div className="h-full rounded-full transition-[width] duration-200 ease-linear" style={{ width: `${p * 100}%`, background: p < 0.3 ? "var(--color-erro)" : "var(--color-ok)" }} />
    </div>
  );
}
