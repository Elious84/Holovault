// Graphique temporel SVG réutilisable : plusieurs courbes, zones (fourchettes), marqueur « aujourd'hui »,
// info-bulle au survol (souris et tactile), largeur adaptative.
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { extent, cursorPoints, timeAxis, niceTicks, type Pt } from '../../lib/chart';

export interface Series {
  id: string;
  label: string;
  color: string;
  points: Pt[];
  dashed?: boolean;
  area?: boolean;
  dots?: boolean;
}
export interface Band {
  id: string;
  color: string;
  points: { t: number; lo: number; hi: number }[];
  label?: string;
}

interface Props {
  series: Series[];
  bands?: Band[];
  height?: number;
  format: (v: number) => string;
  marker?: { t: number; label: string };
  ariaLabel: string;
  dailyUTC?: boolean;
}

const PAD = { l: 58, r: 14, t: 16, b: 28 };

export function TimeChart({ series, bands = [], height = 260, format, marker, ariaLabel, dailyUTC = false }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hoverT, setHoverT] = useState<number | null>(null);
  const gid = useId().replace(/:/g, '');

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setWidth(Math.max(180, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const geo = useMemo(() => {
    const ts = [...series.flatMap((s) => s.points.map((p) => p.t)), ...bands.flatMap((b) => b.points.map((p) => p.t))];
    const vs = [...series.flatMap((s) => s.points.map((p) => p.v)), ...bands.flatMap((b) => b.points.flatMap((p) => [p.lo, p.hi]))];
    if (!ts.length) return null;
    const tMin = Math.min(...ts);
    const tMax = Math.max(...ts);
    const { t0, t1, dates, hourly } = timeAxis(tMin, tMax, width < 480 ? 3 : 5);
    const [v0, v1] = extent(vs);
    const ticks = niceTicks(v0, v1, 4).filter((v) => v >= v0 && v <= v1);
    const x = (t: number) => PAD.l + ((t - t0) / (t1 - t0 || 1)) * (width - PAD.l - PAD.r);
    const y = (v: number) => height - PAD.b - ((v - v0) / (v1 - v0 || 1)) * (height - PAD.t - PAD.b);
    const span = t1 - t0;
    return { t0, t1, x, y, ticks, dates, span, hourly };
  }, [series, bands, width, height]);

  if (!geo) return null;
  const { x, y } = geo;
  const path = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join('');
  const dateFmt: Intl.DateTimeFormatOptions = geo.span > 300 * 864e5 ? { month: 'short', year: '2-digit' } : { day: '2-digit', month: 'short' };

  // Libellés de dates sans doublon (historique de quelques jours seulement)
  const dateLabels = geo.dates
    .map((t) => ({
      t,
      label:
        geo.hourly && !dailyUTC
          ? new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
          : new Date(t).toLocaleDateString('fr-FR', { ...dateFmt, timeZone: dailyUTC ? 'UTC' : undefined }),
    }))
    .filter((d, i, a) => i === 0 || d.label !== a[i - 1]!.label);

  const onMove = (clientX: number) => {
    const r = wrap.current?.getBoundingClientRect();
    if (!r) return;
    const px = clientX - r.left;
    const t = geo.t0 + ((px - PAD.l) / (width - PAD.l - PAD.r)) * (geo.t1 - geo.t0);
    setHoverT(Math.max(geo.t0, Math.min(geo.t1, t)));
  };
  const hovered = hoverT === null ? [] : cursorPoints(series, hoverT);
  const hx = hovered[0]?.p ? x(hovered[0].p.t) : null;

  return (
    <div ref={wrap} className="relative w-full select-none" onPointerMove={(e) => onMove(e.clientX)} onPointerLeave={() => setHoverT(null)}>
      <svg width={width} height={height} role="img" aria-label={ariaLabel} className="block max-w-full overflow-visible" viewBox={`0 0 ${width} ${height}`}>
        <defs>
          {series
            .filter((s) => s.area)
            .map((s) => (
              <linearGradient key={s.id} id={`${gid}-${s.id}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={s.color} stopOpacity="0.32" />
                <stop offset="1" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            ))}
        </defs>
        {geo.ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={width - PAD.r} y1={y(v)} y2={y(v)} stroke="rgb(255 255 255 / 0.06)" />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="fill-dim font-mono text-[11px]">
              {format(v)}
            </text>
          </g>
        ))}
        {dateLabels.map(({ t, label }, i) => (
          <text
            key={t}
            x={x(t)}
            y={height - 6}
            textAnchor={dateLabels.length === 1 ? 'middle' : i === 0 ? 'start' : i === dateLabels.length - 1 ? 'end' : 'middle'}
            className="fill-dim font-mono text-[11px]"
          >
            {label}
          </text>
        ))}
        {bands.map((b) =>
          b.points.length > 1 ? (
            <path
              key={b.id}
              d={`${b.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t)},${y(p.hi)}`).join('')}${[...b.points]
                .reverse()
                .map((p) => `L${x(p.t)},${y(p.lo)}`)
                .join('')}Z`}
              fill={b.color}
              opacity={0.18}
            />
          ) : null,
        )}
        {marker && marker.t >= geo.t0 && marker.t <= geo.t1 && (
          <g>
            <line x1={x(marker.t)} x2={x(marker.t)} y1={PAD.t} y2={height - PAD.b} stroke="rgb(255 255 255 / 0.25)" strokeDasharray="4 4" />
            <text x={x(marker.t) + 6} y={PAD.t + 10} className="fill-muted text-[11px]">
              {marker.label}
            </text>
          </g>
        )}
        {series.map((s) =>
          s.points.length ? (
            <g key={s.id}>
              {s.area && s.points.length > 1 && (
                <path
                  d={`${path(s.points)}L${x(s.points[s.points.length - 1]!.t)},${height - PAD.b}L${x(s.points[0]!.t)},${height - PAD.b}Z`}
                  fill={`url(#${gid}-${s.id})`}
                />
              )}
              {s.points.length > 1 && (
                <path
                  d={path(s.points)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={s.dashed ? 2 : 2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={s.dashed ? '6 5' : undefined}
                />
              )}
              {(s.dots || s.points.length === 1) &&
                s.points.map((p) => <circle key={p.t} cx={x(p.t)} cy={y(p.v)} r={3.5} fill="#0b0f2c" stroke={s.color} strokeWidth={2} />)}
            </g>
          ) : null,
        )}
        {hx !== null && (
          <g pointerEvents="none">
            <line x1={hx} x2={hx} y1={PAD.t} y2={height - PAD.b} stroke="rgb(255 255 255 / 0.3)" strokeDasharray="3 3" />
            {hovered.map(({ s, p }) => (
              <circle key={s.id} cx={x(p!.t)} cy={y(p!.v)} r={4.5} fill={s.color} stroke="#0b0f2c" strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      {hx !== null && hovered[0]?.p && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-36 rounded-xl border border-line-2 bg-panel-solid/95 px-3 py-2 text-xs shadow-xl"
          style={{ left: Math.min(Math.max(hx + 12, 0), width - 170) }}
        >
          <p className="mb-1 font-bold text-muted">
            {new Date(hovered[0].p.t).toLocaleString('fr-FR', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              ...(dailyUTC ? { timeZone: 'UTC' } : { hour: '2-digit', minute: '2-digit' }),
            })}
          </p>
          {hovered.map(({ s, p }) => (
            <p key={s.id} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <i className="inline-block h-[3px] w-2.5 rounded" style={{ background: s.color }} />
                {s.label}
              </span>
              <b className="tnum font-mono">{format(p!.v)}</b>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean; band?: boolean }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <i
            className="inline-block w-3.5 rounded"
            style={
              i.band
                ? { height: 9, background: i.color, opacity: 0.35 }
                : { height: 3, background: i.dashed ? `repeating-linear-gradient(90deg, ${i.color} 0 4px, transparent 4px 7px)` : i.color }
            }
          />
          {i.label}
        </span>
      ))}
    </div>
  );
}
