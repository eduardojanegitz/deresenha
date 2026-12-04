import { SEASONS, type Season } from "./seasons";

/**
 * Decoração dos temas sazonais. Tudo é desenhado sempre e o CSS gerado em `seasonCss` mostra
 * só a do tema ligado, então não há JavaScript nem diferença entre servidor e navegador.
 */

/** Número entre 0 e 1 que parece sorteado, mas é sempre o mesmo para o mesmo i. */
const rand = (i: number, salt: number) => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

function Fall({ fall }: { fall: NonNullable<Season["fall"]> }) {
  const count = 22;
  return (
    <div className="season-fall" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const size = fall.shape === "floco" ? 3.5 + rand(i, 1) * 5 : 6 + rand(i, 1) * 4;
        return (
          <i
            key={i}
            className={fall.shape === "floco" ? "season-flake" : "season-confetti"}
            style={
              {
                left: `${rand(i, 2) * 100}%`,
                width: size,
                height: fall.shape === "floco" ? size : size * 0.45,
                background: fall.colors[i % fall.colors.length],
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

/** Cordão de luzinhas pendurado embaixo da barra do topo. */
export function SeasonLights() {
  const bulbs = 14;
  // Curvinhas do fio: uma por lâmpada, a lâmpada fica pendurada no ponto mais baixo.
  const wire = Array.from({ length: bulbs }, (_, i) => `Q${(i + 0.5) * 10} 9 ${(i + 1) * 10} 1`).join(" ");
  return (
    <>
      {SEASONS.filter((s) => s.lights).map((s) => (
        <div key={s.id} data-season-only={s.id}>
          <div className="season-lights" aria-hidden="true">
            <svg viewBox={`0 0 ${bulbs * 10} 10`} preserveAspectRatio="none" className="absolute inset-x-0 top-0 h-[10px] w-full">
              <path d={`M0 1 ${wire}`} fill="none" stroke="#2f4a3c" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
            </svg>
            {Array.from({ length: bulbs }, (_, i) => (
              <i key={i} className="season-bulb" style={{ left: `${((i + 0.5) / bulbs) * 100}%`, background: s.lights![i % s.lights!.length], color: s.lights![i % s.lights!.length], animationDelay: `${(i % 3) * 0.6}s` }} />
            ))}
          </div>
        </div>
      ))}
    </>
  );
}
