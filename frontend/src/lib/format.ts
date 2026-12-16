// Formats français : euros, pourcentages, dates relatives.
const eurFmt = new Map<number, Intl.NumberFormat>();
export function eur(v: number | null | undefined, digits?: number): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const d = digits ?? (Math.abs(v) >= 100 ? 0 : 2);
  let f = eurFmt.get(d);
  if (!f) {
    f = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d });
    eurFmt.set(d, f);
  }
  return f.format(v);
}

export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  const s = (v * 100).toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${v > 0 ? '+' : ''}${s} %`;
}

export const num = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toLocaleString('fr-FR'));

export function trend(v: number | null | undefined): 'up' | 'down' | 'flat' | 'none' {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'none';
  if (v > 0.001) return 'up';
  if (v < -0.001) return 'down';
  return 'flat';
}

export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'jamais';
  const s = (now - Date.parse(iso)) / 1000;
  if (s < 0) return `dans ${Math.ceil(-s / 60)} min`;
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  return `il y a ${d} jour${d > 1 ? 's' : ''}`;
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function date(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' }): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('fr-FR', opts);
}

/** Cote d'une carte, ou pourquoi elle n'en a pas (jamais de prix inventé). */
export function priceLabel(c: { price: { median: number | null } | null; priceCheckedAt: string | null; priceStatus: string | null }): string {
  if (c.price?.median) return eur(c.price.median);
  if (!c.priceCheckedAt) return 'à relever';
  if (c.priceStatus === 'error') return 'relevé en échec';
  return 'aucune annonce';
}
