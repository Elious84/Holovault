// Explorer : recherche avancée et filtres (conservés dans l'URL, partageables).
import { useMemo } from 'react';
import { updateFilter, validateBudget } from '../lib/filters';
import { useSearchParams } from 'react-router-dom';
import { useExplorer, useMeta, type CardFilters } from '../api/queries';
import type { Signal } from '../api/types';
import { CardTile } from '../components/cards/CardTile';
import { Button, EmptyState, ErrorState, SectionHeader, Skeleton, Spinner } from '../components/ui/primitives';
import { cx } from '../components/ui/cx';
import { num } from '../lib/format';
import { SIGNALS, TYPE_ICON } from '../lib/labels';

const PAGE = 48;
const SORTS = [
  ['score', 'Meilleur score'],
  ['change7d', 'Plus fortes hausses (7 j)'],
  ['change7dAsc', 'Plus fortes baisses (7 j)'],
  ['change30d', 'Plus fortes hausses (30 j)'],
  ['change30dAsc', 'Plus fortes baisses (30 j)'],
  ['price', 'Prix décroissant'],
  ['priceAsc', 'Prix croissant'],
  ['offers', "Nombre d'annonces"],
  ['newest', 'Extensions récentes'],
  ['name', 'Nom (A → Z)'],
  ['checked', 'Dernier relevé'],
] as const;

const selectCls =
  'h-11 w-full min-w-0 rounded-xl md:w-auto border border-line bg-white/5 px-3 text-sm text-ink outline-none transition focus:border-volt [&>option]:bg-panel-solid';

export default function Explore() {
  const [params, setParams] = useSearchParams();
  const meta = useMeta();
  const error = validateBudget(params);
  const filters: CardFilters = useMemo(
    () => ({
      q: params.get('q') ?? undefined,
      rarity: params.get('rarity') ?? undefined,
      set: params.get('set') ?? undefined,
      type: params.get('type') ?? undefined,
      signal: params.get('signal') ?? undefined,
      min: params.get('min') ? Number(params.get('min')) : undefined,
      max: params.get('max') ? Number(params.get('max')) : undefined,
      priced: (params.get('priced') as '0' | '1' | null) ?? undefined,
      sort: params.get('sort') ?? 'score',
      limit: PAGE,
    }),
    [params],
  );
  const cards = useExplorer(filters, !error);
  const set = (key: string, value: string | null) => setParams((current) => updateFilter(current, key, value), { replace: true });
  const signals = new Set((params.get('signal') ?? '').split(',').filter(Boolean));
  const toggleSignal = (s: Signal) => {
    const next = new Set(signals);
    if (s === 'unpriced' && !signals.has(s)) next.clear();
    if (s !== 'unpriced') next.delete('unpriced');
    if (next.has(s)) next.delete(s);
    else next.add(s);
    set('signal', [...next].join(',') || null);
  };
  const activeCount = ['q', 'rarity', 'set', 'type', 'signal', 'min', 'max', 'priced'].filter((k) => params.get(k)).length;

  return (
    <div className="animate-rise">
      <SectionHeader icon="🧭" title="Explorer le marché" sub="Toutes les cartes françaises suivies, avec leur cote eBay.fr et leur score." />

      <div className="panel z-20 mb-5 md:sticky md:top-[70px] grid gap-3 bg-[rgb(15_20_55/0.88)] p-3 backdrop-blur-xl">
        <div className="grid grid-cols-2 gap-2.5 md:flex md:flex-wrap">
          <label className="col-span-2 flex h-11 min-w-0 flex-1 md:min-w-[220px] items-center gap-2 rounded-xl border border-line bg-white/5 px-3 focus-within:border-volt">
            <span aria-hidden>🔍</span>
            <input
              value={params.get('q') ?? ''}
              maxLength={80}
              onChange={(e) => set('q', e.target.value)}
              placeholder="Nom, extension, illustrateur, numéro…"
              className="w-full bg-transparent text-sm outline-none placeholder:text-dim"
              aria-label="Recherche"
            />
          </label>
          <select aria-label="Rareté" className={selectCls} value={params.get('rarity') ?? ''} onChange={(e) => set('rarity', e.target.value || null)}>
            <option value="">Toutes raretés</option>
            {meta.data?.rarities.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <select
            aria-label="Extension"
            className={cx(selectCls, 'md:max-w-[230px]')}
            value={params.get('set') ?? ''}
            onChange={(e) => set('set', e.target.value || null)}
          >
            <option value="">Toutes les extensions</option>
            {meta.data?.sets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.cards})
              </option>
            ))}
          </select>
          <select aria-label="Type" className={selectCls} value={params.get('type') ?? ''} onChange={(e) => set('type', e.target.value || null)}>
            <option value="">Tous types</option>
            {meta.data?.types.map((t) => (
              <option key={t} value={t}>
                {TYPE_ICON[t] ?? ''} {t}
              </option>
            ))}
          </select>
          <div className="flex h-11 min-w-0 items-center gap-1.5 rounded-xl border border-line bg-white/5 px-3 text-sm focus-within:border-volt">
            <span className="text-muted">€</span>
            <input
              type="number"
              min={0}
              aria-label="Prix minimum"
              placeholder="min"
              step="0.01"
              value={params.get('min') ?? ''}
              onChange={(e) => set('min', e.target.value || null)}
              className="w-full min-w-0 [appearance:textfield] md:w-16 [&::-webkit-inner-spin-button]:appearance-none bg-transparent outline-none placeholder:text-dim"
            />
            <span className="text-dim">–</span>
            <input
              type="number"
              min={0}
              aria-label="Prix maximum"
              placeholder="max"
              step="0.01"
              value={params.get('max') ?? ''}
              onChange={(e) => set('max', e.target.value || null)}
              className="w-full min-w-0 [appearance:textfield] md:w-16 [&::-webkit-inner-spin-button]:appearance-none bg-transparent outline-none placeholder:text-dim"
            />
          </div>
          <select
            aria-label="Tri"
            className={selectCls}
            value={params.get('sort') ?? 'score'}
            onChange={(e) => set('sort', e.target.value === 'score' ? null : e.target.value)}
          >
            {SORTS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(SIGNALS) as Signal[]).map((s) => (
            <button
              key={s}
              onClick={() => toggleSignal(s)}
              aria-pressed={signals.has(s)}
              style={{ ['--c' as string]: SIGNALS[s].color }}
              className={cx(
                'rounded-full border px-3 py-1.5 text-[13px] font-bold transition',
                signals.has(s) ? 'border-transparent bg-[var(--c)] text-night' : 'border-line bg-white/5 text-muted hover:text-ink',
              )}
            >
              {SIGNALS[s].label}
            </button>
          ))}
          <label className="ml-1 flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-muted">
            <input
              type="checkbox"
              className="accent-[var(--color-volt)]"
              checked={params.get('priced') === '1'}
              onChange={(e) => set('priced', e.target.checked ? '1' : null)}
            />
            Seulement les cartes cotées
          </label>
          {activeCount > 0 && (
            <Button
              size="sm"
              variant="quiet"
              className="ml-auto"
              onClick={() => {
                setParams(new URLSearchParams(), { replace: true });
              }}
            >
              Effacer les filtres ({activeCount})
            </Button>
          )}
        </div>
      </div>

      {meta.isError && <ErrorState error={meta.error} retry={() => meta.refetch()} />}
      {error ? (
        <p role="alert" className="text-ember">
          {error}
        </p>
      ) : cards.isFetchNextPageError ? (
        <ErrorState error={cards.error} retry={() => cards.fetchNextPage()} />
      ) : cards.isError ? (
        <ErrorState error={cards.error} retry={() => cards.refetch()} />
      ) : !cards.data ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-4 md:grid-cols-[repeat(auto-fill,minmax(205px,1fr))]">
          {Array.from({ length: 12 }, (_, i) => (
            <Skeleton key={i} className="aspect-[63/110]" />
          ))}
        </div>
      ) : (
        <>
          <p className="mb-3.5 flex items-center gap-2 text-sm text-muted">
            {num(cards.data.total)} carte{cards.data.total > 1 ? 's' : ''}
            {cards.isFetching && <Spinner />}
          </p>
          {cards.data.total === 0 ? (
            <EmptyState title="Aucune carte ne correspond">
              Élargis les filtres, ou utilise la recherche globale (touche /) pour trouver n'importe quelle carte en français.
            </EmptyState>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-4 md:grid-cols-[repeat(auto-fill,minmax(205px,1fr))] md:gap-5">
              {cards.data.items.map((c, i) => (
                <CardTile key={c.id} card={c} index={i % PAGE} metric={filters.sort?.startsWith('change30d') ? 'change30d' : 'change7d'} />
              ))}
            </div>
          )}
          {cards.hasNextPage && (
            <div className="mt-8 flex justify-center">
              <Button onClick={() => cards.fetchNextPage()} disabled={cards.isFetching}>
                {cards.isFetching ? <Spinner /> : null} Afficher plus de cartes
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
