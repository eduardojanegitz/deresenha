import type { Accessory, PieceKind } from "@/engine/core";
import { SEASONS, type SeasonHat } from "./seasons";

export type Mood = "neutral" | "happy" | "wow" | "sus" | "sad" | "sleep" | "sweat" | "broke";

export const PIECES: Record<PieceKind, { name: string; c: string; d: string; t: string; face: [number, number]; role: string; line: string }> = {
  bolota: { name: "Bolota", c: "var(--color-chiclete)", d: "var(--color-chiclete-d)", t: "var(--color-chiclete-t)", face: [32, 30], role: "Recebe a turma. Aparece quando alguém entra e quando a rodada começa.", line: "Chegou mais um! Puxa uma cadeira." },
  tijolo: { name: "Tijolo", c: "var(--color-gema)", d: "var(--color-gema-d)", t: "var(--color-gema-t)", face: [32, 30], role: "O juiz. Segura as notas e os placares. Fala pouco, pisca muito.", line: "Nota 7. Sem direito a recurso." },
  pino: { name: "Pino", c: "var(--color-lilas)", d: "var(--color-lilas-d)", t: "var(--color-lilas-t)", face: [32, 40], role: "Desconfiado. Mora nos segredos: nota secreta, Infiltrado, votos.", line: "Hmm. Alguém aqui tá blefando." },
  meialua: { name: "Meia-Lua", c: "var(--color-ceu)", d: "var(--color-ceu-d)", t: "var(--color-ceu-t)", face: [32, 42], role: "Dramática. Espia antes das revelações e segura o suspense.", line: "Prepara… que lá vem revelação." },
  capsula: { name: "Cápsula", c: "var(--color-menta)", d: "var(--color-menta-d)", t: "var(--color-menta-t)", face: [32, 26], role: "A animada. Estica e pula nos acertos e nas comemorações.", line: "Acertou na mosca! De novo! De novo!" },
  estrela: { name: "Estrela", c: "var(--color-laranja)", d: "var(--color-laranja-d)", t: "var(--color-laranja-t)", face: [32, 36], role: "A exibida. Ama um pódio e não sai da foto do grupo.", line: "Tira foto! Eu fico no meio." },
};

function Shape({ kind }: { kind: PieceKind }) {
  switch (kind) {
    case "bolota":
      return <circle cx="32" cy="30" r="25" strokeWidth={0} />;
    case "tijolo":
      return <rect x="8" y="7" width="48" height="46" rx="15" strokeWidth={0} />;
    case "pino":
      return <path d="M32 10L55 51H9Z" strokeWidth={10} strokeLinejoin="round" />;
    case "meialua":
      return <path d="M7 52A25 25 0 0 1 57 52Z" strokeWidth={8} strokeLinejoin="round" />;
    case "capsula":
      return <rect x="15" y="4" width="34" height="52" rx="17" strokeWidth={0} />;
    case "estrela":
      return <path d="M32 8L39.6 22.5L55.5 25L44.4 37L47 52.5L32 45L17 52.5L19.6 37L8.5 25L24.4 22.5Z" strokeWidth={7} strokeLinejoin="round" />;
  }
}

function Face({ x, y, mood }: { x: number; y: number; mood: Mood }) {
  const eye = (dx: number, h = 10, w = 5) => <rect className="eye" x={x + dx - w / 2} y={y - 4 - h / 2} width={w} height={h} rx={w / 2} strokeWidth={0} />;
  const line = (d: string) => <path d={d} fill="none" strokeWidth={2.8} strokeLinecap="round" />;
  let eyes: React.ReactNode;
  let mouth: React.ReactNode;
  switch (mood) {
    case "happy":
      eyes = line(`M${x - 10} ${y - 3}q3-5 6 0M${x + 4} ${y - 3}q3-5 6 0`);
      mouth = line(`M${x - 6} ${y + 4}q6 7 12 0`);
      break;
    case "wow":
      eyes = (
        <>
          {eye(-7, 12)}
          {eye(7, 12)}
        </>
      );
      mouth = <circle cx={x} cy={y + 8} r={3.4} strokeWidth={0} />;
      break;
    case "sus":
      eyes = (
        <>
          <rect x={x - 9} y={y - 6} width={6} height={4} rx={2} strokeWidth={0} />
          <rect x={x + 5} y={y - 6} width={6} height={4} rx={2} strokeWidth={0} />
        </>
      );
      mouth = line(`M${x - 1} ${y + 6}h7`);
      break;
    case "sad":
      eyes = (
        <>
          {eye(-7)}
          {eye(7)}
        </>
      );
      mouth = line(`M${x - 5} ${y + 9}q5-5 10 0`);
      break;
    case "sweat":
      // Nervosa: olho arregalado para o lado, boca tremida e duas gotas de suor.
      eyes = (
        <>
          {eye(-6, 11)}
          {eye(8, 11)}
          <path d={`M${x - 12} ${y - 13}l6 2.4M${x + 13} ${y - 13}l-6 2.4`} fill="none" strokeWidth={2.4} strokeLinecap="round" />
          <g className="suor" style={{ fill: "#fff", stroke: "var(--color-ceu-d)", strokeWidth: 1.4 }}>
            <path d={`M${x + 20} ${y - 14}q5 6 0 8.500q-5-2.5 0-8.500Z`} />
            <path d={`M${x - 20} ${y - 8}q4 5 0 7q-4-2 0-7Z`} />
          </g>
        </>
      );
      mouth = line(`M${x - 7} ${y + 7}q2.3-3.5 4.7 0t4.7 0t4.7 0`);
      break;
    case "broke":
      // Lisa: os dois bolsos virados do avesso, com um fiapo pendurado.
      eyes = (
        <>
          {eye(-7, 8)}
          {eye(7, 8)}
          <g style={{ fill: "#fff", stroke: "var(--color-tinta)", strokeWidth: 1.7, strokeLinejoin: "round" }}>
            <path d="M15 43q-9-1-13 6q1 6 7 6q7-1 8-7Z" />
            <path d="M49 43q9-1 13 6q-1 6-7 6q-7-1-8-7Z" />
            <path d="M6 55q-2 3 1 5M58 55q2 3-1 5" fill="none" strokeLinecap="round" />
          </g>
        </>
      );
      mouth = line(`M${x - 5} ${y + 9}q5-5 10 0`);
      break;
    case "sleep":
      eyes = line(`M${x - 10} ${y - 3}h6M${x + 4} ${y - 3}h6`);
      mouth = <circle cx={x} cy={y + 6} r={1.9} strokeWidth={0} />;
      break;
    default:
      eyes = (
        <>
          {eye(-7)}
          {eye(7)}
        </>
      );
      mouth = line(`M${x - 4} ${y + 6}h8`);
  }
  return (
    <g style={{ fill: "var(--color-tinta)", stroke: "var(--color-tinta)" }}>
      {eyes}
      {mouth}
    </g>
  );
}

/** Topo de cada forma (y), para chapéu, coroa e laço ficarem em cima da cabeça. */
export const TOP: Record<PieceKind, number> = { bolota: 5, tijolo: 7, pino: 6, meialua: 24, capsula: 4, estrela: 5 };

export const ACCESSORY_NAME: Record<Accessory, string> = { oculos: "Óculos", chapeu: "Chapéu de festa", laco: "Laço", bigode: "Bigode", coroa: "Coroa" };

function Extra({ kind, accessory }: { kind: PieceKind; accessory: Accessory }) {
  const [fx, fy] = PIECES[kind].face;
  const top = TOP[kind];
  const ink = "var(--color-tinta)";
  switch (accessory) {
    case "oculos":
      return (
        <g fill="rgba(255,255,255,.28)" stroke={ink} strokeWidth={2.3}>
          <circle cx={fx - 7.5} cy={fy - 4} r={6.3} />
          <circle cx={fx + 7.5} cy={fy - 4} r={6.3} />
          <path d={`M${fx - 1.4} ${fy - 5}q1.4-1.6 2.8 0`} fill="none" />
        </g>
      );
    case "chapeu":
      return (
        <g transform={`rotate(-14 32 ${top})`}>
          <path d={`M24 ${top + 3}L32 ${top - 16}L40 ${top + 3}Z`} fill="var(--color-chiclete)" stroke={ink} strokeWidth={1.8} strokeLinejoin="round" />
          <path d={`M27.5 ${top - 4}l9 2.5M29.6 ${top - 9.5}l5.2 1.6`} stroke="var(--color-gema)" strokeWidth={2.4} strokeLinecap="round" />
          <circle cx={32} cy={top - 17} r={3} fill="var(--color-gema)" stroke={ink} strokeWidth={1.5} />
        </g>
      );
    case "laco":
      return (
        <g transform={`translate(43 ${top + 3}) rotate(18)`} stroke={ink} strokeWidth={1.6} strokeLinejoin="round" fill="var(--color-chiclete)">
          <path d="M0 0L-9 -6L-9 6Z" />
          <path d="M0 0L9 -6L9 6Z" />
          <circle r={2.8} fill="var(--color-chiclete-d)" />
        </g>
      );
    case "bigode":
      // Bigodão de vilão de novela: duas voltas que sobem nas pontas, logo acima da boca.
      return (
        <path
          d={`M${fx} ${fy + 2.6}c-2.2-2.6-6-3-8.4-1.2-1.6 1.2-2.9 1.4-4.2.4 0.6 3.4 3.6 4.9 6.8 3.9 2.4-.8 4.2-2 5.8-3.1 1.6 1.1 3.4 2.3 5.8 3.1 3.2 1 6.2-.5 6.8-3.9-1.3 1-2.6.8-4.2-.4-2.4-1.8-6.2-1.4-8.4 1.2z`}
          fill="var(--color-tinta)"
          transform={`translate(${fx} ${fy + 3}) scale(1.35) translate(${-fx} ${-(fy + 3)})`}
        />
      );
    case "coroa":
      return <path d={`M21 ${top + 2}V${top - 9}L26.5 ${top - 3.5}L32 ${top - 12}L37.5 ${top - 3.5}L43 ${top - 9}V${top + 2}Z`} fill="var(--color-gema)" stroke={ink} strokeWidth={1.8} strokeLinejoin="round" />;
  }
}

/** Enfeite dos temas do site (o gorro do Natal, o chapéu de palha...), usado quando a peça não tem enfeite próprio. */
function Hat({ kind, hat }: { kind: PieceKind; hat: SeasonHat }) {
  const top = TOP[kind];
  const [fx, fy] = PIECES[kind].face;
  const ink = "var(--color-tinta)";
  const outline = { stroke: ink, strokeWidth: 1.7, strokeLinejoin: "round" } as const;
  switch (hat) {
    case "gorro":
      // Gorro de Papai Noel: ponta caída para o lado, pompom e barra branca.
      return (
        <g transform={`rotate(-8 32 ${top})`} stroke={ink} strokeWidth={1.7} strokeLinejoin="round">
          <path d={`M20.5 ${top + 1}C21 ${top - 13} 33 ${top - 21} 46 ${top - 12}C43.5 ${top - 9.5} 42.5 ${top - 5} 43.5 ${top + 1}Z`} fill="#d93a36" />
          <circle cx={47} cy={top - 12} r={3.6} fill="#fff" />
          <rect x={18.5} y={top - 2} width={27} height={6.5} rx={3.25} fill="#fff" />
        </g>
      );
    case "plumas":
      // Três plumas de escola de samba saindo de uma tiara dourada.
      return (
        <g {...outline}>
          <ellipse cx={22} cy={top - 8} rx={5} ry={10.5} transform={`rotate(-28 22 ${top - 8})`} fill="#6ec1ff" />
          <ellipse cx={42} cy={top - 8} rx={5} ry={10.5} transform={`rotate(28 42 ${top - 8})`} fill="#43c59e" />
          <ellipse cx={32} cy={top - 11} rx={5.5} ry={12.5} fill="#ff6f91" />
          <path d={`M20 ${top + 3}q12-7 24 0l-1.5 4.5q-10.5-6-21 0Z`} fill="#ffc23d" />
          <circle cx={32} cy={top + 1} r={2.4} fill="#e2434b" strokeWidth={1.2} />
        </g>
      );
    case "palha":
      return (
        <g {...outline} transform={`rotate(-6 32 ${top})`}>
          <ellipse cx={32} cy={top + 1.5} rx={21} ry={4.6} fill="#f0c45a" />
          <path d={`M22 ${top + 1}C22 ${top - 14} 42 ${top - 14} 42 ${top + 1}Z`} fill="#f0c45a" />
          <path d={`M22.3 ${top - 2.5}H41.7L42 ${top + 1}H22Z`} fill="#e2434b" strokeWidth={1.2} />
          <path d={`M11.5 ${top + 2}l-3 2.5M52.5 ${top + 2}l3 2`} fill="none" />
        </g>
      );
    case "bruxa":
      return (
        <g {...outline} transform={`rotate(-7 32 ${top})`}>
          <ellipse cx={32} cy={top + 1.5} rx={20} ry={4.2} fill="#5b3a94" />
          <path d={`M22 ${top + 1}L31 ${top - 17}L41 ${top - 20}L37.5 ${top - 13.5}L42 ${top + 1}Z`} fill="#5b3a94" />
          <path d={`M23.3 ${top - 3}H41L42 ${top + 1}H22Z`} fill="#ff8a3d" strokeWidth={1.2} />
        </g>
      );
    case "antenas":
      return (
        <g {...outline}>
          <path d={`M26 ${top + 3}Q25 ${top - 5} 20 ${top - 10}M38 ${top + 3}Q39 ${top - 5} 44 ${top - 10}`} fill="none" strokeWidth={2.2} strokeLinecap="round" />
          <circle cx={19.5} cy={top - 12} r={4.4} fill="#ff4fa3" />
          <circle cx={44.5} cy={top - 12} r={4.4} fill="#35d6ff" />
        </g>
      );
    case "escuros":
      return (
        <g {...outline} fill="#1d2b33">
          <path d={`M${fx - 14.5} ${fy - 9}H${fx - 1.5}V${fy - 4.5}Q${fx - 2} ${fy + 1.5} ${fx - 8} ${fy + 1.5}T${fx - 14.5} ${fy - 4.5}Z`} />
          <path d={`M${fx + 14.5} ${fy - 9}H${fx + 1.5}V${fy - 4.5}Q${fx + 2} ${fy + 1.5} ${fx + 8} ${fy + 1.5}T${fx + 14.5} ${fy - 4.5}Z`} />
          <path d={`M${fx - 2} ${fy - 8}h4`} />
          <path d={`M${fx - 11.5} ${fy - 3}l3.5-4M${fx + 4.5} ${fy - 3}l3.5-4`} stroke="#fff" strokeOpacity={0.6} strokeLinecap="round" fill="none" />
        </g>
      );
    case "bone":
      return (
        <g {...outline} transform={`rotate(-6 32 ${top})`}>
          <path d={`M40 ${top + 2}q13-2 17 3.5-8 2-17 .5Z`} fill="#0a7a3c" />
          <path d={`M19.5 ${top + 4.5}C18.5 ${top - 12} 45 ${top - 12} 44 ${top + 4.5}Q32 ${top + 1} 19.5 ${top + 4.5}Z`} fill="#ffd23d" />
          <circle cx={31.8} cy={top - 8} r={1.9} fill="#0a7a3c" strokeWidth={1.2} />
        </g>
      );
    case "capacete": {
      // Bolha de vidro de astronauta em volta da cabeça inteira, com antena.
      const cy = kind === "meialua" ? 36 : 29;
      return (
        <g {...outline}>
          <path d={`M46 ${cy - 26}l4-9`} strokeWidth={2} strokeLinecap="round" />
          <circle cx={50.5} cy={cy - 36} r={2.8} fill="#ff6f91" strokeWidth={1.4} />
          <circle cx={32} cy={cy} r={33} fill="#6ec1ff" fillOpacity={0.16} />
          <path d={`M8.5 ${cy - 6}A25 25 0 0 1 20 ${cy - 21.5}`} fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" />
        </g>
      );
    }
  }
}

/** Óculos escuros e bigode de quem não quer ser reconhecido no pregão. */
function Mask({ kind }: { kind: PieceKind }) {
  return (
    <>
      <Hat kind={kind} hat="escuros" />
      <Extra kind={kind} accessory="bigode" />
    </>
  );
}
/** Só o disfarce, para ele poder cair do rosto. */
export function Disguise({ kind }: { kind: PieceKind }) {
  return (
    <svg className="block size-full overflow-visible" viewBox="0 0 64 64" aria-hidden="true">
      <Mask kind={kind} />
    </svg>
  );
}

/** Uma peça: forma sólida com espessura colorida e um rosto. Puramente decorativa. */
export function Piece({
  kind,
  mood = "neutral",
  size = 64,
  alive = false,
  className = "",
  blinkDelay,
  accessory = null,
  hat,
  disguised = false,
}: {
  kind: PieceKind;
  mood?: Mood;
  size?: number;
  alive?: boolean;
  className?: string;
  blinkDelay?: number;
  accessory?: Accessory | null;
  /** Enfeite de um tema específico, sem depender do tema ligado (nulo: nenhum enfeite). */
  hat?: SeasonHat | null;
  /** Escondida atrás de óculos escuros e bigode: some o enfeite que entregaria quem é. */
  disguised?: boolean;
}) {
  const p = PIECES[kind];
  return (
    <svg
      className={`piece block overflow-visible ${alive ? "alive" : ""} ${className}`}
      style={alive ? ({ "--bd": `${blinkDelay ?? (kind.length % 5) * 0.9}s` } as React.CSSProperties) : undefined}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
    >
      <g style={{ fill: p.d, stroke: p.d }} transform="translate(0 4)">
        <Shape kind={kind} />
      </g>
      <g style={{ fill: p.c, stroke: p.c }}>
        <Shape kind={kind} />
      </g>
      <Face x={p.face[0]} y={p.face[1]} mood={mood} />
      {disguised && <Mask kind={kind} />}
      {disguised ? (
        SEASONS.filter((s) => s.hat && s.hat !== "escuros").map((s) => (
          <g key={s.id} data-season-only={s.id}>
            <Hat kind={kind} hat={s.hat!} />
          </g>
        ))
      ) : accessory ? (
        <Extra kind={kind} accessory={accessory} />
      ) : hat !== undefined ? (
        hat && <Hat kind={kind} hat={hat} />
      ) : (
        SEASONS.filter((s) => s.hat).map((s) => (
          <g key={s.id} data-season-only={s.id}>
            <Hat kind={kind} hat={s.hat!} />
          </g>
        ))
      )}
    </svg>
  );
}
