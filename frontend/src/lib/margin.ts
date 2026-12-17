export interface Costs {
  shipping: string;
  buyer: string;
  sale: string;
  rate: string;
  fixed: string;
  pack: string;
  outgoing: string;
  target: string;
}
function cents(text: string) {
  const value = text.trim().replace(',', '.');
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}
export function margin(price: number, fields: Costs) {
  const [ship, buyer, sale, rate, fixed, pack, out, target] = [
    fields.shipping,
    fields.buyer,
    fields.sale,
    fields.rate,
    fields.fixed,
    fields.pack,
    fields.outgoing,
    fields.target,
  ].map(cents);
  const buy = Math.round(price * 100);
  const extras = ship == null || buyer == null ? null : ship + buyer;
  const paid = extras === null ? null : (buy + extras) / 100;
  if (extras === null || !sale || rate == null || rate > 10000 || fixed == null || pack == null || out == null) return { paid, net: null, maximum: null };
  const proceeds = sale - Math.round((sale * rate) / 10000) - fixed - pack - out - extras;
  return { paid, net: (proceeds - buy) / 100, maximum: target == null ? null : (proceeds - target) / 100 };
}
