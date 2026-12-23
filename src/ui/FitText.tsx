"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Texto que usa a maior letra possível sem cortar palavra nem sair do espaço.
 * Com `minHeight` (qualquer medida CSS), também respeita essa altura; se nem a menor letra couber, a caixa cresce.
 */
export function FitText({ text, min, max, minHeight, className = "" }: { text: string; min: number; max: number; minHeight?: string; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState(min);

  useLayoutEffect(() => {
    const b = box.current;
    const t = inner.current;
    if (!b || !t) return;
    const fit = () => {
      const height = minHeight ? parseFloat(getComputedStyle(b).minHeight) || Infinity : Infinity;
      // Ao medir, palavra comprida não quebra: assim dá para saber se ela passou da largura.
      t.style.overflowWrap = "normal";
      let lo = min;
      let hi = max;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        t.style.fontSize = `${mid}px`;
        if (t.scrollWidth <= b.clientWidth && t.offsetHeight <= height) lo = mid;
        else hi = mid - 1;
      }
      t.style.fontSize = `${lo}px`;
      t.style.overflowWrap = "anywhere";
      setSize(lo);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    // A letra da marca pode chegar depois da primeira medida.
    let alive = true;
    void document.fonts?.ready.then(() => alive && fit());
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [text, min, max, minHeight]);

  return (
    <span ref={box} className={`grid w-full min-w-0 grid-cols-[minmax(0,1fr)] content-center ${className}`} style={{ minHeight }}>
      <span ref={inner} className="block text-balance" style={{ fontSize: size, overflowWrap: "anywhere" }}>
        {text}
      </span>
    </span>
  );
}
