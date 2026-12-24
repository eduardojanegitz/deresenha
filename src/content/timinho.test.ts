import { describe, expect, it } from "vitest";
import { ADVERSARIOS, APELIDO_MAX, FRASE_MAX, MAX_ACESSORIOS, PODER_IDS, PODERES } from "./timinho";
import { APELIDOS_SUGERIDOS, EPOCAS_SUGERIDAS, FRASES_SUGERIDAS } from "./timinho-convocacao";
import { TIMINHO_EXEMPLO as B } from "./timinho-exemplo";

/** Assuntos que o jogo nunca sugere: corpo, saúde, dinheiro, traição e sexo. */
const PROIBIDO = /\b(gord\w*|magr\w*|feio|feia|barrig\w*|careca|peso|dieta|doen\w*|atestado|hospital|remédio|bêbad\w*|dinheiro|dívida|salário|pix|r\$|pobre|rico|rica|tra[ií]\w*|corn\w*|amante|ex|sexo|transa\w*|pelad\w*|nude\w*)(?![\p{L}])/iu;

describe("Timinho: conteúdo", () => {
  it("baralho de exemplo: 24 figurinhas, 8 amigos com 3 cada, 4 épocas com 6", () => {
    expect(B.figurinhas).toHaveLength(24);
    expect(new Set(B.figurinhas.map((f) => f.id)).size).toBe(24);
    expect(B.amigos).toHaveLength(8);
    for (const a of B.amigos) expect(B.figurinhas.filter((f) => f.amigo === a.id), a.name).toHaveLength(3);
    for (const e of B.epocas) expect(B.figurinhas.filter((f) => f.epoca === e.id), e.label).toHaveLength(6);
    for (const p of PODER_IDS) expect(B.figurinhas.filter((f) => f.poder === p), p).toHaveLength(3);
  });

  it("textos cabem na carta e não tocam em assunto proibido", () => {
    for (const f of B.figurinhas) {
      expect(f.apelido.length, f.id).toBeLessThanOrEqual(APELIDO_MAX);
      expect(f.frase.length, f.id).toBeLessThanOrEqual(FRASE_MAX);
      expect(f.acessorios.length, f.id).toBeLessThanOrEqual(MAX_ACESSORIOS);
      expect(`${f.apelido} ${f.frase}`, f.id).not.toMatch(PROIBIDO);
    }
    for (const t of [...ADVERSARIOS.flatMap((a) => [a.name, a.provocacao]), ...Object.values(PODERES).map((p) => p.text)]) expect(t).not.toMatch(PROIBIDO);
  });

  it("sugestões da convocação cabem e não tocam em assunto proibido", () => {
    for (const [lista, max] of [[APELIDOS_SUGERIDOS, APELIDO_MAX], [FRASES_SUGERIDAS, FRASE_MAX], [EPOCAS_SUGERIDAS, 28]] as const) {
      expect(new Set<string>(lista).size).toBe(lista.length);
      for (const t of lista) {
        expect(t.length, t).toBeLessThanOrEqual(max);
        expect(t).not.toMatch(PROIBIDO);
      }
    }
  });

  it("sete adversários, cada um mais forte que o anterior", () => {
    expect(ADVERSARIOS.map((a) => a.forca)).toEqual([44, 50, 56, 61, 66, 70, 75]);
    expect(new Set(ADVERSARIOS.map((a) => a.id)).size).toBe(7);
  });
});
