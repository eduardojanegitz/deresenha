"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DRAW_H, DRAW_W, MAX_POINTS_PER_STROKE, PALETTE, WIDTHS, type Stroke } from "@/engine/draw";

const uid = () => Math.random().toString(36).slice(2, 12);

/** Caminho SVG de um traço: linha suave passando pelos pontos (ou um ponto, se for um toque). */
function pathOf(p: number[]) {
  if (p.length < 4) return `M${p[0]} ${p[1]}l0.1 0`;
  let d = `M${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length - 2; i += 2) {
    const mx = ((p[i] as number) + (p[i + 2] as number)) / 2;
    const my = ((p[i + 1] as number) + (p[i + 3] as number)) / 2;
    d += `Q${p[i]} ${p[i + 1]} ${mx} ${my}`;
  }
  return `${d}L${p[p.length - 2]} ${p[p.length - 1]}`;
}

function Strokes({ strokes }: { strokes: readonly Stroke[] }) {
  return (
    <>
      {strokes.map((s) => (
        <path key={s.id} d={pathOf(s.p)} fill="none" stroke={PALETTE[s.c]} strokeWidth={WIDTHS[s.w]} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </>
  );
}

/** Só mostra um desenho (para quem adivinha, e na apresentação do Telefone sem fio). */
export function DrawingView({ strokes, label, className = "" }: { strokes: readonly Stroke[]; label: string; className?: string }) {
  return (
    <svg viewBox={`0 0 ${DRAW_W} ${DRAW_H}`} role="img" aria-label={label} className={`block w-full rounded-[22px] bg-white shadow-[inset_0_0_0_2px_var(--line)] ${className}`}>
      <Strokes strokes={strokes} />
    </svg>
  );
}

/**
 * Quadro para desenhar. `live`: o traço vai sendo mandado em pedaços enquanto o dedo ainda
 * está na tela (Desenha Aí); sem `live`, cada traço é entregue inteiro ao soltar (Telefone).
 * `strokes` é o que já foi aceito; o quadro desenha por cima o que ainda está a caminho.
 */
export function DrawPad({
  strokes,
  onStroke,
  onUndo,
  onClear,
  live = false,
  disabled = false,
}: {
  strokes: readonly Stroke[];
  onStroke: (s: Stroke) => void;
  onUndo: () => void;
  onClear: () => void;
  live?: boolean;
  disabled?: boolean;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(1);
  const [current, setCurrent] = useState<Stroke | null>(null);
  const cur = useRef<Stroke | null>(null);
  const lastFlush = useRef(0);

  const point = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect();
    return [Math.round(((e.clientX - r.left) / r.width) * DRAW_W), Math.round(((e.clientY - r.top) / r.height) * DRAW_H)] as const;
  };

  const flush = useCallback(
    (end: boolean) => {
      const s = cur.current;
      if (!s || s.p.length < 2) return;
      onStroke(s);
      lastFlush.current = performance.now();
      // Continua o mesmo traço (mesmo grupo) a partir do último ponto.
      cur.current = end ? null : { ...s, id: uid(), p: s.p.slice(-2) };
      setCurrent(cur.current);
    },
    [onStroke],
  );

  // Desenho ao vivo: manda o pedaço atual a cada meio segundo, mesmo sem soltar o dedo.
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => {
      if (cur.current && cur.current.p.length >= 4 && performance.now() - lastFlush.current > 450) flush(false);
    }, 150);
    return () => window.clearInterval(id);
  }, [live, flush]);

  const down = (e: React.PointerEvent) => {
    if (disabled) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const [x, y] = point(e);
    cur.current = { id: uid(), g: uid(), c: color, w: width, p: [x, y] };
    lastFlush.current = performance.now();
    setCurrent(cur.current);
  };
  const move = (e: React.PointerEvent) => {
    const s = cur.current;
    if (!s) return;
    const [x, y] = point(e);
    const lx = s.p[s.p.length - 2] as number;
    const ly = s.p[s.p.length - 1] as number;
    if (Math.hypot(x - lx, y - ly) < 5) return;
    s.p = [...s.p, x, y];
    if (s.p.length >= MAX_POINTS_PER_STROKE - 2) flush(false);
    else setCurrent({ ...s });
  };
  const up = () => flush(true);

  return (
    <div className="grid gap-2.5">
      <svg
        ref={svg}
        viewBox={`0 0 ${DRAW_W} ${DRAW_H}`}
        className={`block w-full touch-none rounded-[22px] bg-white shadow-[inset_0_0_0_2px_var(--line)] select-none ${disabled ? "opacity-60" : "cursor-crosshair"}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={(e) => e.buttons === 0 && up()}
        role="img"
        aria-label="Quadro de desenho"
      >
        <Strokes strokes={strokes} />
        {current && <Strokes strokes={[current]} />}
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor">
          {PALETTE.map((c, i) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === i}
              aria-label={i === 1 ? "Borracha (branco)" : `Cor ${i + 1}`}
              onClick={() => setColor(i)}
              className={`size-8 rounded-full border-2 transition-transform ${color === i ? "scale-110 border-[var(--color-tinta)] shadow-[0_0_0_2px_var(--bg)]" : "border-[var(--line)]"}`}
              style={{ background: c }}
            />
          ))}
        </div>
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Espessura">
          {WIDTHS.map((w, i) => (
            <button key={w} type="button" role="radio" aria-checked={width === i} aria-label={["Fino", "Médio", "Grosso"][i]} onClick={() => setWidth(i)} className={`grid size-9 place-items-center rounded-full border-2 ${width === i ? "border-[var(--color-tinta)] bg-white" : "border-[var(--line)] bg-[var(--card)]"}`}>
              <span className="block rounded-full bg-[var(--color-tinta)]" style={{ width: 4 + i * 6, height: 4 + i * 6 }} />
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-ghost !py-2.5" disabled={disabled || strokes.length === 0} onClick={onUndo}>
          Desfazer
        </button>
        <button
          type="button"
          className="btn btn-ghost !py-2.5"
          disabled={disabled || strokes.length === 0}
          onClick={() => {
            if (window.confirm("Apagar o desenho inteiro?")) onClear();
          }}
        >
          Apagar tudo
        </button>
      </div>
    </div>
  );
}
