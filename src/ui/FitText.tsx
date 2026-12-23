"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Texto que usa a maior letra possível sem cortar palavra nem sair do espaço.
 * Com `minHeight` (qualquer medida CSS), também respeita essa altura; se nem a menor letra couber, a caixa cresce.
 */
export function FitText({ text, min, max, minHeight, className = "" }: { text: string; min: number; max: number; minHeight?: string; className?: string }) {
  const box = useRef<HTMLSpanElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [fitted, setFitted] = useState<{ size: number; wrap: "normal" | "anywhere" }>({ size: min, wrap: "anywhere" });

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
      // A medida é arredondada: uma palavra que "cabe" pode passar um quarto de pixel, e quebraria a última letra.
      // Por isso só pode quebrar no meio quando nem a menor letra coube.
      const wrap = t.scrollWidth > b.clientWidth ? "anywhere" : "normal";
      t.style.overflowWrap = wrap;
      setFitted({ size: lo, wrap });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(b);
    // A letra da marca pode chegar depois da primeira medida.
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      document.fonts?.removeEventListener("loadingdone", fit);
      ro.disconnect();
    };
  }, [text, min, max, minHeight]);

  return (
    <span ref={box} className={`grid w-full min-w-0 grid-cols-[minmax(0,1fr)] content-center ${className}`} style={{ minHeight }}>
      <span ref={inner} className="block text-balance" style={{ fontSize: fitted.size, overflowWrap: fitted.wrap }}>
        {text}
      </span>
    </span>
  );
}
