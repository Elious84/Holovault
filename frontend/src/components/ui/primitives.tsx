// Composants d'interface réutilisables : boutons, panneaux, variations, signaux, score, états vides/erreurs.
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Signal } from '../../api/types';
import { ApiError } from '../../api/client';
import { pct, trend } from '../../lib/format';
import { SIGNALS } from '../../lib/labels';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export { cx };

type BtnVariant = 'primary' | 'ghost' | 'danger' | 'quiet';
export function Button({ variant = 'ghost', size = 'md', className, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' }) {
  return (
    <button
      {...p}
      className={cx(
        'inline-flex items-center justify-center gap-2 font-bold transition duration-200 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50',
        size === 'sm' ? 'rounded-xl px-3 py-2 text-[13px]' : 'rounded-2xl px-5 py-3 text-[15px]',
        variant === 'primary' && 'bg-volt text-[#1a1300] shadow-[0_10px_30px_-8px_rgb(255_210_63/0.75),inset_0_-3px_0_rgb(0_0_0/0.15)] hover:-translate-y-0.5',
        variant === 'ghost' && 'border border-line-2 bg-white/5 hover:bg-white/10',
        variant === 'danger' && 'border border-ball/50 bg-ball/15 text-[#ffb3ba] hover:bg-ball/25',
        variant === 'quiet' && 'text-muted hover:bg-white/5 hover:text-ink',
        className,
      )}
    />
  );
}

export function Panel({ className, children, as: As = 'section' }: { className?: string; children: ReactNode; as?: 'section' | 'div' | 'article' }) {
  return <As className={cx('panel p-5', className)}>{children}</As>;
}

export function SectionHeader({ icon, title, sub, action }: { icon?: string; title: ReactNode; sub?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="flex items-center gap-3 font-display text-[clamp(22px,2.3vw,30px)] tracking-wide">
          {icon && <span className="grid size-9 place-items-center rounded-xl border border-line bg-white/5 text-lg">{icon}</span>}
          {title}
        </h2>
        {sub && <p className="mt-1 text-[15px] text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-line bg-white/5 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cx('rounded-lg px-3 py-1.5 text-[13px] font-bold transition', value === o.id ? 'bg-volt text-[#1a1300]' : 'text-muted hover:text-ink')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Variation en %, verte si hausse, rouge si baisse, « — » si inconnue. */
export function Change({ value, className, title }: { value: number | null | undefined; className?: string; title?: string }) {
  const t = trend(value);
  return (
    <span
      title={title ?? (t === 'none' ? 'Historique insuffisant' : undefined)}
      className={cx('tnum inline-flex items-center gap-1 font-mono text-[13px] font-bold', t === 'up' && 'text-up', t === 'down' && 'text-down', (t === 'flat' || t === 'none') && 'text-dim', className)}
    >
      {t === 'up' && <span aria-hidden>▲</span>}
      {t === 'down' && <span aria-hidden>▼</span>}
      {pct(value)}
    </span>
  );
}

export function SignalChip({ signal }: { signal: Signal }) {
  const s = SIGNALS[signal];
  return (
    <span
      title={s.hint}
      style={{ ['--c' as string]: s.color }}
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[color-mix(in_oklab,var(--c)_35%,transparent)] bg-[color-mix(in_oklab,var(--c)_14%,transparent)] px-2.5 py-1 text-xs font-extrabold text-[var(--c)]"
    >
      <span className="size-1.5 rounded-full bg-[var(--c)] shadow-[0_0_8px_var(--c)]" />
      {s.label}
    </span>
  );
}

export function ScoreRing({ score, signal, size = 'md' }: { score: number | null; signal: Signal; size?: 'md' | 'lg' }) {
  const c = SIGNALS[signal].color;
  const v = score ?? 0;
  const lg = size === 'lg';
  return (
    <div
      aria-label={score === null ? 'Pas de score' : `Score ${score} sur 100`}
      className={cx('grid shrink-0 place-items-center rounded-full shadow-[0_8px_20px_-6px_rgb(0_0_0/0.9)]', lg ? 'size-28' : 'size-12')}
      style={{ background: `conic-gradient(${c} ${v}%, rgb(255 255 255 / 0.1) 0)` }}
    >
      <b className={cx('grid place-items-center rounded-full bg-[#0d1236] font-display font-normal leading-none', lg ? 'size-[92px] text-[40px]' : 'size-10 text-lg')} style={{ color: c }}>
        {score ?? '—'}
        {lg && <small className="mt-0.5 font-sans text-[11px] font-semibold tracking-wide text-muted">/ 100</small>}
      </b>
    </div>
  );
}

export function StatTile({ label, value, sub, accent = 'var(--color-volt)', loading }: { label: string; value: ReactNode; sub?: ReactNode; accent?: string; loading?: boolean }) {
  return (
    <div className="panel relative overflow-hidden px-5 py-4">
      <span className="pointer-events-none absolute -right-5 -bottom-10 size-28 rounded-full opacity-10" style={{ background: accent }} />
      <p className="text-[13px] font-semibold tracking-wider text-muted uppercase">{label}</p>
      {loading ? <div className="skeleton mt-2 h-9 w-32 rounded-lg" /> : <p className="tnum mt-1.5 font-display text-[30px] tracking-wide">{value}</p>}
      {sub && <div className="mt-0.5 text-sm font-semibold">{sub}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton rounded-xl', className)} />;
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-label="Chargement" className={cx('pokeball inline-block size-4 animate-[spin-slow_1s_linear_infinite]', className)} />;
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="animate-rise px-5 py-14 text-center text-muted">
      <div className="pokeball mx-auto size-16 opacity-60" />
      <h3 className="mt-5 mb-1.5 font-display text-2xl tracking-wide text-ink">{title}</h3>
      {children && <div className="mx-auto max-w-xl leading-relaxed">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, retry }: { error: unknown; retry?: () => void }) {
  const msg = error instanceof ApiError ? error.message : 'Une erreur inattendue est survenue.';
  return (
    <div role="alert" className="panel flex flex-wrap items-center gap-4 border-ball/40 px-5 py-4">
      <span className="text-2xl" aria-hidden>
        ⚠️
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">Impossible de charger ces données</p>
        <p className="text-sm text-muted">{msg}</p>
      </div>
      {retry && (
        <Button size="sm" onClick={retry}>
          Réessayer
        </Button>
      )}
    </div>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <span className="text-[12px] font-bold tracking-wider text-muted uppercase">{label}</span>
      {children}
      {error ? <span className="text-[13px] text-down">{error}</span> : hint ? <span className="text-[12px] text-dim">{hint}</span> : null}
    </label>
  );
}

export const inputCls =
  'h-11 w-full rounded-xl border border-line-2 bg-black/25 px-3 text-[15px] text-ink outline-none transition placeholder:text-dim focus:border-volt';
