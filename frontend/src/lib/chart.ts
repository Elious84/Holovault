// Calculs d'échelle des graphiques (sans DOM, testés dans chart.test.ts).
export interface Pt {
  t: number;
  v: number;
}

/** Graduations « rondes » couvrant [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (min === max) {
    const d = Math.abs(min) * 0.1 || 1;
    min -= d;
    max += d;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return ticks;
}

export function extent(values: number[], padRatio = 0.08): [number, number] {
  const v = values.filter(Number.isFinite);
  if (!v.length) return [0, 1];
  let lo = Math.min(...v);
  let hi = Math.max(...v);
  const pad = (hi - lo) * padRatio || Math.abs(hi) * 0.05 || 1;
  lo -= pad;
  hi += pad;
  return [lo, hi];
}

/** Point le plus proche d'un instant donné (recherche dichotomique, points triés). */
export function nearest(points: Pt[], t: number): Pt | undefined {
  if (!points.length) return undefined;
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((points[mid] as Pt).t < t) lo = mid;
    else hi = mid;
  }
  const a = points[lo] as Pt;
  const b = points[hi] as Pt;
  return Math.abs(a.t - t) <= Math.abs(b.t - t) ? a : b;
}

export function timeAxis(start: number, end: number, count: number) {
  const single = start === end;
  const t0 = single ? start - 43200000 : start,
    t1 = single ? end + 43200000 : end;
  return {
    t0,
    t1,
    hourly: !single && end - start <= 86400000,
    dates: single ? [start] : Array.from({ length: count }, (_, i) => start + ((end - start) * i) / (count - 1)),
  };
}
// Positionner le curseur sur le point réel le plus proche, puis limiter les séries à leur domaine.
export function cursorPoints<T extends { points: Pt[] }>(series: T[], t: number) {
  const candidates = series.flatMap((s) => {
    const p = nearest(s.points, t);
    return p ? [{ s, p }] : [];
  });
  const anchor = candidates.reduce<number | undefined>((best, x) => (best === undefined || Math.abs(x.p.t - t) < Math.abs(best - t) ? x.p.t : best), undefined);
  if (anchor === undefined) return [];
  return candidates.filter(({ s, p }) => p.t === anchor && s.points.length);
}
