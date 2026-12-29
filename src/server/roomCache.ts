/**
 * Última versão de cada sala que esta instância viu. O estado pesa de 5 a dezenas de KB e o banco
 * cobra por tráfego: com a cópia aqui, ele só responde "a versão ainda é essa" e não manda o estado.
 * Quem diz qual é a versão atual é sempre o banco, então a cópia nunca vale por engano.
 */
interface Copy {
  id: string;
  version: number;
  /** Em texto: cada pedido recebe o seu objeto, e mexer nele não estraga a cópia. */
  json: string;
  at: number;
}

export function createRoomCache<S>(max = 60, maxAgeMs = 10 * 60_000) {
  const copies = new Map<string, Copy>();
  return {
    get(code: string, now = Date.now()): { id: string; version: number; state: S } | null {
      const c = copies.get(code);
      return c && now - c.at < maxAgeMs ? { id: c.id, version: c.version, state: JSON.parse(c.json) as S } : null;
    },
    put(code: string, id: string, version: number, state: S, now = Date.now()) {
      const old = copies.get(code);
      // Respostas fora de ordem: a mais nova fica.
      if (old && old.id === id && old.version > version) return;
      copies.delete(code);
      copies.set(code, { id, version, json: JSON.stringify(state), at: now });
      for (const [k, c] of copies) if (copies.size > max || now - c.at >= maxAgeMs) copies.delete(k);
    },
  };
}
