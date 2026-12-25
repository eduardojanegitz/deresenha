/**
 * A conta da Bolsa da Resenha: um formador de mercado (LMSR, b = 3), que sempre aceita aposta,
 * mesmo com pouca gente e ninguém do outro lado. Só matemática: nada de sala, nome ou regra.
 *
 * Cotas e vantagem são inteiros em milésimos, e dinheiro é inteiro. O custo só depende da
 * vantagem de um lado sobre o outro (`d` = cotas do Vai − cotas do Não vai), então é só ela que
 * se guarda. Todo arredondamento é contra quem joga: comprar e vender em seguida nunca dá lucro.
 */
export type Side = "vai" | "nao";
export const other = (side: Side): Side => (side === "vai" ? "nao" : "vai");

const B = 3000;
/** Resenhas por unidade de C/b: 100 por cota × b = 3. */
const SCALE = 300;

/** ln(1 + e^x) sem estourar: é o ln(e^a + e^b) com o maior dos dois posto em evidência. */
const softplus = (x: number) => (x > 0 ? x + Math.log1p(Math.exp(-x)) : Math.log1p(Math.exp(x)));
const lead = (d: number, side: Side) => (side === "vai" ? d : -d);

/** Chance de um lado, de 0 a 100. */
export const chanceOf = (d: number, side: Side = "vai") => 100 / (1 + Math.exp(-lead(d, side) / B));
/** A vantagem depois de `shares` cotas compradas (ou vendidas, se negativo) de um lado. */
export const moved = (d: number, side: Side, shares: number) => d + lead(shares, side);

/** Custo exato de comprar `shares` cotas de um lado. */
export const costOf = (d: number, side: Side, shares: number) => SCALE * (softplus((lead(d, side) + shares) / B) - softplus(lead(d, side) / B));

/** Cotas que `amount` resenhas compram. Solução direta da conta de custo. */
export function buyShares(d: number, side: Side, amount: number): number {
  const from = lead(d, side) / B;
  const t = softplus(from) + amount / SCALE;
  return Math.max(0, Math.floor(B * (t + Math.log(-Math.expm1(-t)) - from)));
}

/** Quanto a pessoa recebe por vender `shares` cotas agora. */
export const sellValue = (d: number, side: Side, shares: number) => Math.max(0, Math.floor(-costOf(d, side, -shares) - 1e-9));

/** Prêmio se o lado acertar: 100 por cota. */
export const prizeOf = (shares: number) => Math.floor(shares / 10);

/** O que a tela mostra antes de apostar. */
export function quote(d: number, side: Side, amount: number) {
  const shares = buyShares(d, side, amount);
  return { shares, prize: prizeOf(shares), chance: chanceOf(moved(d, side, shares), side) };
}
