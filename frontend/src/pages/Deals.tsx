import { CardImage } from '../components/cards/CardImage';
import { Radar } from './Radar';
import { opportunity } from '../lib/opportunity';
import { ConfidenceDetails } from '../components/cards/ConfidenceDetails';
import { MarginCalculator } from './MarginCalculator';
import { download } from '../lib/csv';
import { Link, useSearchParams } from 'react-router-dom';
import { useDeals, useMeta } from '../api/queries';
import { Button, SectionHeader, Panel, Skeleton, ErrorState, EmptyState } from '../components/ui/primitives';
import { eur, dateTime, pct } from '../lib/format';
import { SEGMENTS } from '../lib/labels';

export default function Deals() {
  const [params, set] = useSearchParams();
  const meta = useMeta();
  const search = new URLSearchParams(params);
  const rank = search.get('sort') === 'opportunity';
  if (rank) search.delete('sort');
  const query = useDeals(search.toString());
  const items = rank
    ? query.data?.items
        .map((d) => ({ d, score: opportunity(d).score }))
        .sort((a, b) => b.score - a.score)
        .map((x) => x.d)
    : query.data?.items;
  const fields = (key: string) => ({
    className: 'block w-full min-w-0 mt-1 h-11 rounded-xl border border-line bg-panel-solid px-3 text-ink',
    value: params.get(key) ?? '',
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const p = new URLSearchParams(params);
      if (e.target.value) p.set(key, e.target.value);
      else p.delete(key);
      set(p, { replace: true });
    },
  });
  return (
    <div className="space-y-5">
      <SectionHeader
        title="Bonnes affaires"
        action={
          query.data?.items.length ? (
            <Button
              size="sm"
              onClick={() =>
                download('affaires', [
                  [
                    'Carte',
                    'Extension',
                    'État',
                    'Prix EUR',
                    'Port EUR',
                    'Destination FR',
                    'Prix livré EUR',
                    'Médiane EUR',
                    'Remise %',
                    'Autres offres',
                    'Relevé UTC',
                    'Annonce',
                    'Lien eBay',
                  ],
                  ...items!.map((d) => [
                    d.name,
                    d.extension,
                    SEGMENTS[d.segment].label,
                    d.price,
                    d.shipping,
                    d.delivery_zip,
                    d.shipping == null ? null : Math.round((d.price + d.shipping) * 100) / 100,
                    d.median,
                    Number(d.discount.toFixed(2)),
                    d.offers,
                    d.captured_at,
                    d.title,
                    d.url,
                  ]),
                ])
              }
            >
              Exporter en CSV
            </Button>
          ) : undefined
        }
        sub="Prix demandés sur eBay.fr hors port, relevés depuis moins de 6 h. Médiane d’au moins cinq autres offres de même état."
      />
      <Panel>
        {meta.isError ? (
          <ErrorState error={meta.error} retry={() => meta.refetch()} />
        ) : !meta.data ? (
          <Skeleton className="h-16" />
        ) : (
          <div className="grid grid-cols-2 gap-3 text-sm text-muted [&>label]:min-w-0 lg:grid-cols-3 xl:grid-cols-6">
            <label>
              Extension
              <select {...fields('set')}>
                <option value="">Toutes</option>
                {meta.data.sets.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Rareté
              <select {...fields('rarity')}>
                <option value="">Toutes</option>
                {meta.data.rarities.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              État
              <select {...fields('segment')}>
                <option value="">Tous</option>
                {Object.entries(SEGMENTS).map(([id, s]) => (
                  <option key={id} value={id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Max. hors port (€)
              <input {...fields('max')} type="number" min="0" step=".01" placeholder="Illimité" />
            </label>
            <label>
              Remise min. (%)
              <input {...fields('discount')} type="number" min="0" max="100" placeholder="15" />
            </label>
            <label>
              Trier par
              <select {...fields('sort')}>
                <option value="">Remise ↓</option>
                <option value="price">Prix ↑</option>
                <option value="opportunity">Opportunité hors simulation ↓</option>
                <option value="recent">Récentes</option>
              </select>
            </label>
          </div>
        )}
      </Panel>
      <Radar params={params} />
      {params.size > 0 && (
        <Button variant="quiet" onClick={() => set({})}>
          Réinitialiser
        </Button>
      )}
      {query.isError ? (
        <ErrorState error={query.error} retry={() => query.refetch()} />
      ) : !query.data ? (
        <Skeleton className="h-48" />
      ) : !query.data.items.length ? (
        <EmptyState title="Aucune offre admissible">Vérifie les filtres ou attends un nouveau relevé français.</EmptyState>
      ) : (
        <Panel>
          {items!.map((d) => (
            <article key={d.card_id + d.item_id} className="flex flex-wrap items-center gap-4 border-b border-line py-5 last:border-0">
              <Link to={'/carte/' + encodeURIComponent(d.card_id) + '?segment=' + d.segment} className="w-16 shrink-0 sm:w-20" aria-label={'Fiche de ' + d.name}>
                <CardImage image={d.image} name={d.name} tilt={0} />
              </Link>
              <div className="min-w-0 flex-1 basis-40 break-words">
                <Link className="text-lg font-bold hover:underline" to={'/carte/' + encodeURIComponent(d.card_id) + '?segment=' + d.segment}>
                  {d.name} · {d.extension}
                </Link>
                <p className="text-sm text-muted break-words">{d.title}</p>
                <p className="text-xs text-muted">
                  {SEGMENTS[d.segment].label} · {dateTime(d.captured_at)}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {d.verified_at ? 'Prix et disponibilité contrôlés le ' + dateTime(d.verified_at) : 'Repérée en recherche · disponibilité à vérifier'}
                </p>
                <ConfidenceDetails value={d.confidence} />
              </div>
              <div className="tnum">
                <strong className="text-xl">{eur(d.price, 2)}</strong> <span className="text-up">{pct(-d.discount / 100)}</span>
                <div className="text-sm">{d.shipping == null ? 'Port inconnu' : eur(d.price + d.shipping, 2) + ' livré · ' + d.delivery_zip}</div>
                <div className="text-sm text-muted">
                  Médiane {eur(d.median, 2)} · {d.offers} offres
                </div>
              </div>
              <a className="rounded-full bg-volt px-4 py-3 font-bold text-black" href={d.url} target="_blank" rel="noopener noreferrer">
                Voir sur eBay ↗
              </a>
              <MarginCalculator deal={d} />
            </article>
          ))}
        </Panel>
      )}
    </div>
  );
}
