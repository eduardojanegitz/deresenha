import Link from "next/link";
import { Gangorra } from "@/games/bolsa/Gangorra";

const RIDERS = [
  { n: 1, side: "vai" as const, piece: "bolota" as const, amount: 200, real: null },
  { n: 2, side: "vai" as const, piece: "capsula" as const, amount: 80, real: null },
  { n: 3, side: "nao" as const, piece: "tijolo" as const, amount: 50, real: null },
];

/** Na página inicial: o jogo que continua depois que cada um vai para casa. */
export function TurmaBand() {
  return (
    <section className="grid min-w-0 items-center gap-6 lg:grid-cols-2 lg:gap-16" aria-labelledby="turma">
      <div data-tone="noite" className="min-w-0 overflow-hidden rounded-[28px] bg-[var(--color-noite-2)] px-5 pt-6 pb-5 text-[var(--fg)] lg:order-2" aria-hidden="true">
        <p className="font-display text-center text-[21px] leading-tight font-black text-balance">“Caio vai furar o próximo rolê?”</p>
        <div className="mx-auto mt-4 max-w-[330px]">
          <Gangorra chance={71} riders={RIDERS} label={false} still />
        </div>
      </div>
      <div className="grid content-start gap-4">
        <h2 id="turma" className="max-w-[18ch] text-[clamp(28px,7vw,42px)] font-black">
          Bolsa da Turma, para os dias sem rolê
        </h2>
        <p className="max-w-[46ch] text-[17px] text-[var(--fg-2)]">A turma aposta resenhas, um dinheiro de mentira, no que cada um vai aprontar na semana. Todo mês sai um campeão.</p>
        <Link href="/turma" className="btn btn-gema sm:w-auto sm:justify-self-start sm:px-10">
          Abrir a Bolsa da Turma
        </Link>
      </div>
    </section>
  );
}
