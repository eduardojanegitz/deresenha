/**
 * Id de um pedido. `crypto.randomUUID` só existe em https e em localhost; no celular, pelo
 * endereço da rede (http://192.168...), a sala ficaria muda. `getRandomValues` existe sempre.
 */
export function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}
