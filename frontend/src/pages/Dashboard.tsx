// Tableau de bord du marché français : indicateurs, indice historique, mouvements, cartes les plus suivies.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMarketIndex, useOverview, useStatus } from '../api/queries';
import type { Period } from '../api/types';
import { Opportunities } from './Opportunities';
import { CardLine } from '../components/cards/CardTile';
import { Legend, TimeChart } from '../components/charts/TimeChart';
import { Change, EmptyState, ErrorState, Panel, SectionHeader, Segmented, Skeleton, StatTile } from '../components/ui/primitives';
import { ago, dateTime, eur, num, pct } from '../lib/format';
import { PERIODS } from '../lib/labels';

function SetupBanner() {
  const status = useStatus();
  const s = status.data;
  if (!s) return null;
  if (!s.ebay.configured)
    return (
      <div className="panel mb-6 flex flex-wrap items-center gap-4 border-ember/40 bg-ember/10 px-5 py-4">
        <span className="text-2xl" aria-hidden>
          🔑
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold">Les prix du marché français ne sont pas encore relevés</p>
          <p className="text-sm text-muted">
            HoloVault relève les prix sur eBay.fr avec l'API officielle d'eBay. Ajoute tes clés gratuites dans <code className="text-ink">backend/.env</code> : le
            premier relevé démarre dans les 5 minutes. Aucun prix n'est affiché d'ici là, rien n'est inventé.
          </p>
        </div>
        <Link to="/sources" className="text-sm font-bold text-volt hover:underline">
          Comment faire →
        </Link>
      </div>
    );
  return null;
}

export default function Dashboard() {
  const [movers, setMovers] = useState<'24h' | '7d' | '30d'>('7d');
  const [period, setPeriod] = useState<Period>('90d');
  const ov = useOverview(movers);
  const idx = useMarketIndex(period);
  const d = ov.data;

  if (ov.isError) return <ErrorState error={ov.error} retry={() => ov.refetch()} />;

  const ch = d?.indicators.change;
  const idxPts = (idx.data?.points ?? []).map((p) => ({ t: Date.parse(p.day), v: p.index_value }));
  const start = idxPts[0],
    end = idxPts.at(-1);
  const dayLabel = (t: number) => new Date(t).toLocaleDateString('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  const valuePts = (idx.data?.points ?? []).map((p) => ({ t: Date.parse(p.day), v: p.total_value }));

  return (
    <div className="animate-rise">
      <section className="relative mb-7 overflow-hidden rounded-[30px] border border-line bg-[linear-gradient(135deg,rgb(79_140_255/0.16),rgb(167_123_255/0.1)_40%,rgb(255_210_63/0.08))] px-6 py-8 md:px-10">
        <span className="pokeball pointer-events-none absolute -top-36 -right-36 size-[460px] animate-[spin-slow_60s_linear_infinite] opacity-[0.07]" aria-hidden />
        <span className="inline-flex items-center gap-2 rounded-full border border-volt/25 bg-volt/10 px-3 py-1.5 text-[13px] font-bold tracking-wider text-volt uppercase">
          <i className="size-1.5 animate-[pulse-dot_1.8s_infinite] rounded-full bg-up shadow-[0_0_10px_var(--color-up)]" />
          Marché français · {d?.lastPriceAt ? `relevé ${ago(d.lastPriceAt)}` : 'en attente du premier relevé'}
        </span>
        <h1 className="mt-4 max-w-3xl font-display text-[clamp(34px,4.6vw,58px)] leading-[1.03] tracking-wide">
          Le marché des cartes Pokémon <em className="bg-gradient-to-r from-volt via-ember to-ball bg-clip-text text-transparent not-italic">en français</em>, en
          direct.
        </h1>
        <p className="mt-3 max-w-2xl text-[17px] leading-relaxed text-muted">
          Prix relevés sur les annonces françaises d'eBay.fr, séparés par état (non gradée, quasi neuve, gradée), historisés en base et analysés : indice de marché,
          tendances et prévisions statistiques.
        </p>
        {d && (
          <p className="mt-4 text-sm text-dim">
            {num(d.coverage.priced)} cartes cotées hors quasi neuves sur {num(d.coverage.catalog)} suivies · historique depuis {d.historySince ? dateTime(d.historySince) : '—'}
          </p>
        )}
      </section>

      <SetupBanner />
      <Link className="inline-block text-volt underline py-2" to="/extensions">
        Carte thermique des extensions →
      </Link>
      <Link className="inline-block text-volt underline py-2" to="/resultats">
        Résultats à 30, 60 et 90 jours →
      </Link>
      <div className="mb-4 flex gap-5 text-volt font-semibold">
        <a href="#interessantes">Cartes intéressantes ↓</a>
        <Link to="/bonnes-affaires">Bonnes affaires →</Link>
      </div>

      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <StatTile
          loading={!d}
          label="Valeur du marché suivi"
          value={eur(d?.indicators.totalValue, 2)}
          sub={<span className="text-muted">somme des médianes FR</span>}
        />
        <StatTile
          loading={!d}
          label="Prix moyen"
          value={eur(d?.indicators.averagePrice)}
          sub={<span className="text-muted">médiane : {eur(d?.indicators.medianPrice)}</span>}
          accent="var(--color-sky)"
        />
        <StatTile
          loading={!d}
          label="Indice HoloVault FR"
          value={d?.indicators.indexValue?.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) ?? '—'}
          sub={<span className="text-muted">base 100 au premier relevé</span>}
          accent="var(--color-violet)"
        />
        <StatTile
          loading={!d}
          label="Signaux d'achat"
          value={num((d?.signals.strong ?? 0) + (d?.signals.buy ?? 0))}
          sub={<span className="text-muted">{num(d?.signals.hot ?? 0)} en surchauffe</span>}
          accent="var(--color-up)"
        />
      </div>

      <div className="mt-3.5 grid grid-cols-2 gap-3.5 md:grid-cols-4">
        {(['24h', '7d', '30d', '1y'] as const).map((k) => (
          <div key={k} className="panel flex items-center justify-between px-5 py-3.5">
            <span className="text-sm font-semibold text-muted">Variation {k === '24h' ? '24 h' : k === '7d' ? '7 jours' : k === '30d' ? '30 jours' : '1 an'}</span>
            {d ? (
              <Change value={ch?.[k]} className="text-base" title={ch?.[k] === null ? "Pas encore assez d'historique pour cette période" : undefined} />
            ) : (
              <Skeleton className="h-5 w-16" />
            )}
          </div>
        ))}
      </div>

      <Panel className="mt-7">
        <SectionHeader
          icon="📊"
          title="Évolution du marché"
          sub="Indice chaîné : même panier de cartes d'un jour à l'autre, l'ajout de cartes ne fausse pas la courbe."
          action={<Segmented label="Période" value={period} onChange={setPeriod} options={PERIODS} />}
        />
        {idx.isError ? (
          <ErrorState error={idx.error} retry={() => idx.refetch()} />
        ) : !idx.data ? (
          <Skeleton className="h-64" />
        ) : start && end ? (
          <>
            <div className="mb-4 text-sm space-y-1">
              <strong>
                {idxPts.length} jour{idxPts.length > 1 ? 's' : ''} disponible{idxPts.length > 1 ? 's' : ''} · {dayLabel(start.t)}
                {idxPts.length > 1 ? ' → ' + dayLabel(end.t) : ''}
              </strong>
              <p>
                {idxPts.length > 1
                  ? 'Variation de l’indice sur cet intervalle · ' + pct(end.v / start.v - 1, 3)
                  : 'Le premier point est enregistré. Une deuxième journée permettra de mesurer l’évolution.'}
              </p>
              <p className="text-muted">Un point par jour UTC. Les périodes plus longues que l’historique montrent les mêmes relevés.</p>
            </div>
            <Legend items={[{ label: 'Indice (base 100)', color: '#ffd23f' }]} />
            <TimeChart
              dailyUTC
              ariaLabel="Indice du marché français"
              series={[{ id: 'idx', label: 'Indice', color: '#ffd23f', points: idxPts, area: true, dots: idxPts.length < 30 }]}
              format={(v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 3 })}
            />
            <div className="mt-4">
              <Legend items={[{ label: 'Somme des médianes demandées (€)', color: '#a77bff' }]} />
              <TimeChart
                dailyUTC
                ariaLabel="Valeur totale du marché suivi"
                height={160}
                series={[{ id: 'val', label: 'Valeur', color: '#a77bff', points: valuePts, dots: valuePts.length < 30 }]}
                format={(v) => eur(v, 2)}
              />
            </div>
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-bold text-volt">Détail quotidien</summary>
              <div className="max-h-72 overflow-auto" role="region" tabIndex={0} aria-label="Valeurs quotidiennes">
                <table className="w-full text-right tnum">
                  <thead>
                    <tr>
                      <th className="text-left">Jour UTC</th>
                      <th>Indice</th>
                      <th>Valeur du panier</th>
                      <th>Cartes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...idx.data.points].reverse().map((p) => (
                      <tr key={p.day} className="border-t border-line">
                        <td className="py-2 text-left">{dayLabel(Date.parse(p.day))}</td>
                        <td>{p.index_value.toLocaleString('fr-FR', { minimumFractionDigits: 3 })}</td>
                        <td>{eur(p.total_value, 2)}</td>
                        <td>{p.cards}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : (
          <EmptyState title="Aucun indice sur cette période">Les relevés français alimentent l’indice à chaque cycle de collecte.</EmptyState>
        )}
      </Panel>

      <Opportunities />
      <section className="mt-7">
        <SectionHeader
          icon="🔀"
          title="Mouvements du marché"
          sub="Variation de la médiane française (cartes à 2 € et plus)."
          action={
            <Segmented
              label="Période des mouvements"
              value={movers}
              onChange={setMovers}
              options={[
                { id: '24h', label: '24 h' },
                { id: '7d', label: '7 j' },
                { id: '30d', label: '30 j' },
              ]}
            />
          }
        />
        <div className="grid gap-4 lg:grid-cols-3">
          <MoversPanel title="Plus fortes hausses" icon="🚀" cards={d?.movers.up} metric={movers} loading={!d} />
          <MoversPanel title="Plus fortes baisses" icon="📉" cards={d?.movers.down} metric={movers} loading={!d} />
          <Panel>
            <h3 className="mb-3 flex items-center gap-2.5 text-[17px] font-bold">
              <span aria-hidden>👀</span> Les plus consultées
              <small className="font-normal text-muted">· 30 j sur HoloVault</small>
            </h3>
            {d?.mostViewed.length ? (
              d.mostViewed.map((v) => <CardLine key={v.card.id} card={v.card} valueLabel={`${v.views} vue${v.views > 1 ? 's' : ''}`} />)
            ) : (
              <p className="py-6 text-center text-sm text-muted">Pas encore de consultations.</p>
            )}
          </Panel>
        </div>
      </section>

      <div className="mt-9 grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Panel>
          <h3 className="mb-3 flex items-center gap-2.5 text-[17px] font-bold">
            <span aria-hidden>🛒</span> Les plus proposées en France
          </h3>
          {d?.mostOffered.length ? (
            d.mostOffered.map((c) => <CardLine key={c.id} card={c} valueLabel={`${c.price?.offers} annonces`} />)
          ) : (
            <p className="py-6 text-center text-sm text-muted">Aucune donnée.</p>
          )}
        </Panel>
        <Panel>
          <h3 className="mb-4 flex items-center gap-2.5 text-[17px] font-bold">
            <span aria-hidden>💎</span> Marché par rareté
          </h3>
          {d?.byRarity.length ? (
            <div className="grid gap-2.5">
              {(() => {
                const max = Math.max(...d.byRarity.map((r) => r.averagePrice));
                return d.byRarity.map((r, i) => (
                  <div key={r.rarity} className="grid grid-cols-[minmax(0,170px)_1fr_80px] items-center gap-3 text-sm sm:grid-cols-[minmax(0,200px)_1fr_90px_70px]">
                    <span className="break-words">
                      {r.rarity} <small className="text-muted">({r.cards})</small>
                    </span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-white/5">
                      <i
                        className="block h-full origin-left animate-[rise_1s_var(--ease-spring)_both] rounded-full bg-gradient-to-r from-sky via-violet to-volt"
                        style={{ width: `${(r.averagePrice / max) * 100}%`, animationDelay: `${i * 50}ms` }}
                      />
                    </span>
                    <span className="tnum text-right font-mono">{eur(r.averagePrice)}</span>
                    <span className="hidden text-right sm:block" title="Variation moyenne sur 30 jours">
                      {r.change30d === null ? <span className="text-dim">{pct(null)}</span> : <Change value={r.change30d} />}
                    </span>
                  </div>
                ));
              })()}
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-muted">Aucune donnée.</p>
          )}
        </Panel>
      </div>
    </div>
  );
}

function MoversPanel({
  title,
  icon,
  cards,
  metric,
  loading,
}: {
  title: string;
  icon: string;
  cards?: import('../api/types').CardRow[];
  metric: '24h' | '7d' | '30d';
  loading: boolean;
}) {
  const key = metric === '24h' ? 'change24h' : metric === '7d' ? 'change7d' : 'change30d';
  return (
    <Panel>
      <h3 className="mb-3 flex items-center gap-2.5 text-[17px] font-bold">
        <span aria-hidden>{icon}</span> {title}
      </h3>
      {loading ? (
        <div className="grid gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : cards?.length ? (
        cards.map((c) => <CardLine key={c.id} card={c} value={c.price?.[key]} />)
      ) : (
        <p className="py-6 text-center text-sm text-muted">Pas encore assez d'historique pour mesurer des variations sur cette période.</p>
      )}
    </Panel>
  );
}
