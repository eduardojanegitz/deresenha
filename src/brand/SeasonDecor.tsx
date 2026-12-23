import { SEASONS, type FallShape, type Season } from "./seasons";

/**
 * Decoração dos temas sazonais. Tudo é desenhado sempre e o CSS gerado em `seasonCss` mostra
 * só a do tema ligado, então não há JavaScript nem diferença entre servidor e navegador.
 */

const tint = (c: string) => ({ background: c, color: c });

/** Número entre 0 e 1 que parece sorteado, mas é sempre o mesmo para o mesmo i. */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** Classe, quantidade e tamanho de cada forma. `h` é a altura em relação à largura. */
const SHAPES: Record<FallShape, { cls: string; count: number; min: number; more: number; h: number }> = {
  floco: { cls: "season-flake", count: 22, min: 3.5, more: 5, h: 1 },
  confete: { cls: "season-confetti", count: 22, min: 6, more: 4, h: 0.45 },
  estrela: { cls: "season-star", count: 16, min: 8, more: 8, h: 1 },
  morcego: { cls: "season-bat", count: 9, min: 18, more: 12, h: 0.55 },
  brasa: { cls: "season-ember", count: 16, min: 3, more: 4, h: 1 },
  bolha: { cls: "season-bubble", count: 12, min: 8, more: 14, h: 1 },
};

function Fall({ fall }: { fall: NonNullable<Season["fall"]> }) {
  const { cls, count, min, more, h } = SHAPES[fall.shape];
  return (
    <div className="season-fall" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const size = min + rand(i, 1) * more;
        const color = fall.colors[i % fall.colors.length];
        return (
          <i
            key={i}
            className={`season-bit ${cls}`}
            style={
              {
                left: `${rand(i, 2) * 100}%`,
                width: size,
                height: size * h,
                [fall.shape === "bolha" ? "borderColor" : "background"]: color,
                opacity: 0.55 + rand(i, 3) * 0.4,
                animationDuration: `${9 + rand(i, 4) * 9}s`,
                animationDelay: `${-rand(i, 5) * 18}s`,
                "--sway": `${(rand(i, 6) - 0.5) * 80}px`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

/** Neve, confete e afins: por cima de tudo, sem atrapalhar o toque. */
export function SeasonDecor() {
  return (
    <>
      {SEASONS.filter((s) => s.fall).map((s) => (
        <div key={s.id} data-season-only={s.id}>
          <Fall fall={s.fall!} />
        </div>
      ))}
    </>
  );
}

/** Cordão de luzinhas ou de bandeirinhas pendurado embaixo da barra do topo. */
export function SeasonLights() {
  const bulbs = 14;
  // Curvinhas do fio: uma por lâmpada, a lâmpada fica pendurada no ponto mais baixo.
  const wire = Array.from({ length: bulbs }, (_, i) => `Q${(i + 0.5) * 10} 9 ${(i + 1) * 10} 1`).join(" ");
  return (
    <>
      {SEASONS.filter((s) => s.lights ?? s.flags).map((s) => (
        <div key={s.id} data-season-only={s.id}>
          <div className="season-lights" aria-hidden="true">
            <svg viewBox={`0 0 ${bulbs * 10} 10`} preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[10px] w-full">
              <path d={`M0 1 ${wire}`} fill="none" stroke="var(--color-noite)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            </svg>
            {Array.from({ length: bulbs }, (_, i) => (
              <i key={i} className={s.flags ? "season-flag" : "season-bulb"} style={{ left: `${((i + 0.5) / bulbs) * 100}%`, ...tint((s.flags ?? s.lights!)[i % (s.flags ?? s.lights!).length]!), animationDelay: `${(i % 3) * 0.6}s` }} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
