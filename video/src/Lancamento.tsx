import { AbsoluteFill, Sequence } from "remotion";
import { z } from "zod";
import { Abertura } from "./cenas/Abertura";
import { Demonstracao } from "./cenas/Demonstracao";
import { Diferenciais } from "./cenas/Diferenciais";
import { Encerramento } from "./cenas/Encerramento";
import { Jornada } from "./cenas/Jornada";
import { Novidades } from "./cenas/Novidades";
import { Prenda } from "./cenas/Prenda";
import { Problema } from "./cenas/Problema";
import { Proposta } from "./cenas/Proposta";
import { TrilhaENarracao } from "./Som";
import { COR, PAR } from "./marca/cores";
import { Varrida } from "./ui/componentes";
import { CENAS, type CenaId } from "./tempo";

export const lancamentoSchema = z.object({
  /** Endereço do site mostrado no fim (vazio = não mostra). */
  url: z.string(),
  chamada: z.string(),
  volumeTrilha: z.number().min(0).max(1),
  volumeVoz: z.number().min(0).max(1),
});
export type LancamentoProps = z.infer<typeof lancamentoSchema>;

export const CENA_COMPONENTE: Record<CenaId, React.FC<{ url?: string; chamada?: string }>> = {
  abertura: Abertura,
  proposta: Proposta,
  problema: Problema,
  demonstracao: Demonstracao,
  jornada: Jornada,
  diferenciais: Diferenciais,
  novidades: Novidades,
  prenda: Prenda,
  encerramento: Encerramento,
};

const VARRIDAS = [
  { em: 720, par: PAR.gema },
  { em: 2640, par: PAR.ceu },
  { em: 3360, par: PAR.chiclete },
  { em: 4080, par: PAR.menta },
  { em: 4800, par: { c: COR.lilas, d: COR.lilasD } },
  { em: 5280, par: PAR.gema },
];

/** O vídeo inteiro: as 9 cenas em sequência (tempos em src/tempo.json) + trilha e narração. */
export function Lancamento({ url, chamada, volumeTrilha, volumeVoz }: LancamentoProps) {
  return (
    <AbsoluteFill style={{ background: "#0b3b2e" }}>
      {CENAS.map((c) => {
        const C = CENA_COMPONENTE[c.id];
        return (
          <Sequence key={c.id} from={c.inicio} durationInFrames={c.duracao} name={c.id}>
            <C url={url} chamada={chamada} />
          </Sequence>
        );
      })}
      {/* Varridas que escondem os cortes entre cenas (o corte fica no meio da varrida). */}
      {VARRIDAS.map((v) => (
        <Varrida key={v.em} inicio={v.em - 15} dur={30} par={v.par} />
      ))}
      <TrilhaENarracao volumeTrilha={volumeTrilha} volumeVoz={volumeVoz} />
    </AbsoluteFill>
  );
}
