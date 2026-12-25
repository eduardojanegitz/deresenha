/**
 * O campinho de futebol de botão: feltro na mesa, traves de arame, visto de cima e um pouco
 * inclinado. O desenho já sai em perspectiva (`ponto`), e as peças ficam de pé por cima.
 */
export const L = 400;
export const A = 372;

/** Do campo (0 a 1; o ataque é em cima) para a tela. `alto`: altura do desenho (o da partida é mais comprido). */
export function ponto(u: number, v: number, alto = A): [number, number] {
  const largura = 250 + 88 * v;
  return [L / 2 + (u - 0.5) * largura, 44 + (alto - 88) * v * (0.8 + 0.2 * v)];
}

/** Trave de arame com a redinha, de pé sobre a linha do fundo. */
export function Trave({ v, altura, fundo, alto = A }: { v: number; altura: number; fundo: number; alto?: number }) {
  const [x1, y] = ponto(0.33, v, alto);
  const [x2] = ponto(0.67, v, alto);
  const malha = Array.from({ length: 9 }, (_, i) => x1 + ((x2 - x1) * (i + 0.5)) / 9);
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g stroke="#fff" strokeWidth={0.9} opacity={0.5}>
        {malha.map((x) => (
          <path key={x} d={`M${x} ${y - altura}L${x + (x - L / 2) * 0.06} ${y - altura * 0.45 + fundo}`} />
        ))}
        {[0.25, 0.5, 0.75, 1].map((t) => (
          <path key={t} d={`M${x1 - 4 * t} ${y - altura + (altura * 0.55 + fundo) * t}H${x2 + 4 * t}`} />
        ))}
      </g>
      <path d={`M${x1} ${y}V${y - altura}H${x2}V${y}`} stroke="var(--color-noite-3)" strokeWidth={6.5} opacity={0.6} transform="translate(0 2.5)" />
      <path d={`M${x1} ${y}V${y - altura}H${x2}V${y}`} stroke="#f3f7f4" strokeWidth={4.6} />
      <path d={`M${x1 + 1} ${y - altura + 1}H${x2 - 1}`} stroke="#aebcb4" strokeWidth={1.3} transform="translate(0 1.2)" />
    </g>
  );
}

/** Bandeja de madeira, feltro e giz. Quem anima a rede desenha as próprias traves. */
export function Gramado({ alto = A, trave = true }: { alto?: number; trave?: boolean }) {
  const caminho = (pts: [number, number][], fecha = true) => `M${pts.map(([u, v]) => ponto(u, v, alto).map((n) => n.toFixed(1)).join(" ")).join("L")}${fecha ? "Z" : ""}`;
  const giz = { fill: "none", stroke: "#fff", strokeWidth: 2.6, strokeOpacity: 0.72, strokeDasharray: "7 4.5", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const [cx, cy] = ponto(0.5, 0.5, alto);
  return (
    <svg className="absolute inset-0 size-full overflow-visible" viewBox={`0 0 ${L} ${alto}`} aria-hidden="true">
      <defs>
        <pattern id="tim-feltro" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
          <path d="M1 1.500h2.200M4.500 5h1.800" stroke="#fff" strokeWidth={0.7} opacity={0.13} />
          <path d="M4.300 2.500h1.600M1 5.800h1.400" stroke="#000" strokeWidth={0.7} opacity={0.18} />
        </pattern>
        <radialGradient id="tim-luz" cx="50%" cy="30%" r="75%">
          <stop offset="0" stopColor="#fff" stopOpacity={0.16} />
          <stop offset="1" stopColor="#000" stopOpacity={0.16} />
        </radialGradient>
      </defs>
      {/* Bandeja de madeira, com a espessura sólida embaixo. */}
      <path d={caminho([[-0.075, -0.075], [1.075, -0.075], [1.055, 1.06], [-0.055, 1.06]])} fill="#7b4d25" stroke="#7b4d25" strokeWidth={16} strokeLinejoin="round" transform="translate(0 10)" />
      <path d={caminho([[-0.075, -0.075], [1.075, -0.075], [1.055, 1.06], [-0.055, 1.06]])} fill="#c98a4b" stroke="#c98a4b" strokeWidth={16} strokeLinejoin="round" />
      <path d={caminho([[-0.075, -0.075], [1.075, -0.075], [1.055, 1.06], [-0.055, 1.06]])} fill="none" stroke="#e0a868" strokeWidth={3} strokeLinejoin="round" />
      <path d={caminho([[-0.05, -0.05], [1.05, -0.05], [1.035, 1.045], [-0.035, 1.045]])} fill="var(--color-noite-2)" />
      {Array.from({ length: 4 }, (_, i) => (
        <path key={i} d={caminho([[-0.05, i * 0.25], [1.05, i * 0.25], [1.045, i * 0.25 + 0.125], [-0.045, i * 0.25 + 0.125]])} fill="#fff" opacity={0.055} />
      ))}
      <path d={caminho([[-0.05, -0.05], [1.05, -0.05], [1.035, 1.045], [-0.035, 1.045]])} fill="url(#tim-feltro)" />
      <path d={caminho([[-0.05, -0.05], [1.05, -0.05], [1.035, 1.045], [-0.035, 1.045]])} fill="url(#tim-luz)" />
      <path d={caminho([[0, 0], [1, 0], [1, 1], [0, 1]])} {...giz} />
      <path d={caminho([[0, 0.5], [1, 0.5]], false)} {...giz} />
      <ellipse cx={cx} cy={cy} rx={46} ry={33} {...giz} />
      <circle cx={cx} cy={cy} r={3.4} fill="#fff" opacity={0.8} />
      <path d={caminho([[0.24, 0], [0.24, 0.17], [0.76, 0.17], [0.76, 0]], false)} {...giz} />
      <path d={caminho([[0.24, 1], [0.24, 0.84], [0.76, 0.84], [0.76, 1]], false)} {...giz} />
      {trave && <Trave v={0} altura={30} fundo={-8} alto={alto} />}
    </svg>
  );
}
