// Explorer : recherche avancée et filtres (conservés dans l'URL, partageables).
import { useMemo, useState } from 'react';
import { updateFilter, validateBudget } from '../lib/filters';
import { Link, useSearchParams } from 'react-router-dom';
import { useExplorer, useMeta, type CardFilters } from '../api/queries';
import type { Signal, Segment, CardRow } from '../api/types';
import { CardTile } from '../components/cards/CardTile';
import { Button, EmptyState, ErrorState, SectionHeader, Skeleton, Spinner } from '../components/ui/primitives';
import { cx } from '../components/ui/cx';
import { num, eur, pct, dateTime } from '../lib/format';
import { SEGMENTS, SIGNALS, TYPE_ICON } from '../lib/labels';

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
  const [setText, findSet] = useState('');
  const selected = (params.get('compare') ?? '').split(',').filter(Boolean).slice(0, 5);
  const table = params.get('view') === 'table';
  const segment = (Object.keys(SEGMENTS).find((k) => k === params.get('segment')) as Segment | undefined) ?? 'raw';
  const fold = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  const extensions = meta.data?.sets.filter((s) => s.id === params.get('set') || fold(s.name + ' ' + s.id).includes(fold(setText.trim())));

  const error = validateBudget(params);
  const filters: CardFilters = useMemo(
    () => ({
      segment,
      confidence: params.has('confidence') ? Number(params.get('confidence')) : undefined,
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
    [params, segment],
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
  function compare(c: CardRow) {
    const included = selected.includes(c.id);
    return (
      <button
        type="button"
        className="rounded-xl border border-line px-3 py-2 text-sm font-bold text-volt disabled:opacity-50 hover:underline"
        disabled={!included && selected.length >= 5}
        aria-label={(included ? 'Retirer ' : 'Comparer ') + c.name + ' ' + c.number}
        aria-pressed={included}
        onClick={() => set('compare', (included ? selected.filter((id) => id !== c.id) : [...selected, c.id]).join(','))}
      >
        {included ? '✓ Sélectionnée' : '+ Comparer'}
      </button>
    );
  }
  const activeCount = ['segment', 'confidence', 'q', 'rarity', 'set', 'type', 'signal', 'min', 'max', 'priced'].filter((k) => params.get(k)).length;

  return (
    <div className="animate-rise">
      <SectionHeader icon="🧭" title="Explorer le marché" sub="Les prix, la confiance et les scores suivent l’état choisi. Coche « Seulement les cartes cotées » pour masquer les cartes sans offre exploitable." />

      <div className="panel z-20 mb-5 md:sticky md:top-[70px] grid gap-3 bg-[rgb(15_20_55/0.88)] p-3 backdrop-blur-xl">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 md:flex md:flex-wrap">
          <select className={selectCls} value={segment} onChange={(e) => set('segment', e.target.value)} aria-label="État et grade">
            {Object.entries(SEGMENTS).map(([k, s]) => (
              <option key={k} value={k}>
                {s.label}
              </option>
            ))}
          </select>
          <select aria-label="Fiabilité de la cote" className={selectCls} value={params.get('confidence') ?? ''} onChange={(e) => set('confidence', e.target.value)}>
            <option value="">Toutes fiabilités</option>
            {[0, 50, 70, 80, 90].map((n) => (
              <option key={n} value={n}>
                {n ? 'Confiance ≥ ' + n + '/100' : 'Confiance connue'}
              </option>
            ))}
          </select>
          <label className="sm:col-span-2 flex h-11 min-w-0 flex-1 md:min-w-[220px] items-center gap-2 rounded-xl border border-line bg-white/5 px-3 focus-within:border-volt">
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
          <div className="flex flex-col gap-1 min-w-0 sm:col-span-2 md:flex-row">
            <input
              className={cx(selectCls, 'md:max-w-52')}
              aria-label="Rechercher une extension"
              placeholder="Chercher une extension"
              type="search"
              value={setText}
              onChange={(e) => findSet(e.target.value)}
            />
            <select
              aria-label="Extension"
              className={cx(selectCls, 'md:max-w-[230px]')}
              value={params.get('set') ?? ''}
              onChange={(e) => set('set', e.target.value || null)}
            >
              <option value="">Toutes les extensions</option>
              {extensions?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.cards})
                </option>
              ))}
            </select>
            {extensions?.length === 0 && <span role="status">Aucune extension trouvée</span>}
          </div>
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
                findSet('');
                const clear = new URLSearchParams();
                if (table) clear.set('view', 'table');
                if (selected.length) clear.set('compare', selected.join(','));
                setParams(clear, { replace: true });
              }}
            >
              Effacer les filtres ({activeCount})
            </Button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap mb-4">
        <Button aria-pressed={!table} onClick={() => set('view', null)}>
          Grille
        </Button>
        <Button aria-pressed={table} onClick={() => set('view', 'table')}>
          Tableau
        </Button>
        {selected.length > 0 && (
          <>
            <Link
              className="rounded-xl bg-volt px-4 py-2 text-black font-bold"
              to={'/comparer?ids=' + selected.map(encodeURIComponent).join(',') + '&segment=' + segment}
            >
              Comparer la sélection ({selected.length}/5)
            </Link>
            <Button variant="quiet" onClick={() => set('compare', null)}>
              Vider la sélection
            </Button>
          </>
        )}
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
          ) : table ? (
            <div className="panel overflow-auto" role="region" tabIndex={0} aria-label="Tableau des cartes">
              <table className="w-full text-sm text-left tnum">
                <caption className="p-3 text-left text-muted">Prix demandés · {SEGMENTS[segment].label}</caption>
                <thead>
                  <tr>
                    {['Carte', 'Rareté', 'Médiane', 'Offres', '7 j', '30 j', 'Confiance', 'Signal', 'Dernier relevé', 'Comparaison'].map((title) => (
                      <th className="p-3" key={title}>
                        {title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cards.data.items.map((c) => (
                    <tr className="border-t border-line [&>td]:p-3" key={c.id}>
                      <td className="min-w-48">
                        <Link className="font-bold underline" to={'/carte/' + encodeURIComponent(c.id) + '?segment=' + segment}>
                          {c.name}
                        </Link>
                        <p>
                          {c.set.name} · {c.number}
                        </p>
                      </td>
                      <td>{c.rarity ?? '—'}</td>
                      <td className="whitespace-nowrap">{c.price?.median ? eur(c.price.median) : 'Sans cote FR'}</td>
                      <td>{c.price?.offers ?? '—'}</td>
                      <td>{pct(c.price?.change7d)}</td>
                      <td>{pct(c.price?.change30d)}</td>
                      <td>{c.price?.confidence ? c.price.confidence.score + '/100' : '—'}</td>
                      <td>{SIGNALS[c.score.signal].label}</td>
                      <td>{dateTime(c.price?.capturedAt ?? c.priceCheckedAt)}</td>
                      <td>{compare(c)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(168px,1fr))] gap-4 md:grid-cols-[repeat(auto-fill,minmax(205px,1fr))] md:gap-5">
              {cards.data.items.map((c, i) => (
                <div key={c.id} className="grid gap-2 grid-rows-[1fr_auto] min-w-0">
                  <CardTile segment={segment} card={c} index={i} metric={filters.sort?.startsWith('change30d') ? 'change30d' : 'change7d'} />
                  {compare(c)}
                </div>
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
