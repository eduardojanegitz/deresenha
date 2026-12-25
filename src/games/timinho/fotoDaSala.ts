import type { Campanha } from "@/engine/timinho";
import type { BaralhoVista } from "@/engine/timinho-convocacao";
import type { Amigo, Carta, Epoca } from "@/engine/timinho-baralho";

/** Monta o baralho da campanha com o que a sala já mostra para todo mundo no álbum. */
export function fotoDaSala(b: BaralhoVista): Pick<Campanha, "amigos" | "epocas" | "cartas"> {
  const amigos = new Map<string, Amigo>();
  const epocas = new Map<string, Epoca>();
  const cartas = b.cartas.map((c): Carta => {
    const amigo = b.donos[c.id]!;
    amigos.set(amigo, { id: amigo, name: c.nome, piece: c.piece!, cor: c.cor ?? undefined });
    epocas.set(c.epoca, { id: c.epoca, label: c.epoca });
    // Nota e controles já viraram raridade e atributos.
    return { id: c.id, amigo, epoca: c.epoca, apelido: c.apelido, frase: c.frase, poder: c.poder, acessorios: c.acessorios, nota: 0, controles: c.atributos!, raridade: c.raridade!, atributos: c.atributos! };
  });
  return { amigos: [...amigos.values()], epocas: [...epocas.values()], cartas };
}
