import { Composition, Folder } from "remotion";
import { CENA_COMPONENTE, Lancamento, lancamentoSchema } from "./Lancamento";
import { CENAS, TOTAL } from "./tempo";

/**
 * "Lancamento" é o vídeo final. Na pasta "Cenas", cada cena também é uma composição própria,
 * para editar e revisar no Remotion Studio sem rodar o vídeo inteiro. Ali tocam só os efeitos
 * da cena: trilha e narração ficam no vídeo final, porque seguem o tempo global.
 */
export function RemotionRoot() {
  return (
    <>
      <Composition
        id="Lancamento"
        component={Lancamento}
        durationInFrames={TOTAL}
        fps={60}
        width={1920}
        height={1080}
        schema={lancamentoSchema}
        defaultProps={{ url: "deresenha.app", chamada: "Chama a turma.", volumeTrilha: 0.62, volumeVoz: 1 }}
      />
      <Folder name="Cenas">
        {CENAS.map((c, i) => (
          <Composition key={c.id} id={`${i + 1}-${c.id}`} component={CENA_COMPONENTE[c.id]} durationInFrames={c.duracao} fps={60} width={1920} height={1080} defaultProps={{ url: "deresenha.app", chamada: "Chama a turma." }} />
        ))}
      </Folder>
    </>
  );
}
