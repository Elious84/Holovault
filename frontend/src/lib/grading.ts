export function premium(base: number | null, price: number | null, cost: number | null) {
  if (!base || base < 0 || !price || price < 0) return null;
  const cents = Math.round(price * 100) - Math.round(base * 100);
  return {
    gross: cents / 100,
    ratio: cents / (base * 100),
    net: cost !== null && Number.isFinite(cost) && cost >= 0 ? (cents - Math.round(cost * 100)) / 100 : null,
  };
}
