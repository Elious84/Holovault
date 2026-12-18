import { ConfidenceDetails } from '../components/cards/ConfidenceDetails';
// Fiche détaillée d'une carte : prix FR par état, historique, prévision, score, annonces sources, collection.
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useQuery } from '@tanstack/react-query';
import type { HistoryPoint } from '../api/types';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useCard, useHistory, useMe } from '../api/queries';
import type { CardDetail, Period, Segment } from '../api/types';
import { CardImage } from '../components/cards/CardImage';
import { TypeDots } from '../components/cards/CardTile';
import { WatchButton } from '../components/cards/WatchButton';
import { Legend, TimeChart } from '../components/charts/TimeChart';
import { Change, EmptyState, ErrorState, Panel, ScoreRing, SectionHeader, Segmented, SignalChip, Skeleton } from '../components/ui/primitives';
import { ago, date, dateTime, eur, pct } from '../lib/format';
import { setAsset } from '../lib/images';
import { FACTORS, PERIODS, SEGMENTS } from '../lib/labels';
import { ForecastSection } from './card/ForecastSection';
import { PortfolioEditor } from './card/PortfolioEditor';

export default function CardPage() {
  const { id = '' } = useParams();
  const q = useCard(id);
  const me = useMe();
  const [params, setParams] = useSearchParams();
  const segment = (Object.keys(SEGMENTS).find((k) => k === params.get('segment')) as Segment | undefined) ?? 'raw';
  const setSegment = (s: Segment) => setParams({ segment: s }, { replace: true });
  const qc = useQueryClient();
  const checkedAt = q.data?.card.priceCheckedAt;
  // Premier relevé arrivé : historique et prévision sont rechargés
  useEffect(() => {
    if (checkedAt) void qc.invalidateQueries({ predicate: (x) => ['history', 'forecast'].includes(String(x.queryKey[0])) && x.queryKey[1] === id });
  }, [checkedAt, id, qc]);

  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data)
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 md:grid-cols-[340px_minmax(0,1fr)]">
        <Skeleton className="aspect-[63/88]" />
        <div className="grid content-start gap-4">
          <Skeleton className="h-12 w-2/3" />
          <Skeleton className="h-40" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );

  const d = q.data;
  const c = { ...d.card, score: d.scores?.[segment] ?? d.card.score };
  const seg = d.segments[segment];
  const sym = setAsset(c.set.symbol);

  return (
    <div className="animate-rise">
      <nav aria-label="Fil d'Ariane" className="mb-5 text-sm text-muted">
        <Link to="/explorer" className="hover:text-ink">
          Explorer
        </Link>{' '}
        /{' '}
        <Link to={`/explorer?set=${encodeURIComponent(c.set.id)}`} className="hover:text-ink">
          {c.set.name}
        </Link>{' '}
        / <span className="text-ink">{c.name}</span>
      </nav>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <aside className="grid content-start gap-4 lg:sticky lg:top-24 lg:self-start">
          <div className="mx-auto w-full max-w-[340px]">
            <CardImage image={c.image} name={c.name} types={c.types} size="high" tilt={18} eager />
          </div>
          <WatchButton cardId={c.id} />
          {me.data?.user && d.watch && <PortfolioEditor watch={d.watch} segments={d.segments} />}
          <Link to={`/comparer?ids=${encodeURIComponent(c.id)}&segment=${segment}`} className="text-center text-sm font-bold text-volt hover:underline">
            Comparer avec d'autres cartes →
          </Link>
        </aside>

        <div className="min-w-0">
          <header className="flex flex-wrap items-center gap-5">
            <ScoreRing score={c.score.score} signal={c.score.signal} size="lg" />
            <div className="min-w-0">
              <div className="mb-1.5 flex items-center gap-2">
                <SignalChip signal={c.score.signal} />
                <TypeDots types={c.types} />
                <span className="rounded-md border border-line-2 px-1.5 py-0.5 text-[11px] font-bold text-muted" title="Carte en langue française">
                  🇫🇷 Français
                </span>
              </div>
              <h1 className="font-display text-[clamp(30px,3.6vw,42px)] leading-tight tracking-wide">{c.name}</h1>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-sm text-muted">
                <span className="flex items-center gap-1.5">
                  {sym && <img src={sym} alt="" className="size-[18px] object-contain" />}
                  {c.set.name}
                  {c.set.serie ? ` (${c.set.serie})` : ''}
                </span>
                <span>N° {c.number}</span>
                {c.rarity && <span className="rounded-lg border border-line bg-white/5 px-2 py-0.5 text-xs font-bold text-ink">{c.rarity}</span>}
                {c.set.releaseDate && <span>Sortie le {date(c.set.releaseDate)}</span>}
                {c.illustrator && <span>🎨 {c.illustrator}</span>}
              </p>
            </div>
          </header>

          <Panel className="mt-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold">Prix demandés en France par état</h2>
              <span className="text-xs text-muted">
                {d.refreshing ? (
                  <span className="inline-flex items-center gap-1.5 text-volt">
                    <span className="size-2 animate-pulse rounded-full bg-volt" /> Relevé eBay.fr en cours…
                  </span>
                ) : c.priceCheckedAt ? (
                  `Relevé ${ago(c.priceCheckedAt)} · ${dateTime(c.priceCheckedAt)}`
                ) : (
                  'Pas encore relevée (prochains cycles)'
                )}
              </span>
            </div>
            <SegmentTable detail={d} selected={segment} onSelect={setSegment} />
            {seg?.median && <ConfidenceDetails value={seg.confidence} />}
            <h3 className="mt-5 font-bold">Prix demandés par source · {SEGMENTS[segment].label}</h3>
            {d.priceSources.map((source) => {
              const price = source.quotes.find((p) => p.segment === segment);
              return (
                <div key={source.id} className="flex flex-wrap gap-3 py-2 text-sm">
                  <strong>{source.label}</strong>
                  {source.unavailable ? (
                    <button className="text-volt" onClick={() => q.refetch()}>
                      Source indisponible · Réessayer
                    </button>
                  ) : price ? (
                    <>
                      <b>{eur(price.median, 2)}</b>
                      <span className="text-muted">
                        {price.offers} offres · {dateTime(price.capturedAt)}
                      </span>
                    </>
                  ) : (
                    'Sans cote FR'
                  )}
                </div>
              );
            })}
            <p className="mt-3 text-xs leading-relaxed text-dim">
              Source : {d.sources.prices ?? 'eBay.fr — aucun relevé pour le moment'}. Prix demandés hors frais de port, valeurs aberrantes écartées. Le grade et
              l'état sont lus sur l'annonce (état eBay et titre).
            </p>
          </Panel>

          {seg?.median ? (
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <Mini label="Médiane" value={eur(seg.median)} big />
              <Mini label="Min · Max" value={`${eur(seg.min)} · ${eur(seg.max)}`} />
              <Mini label="Annonces FR" value={`${seg.offers}`} sub={seg.offersTotal !== null ? `${seg.offersTotal} résultats eBay avant filtrage` : undefined} />
              <Mini
                label="Variations"
                value={
                  <span className="flex flex-wrap gap-x-3">
                    <Change value={seg.change24h} title="24 h" /> <Change value={seg.change7d} title="7 jours" /> <Change value={seg.change30d} title="30 jours" />
                  </span>
                }
                sub="24 h · 7 j · 30 j"
              />
            </div>
          ) : null}

          <HistorySection id={c.id} segment={segment} />
          <Legacy key={c.id} id={c.id} />
          <ForecastSection id={c.id} segment={segment} />

          <Panel className="mt-6">
            <SectionHeader icon="🧪" title="Détail du score" sub="Calculé uniquement sur les données du marché français." />
            {c.score.factors ? (
              <div className="grid gap-x-7 gap-y-3 md:grid-cols-2">
                {(Object.keys(c.score.factors) as (keyof typeof FACTORS)[]).map((k) => {
                  const v = c.score.factors![k];
                  const col = v >= 75 ? 'var(--color-up)' : v >= 55 ? 'var(--color-cyan)' : v >= 40 ? 'var(--color-volt)' : 'var(--color-ember)';
                  return (
                    <div key={k} title={FACTORS[k].text}>
                      <div className="mb-1.5 flex justify-between text-[13px]">
                        <span className="text-muted">
                          {FACTORS[k].icon} {FACTORS[k].label}
                        </span>
                        <b className="tnum font-mono">{v}</b>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/5">
                        <i className="block h-full rounded-full" style={{ width: `${v}%`, background: col }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted">Pas de score : la carte n'a pas de cote française exploitable.</p>
            )}
            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <Insights title="Points forts" items={c.score.reasons} tone="up" empty="Aucun signal positif marquant" />
              <Insights title="Points de vigilance" items={c.score.warnings} tone="warn" empty="Aucun risque majeur détecté" />
            </div>
          </Panel>

          <Panel className="mt-6">
            <SectionHeader icon="🔎" title="Annonces sources" sub="Prix demandés sur eBay.fr. Les annonces écartées de la cote sont signalées." />
            {d.listings.length ? (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-1.5">
                {d.listings.map((l) => (
                  <li key={l.item_id}>
                    <a
                      href={l.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2 text-sm transition hover:bg-white/[0.07]"
                    >
                      <span className="min-w-0 break-words text-muted">
                        <span className="mr-2 rounded bg-white/5 px-1.5 py-0.5 text-[11px] font-bold text-ink">{l.grade ?? SEGMENTS[l.segment].short}</span>
                        {l.title}
                        {l.exclusion && <small className="block text-ember">Exclue de la cote · {l.exclusion}</small>}
                        {l.first_seen && <small className="block text-muted">Vue depuis le {dateTime(l.first_seen)}</small>}
                      </span>
                      <b className="tnum shrink-0 font-mono">
                        {eur(l.price, 2)}
                        {l.previous_price != null && <small className="block text-muted">Avant {eur(l.previous_price, 2)}</small>}
                      </b>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Aucune annonce française retenue au dernier relevé.</p>
            )}
            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-bold">
              <a className="text-volt hover:underline" href={d.links.ebayActive} target="_blank" rel="noopener noreferrer">
                Annonces eBay.fr en cours ↗
              </a>
              <a className="text-volt hover:underline" href={d.links.ebaySold} target="_blank" rel="noopener noreferrer">
                Ventes réussies eBay.fr ↗
              </a>
              <a className="text-volt hover:underline" href={d.links.cardmarket} target="_blank" rel="noopener noreferrer">
                Rechercher sur Cardmarket ↗
              </a>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function SegmentTable({ detail, selected, onSelect }: { detail: CardDetail; selected: Segment; onSelect: (s: Segment) => void }) {
  const rows = (Object.keys(SEGMENTS) as Segment[]).map((s) => ({ s, p: detail.segments[s] }));
  return (
    <div className="-mx-2 overflow-x-auto">
      <table className="w-full min-w-[560px] border-separate border-spacing-y-1 text-sm">
        <thead>
          <tr className="text-left text-[11px] tracking-wider text-muted uppercase">
            <th className="px-3 font-bold">État</th>
            <th className="px-3 text-right font-bold">Médiane</th>
            <th className="px-3 text-right font-bold">Moyenne</th>
            <th className="px-3 text-right font-bold">Min</th>
            <th className="px-3 text-right font-bold">Max</th>
            <th className="px-3 text-right font-bold">Offres</th>
            <th className="px-3 text-right font-bold">7 j</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ s, p }) => {
            const active = s === selected;
            const has = Boolean(p?.median);
            return (
              <tr
                key={s}
                onClick={() => onSelect(s)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(s)}
                tabIndex={0}
                aria-selected={active}
                title={SEGMENTS[s].hint}
                className={`cursor-pointer transition [&>td]:py-2.5 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl ${active ? '[&>td]:bg-volt/12' : '[&>td]:bg-white/[0.03] hover:[&>td]:bg-white/[0.06]'}`}
              >
                <td className="px-3 font-semibold">
                  {active && <span className="mr-1.5 text-volt">●</span>}
                  {SEGMENTS[s].label}
                </td>
                <td className="tnum px-3 text-right font-mono font-bold">
                  {has ? eur(p!.median) : <span className="font-sans text-xs font-normal text-dim">Sans cote FR</span>}
                </td>
                <td className="tnum px-3 text-right font-mono">{has ? eur(p!.mean) : ''}</td>
                <td className="tnum px-3 text-right font-mono">{has ? eur(p!.min) : ''}</td>
                <td className="tnum px-3 text-right font-mono">{has ? eur(p!.max) : ''}</td>
                <td className="tnum px-3 text-right font-mono">{p ? p.offers : '—'}</td>
                <td className="px-3 text-right">{has ? <Change value={p!.change7d} /> : ''}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Mini({ label, value, sub, big }: { label: string; value: React.ReactNode; sub?: string; big?: boolean }) {
  return (
    <div className="panel px-4 py-3">
      <p className="text-[11px] font-bold tracking-wider text-muted uppercase">{label}</p>
      <div className={`tnum mt-1 font-mono font-bold ${big ? 'text-2xl text-volt' : 'text-[15px]'}`}>{value}</div>
      {sub && <p className="mt-0.5 text-[11px] text-dim">{sub}</p>}
    </div>
  );
}

function Insights({ title, items, tone, empty }: { title: string; items: string[]; tone: 'up' | 'warn'; empty: string }) {
  return (
    <div>
      <p className="mb-2.5 text-xs font-bold tracking-wider text-muted uppercase">{title}</p>
      <ul className="grid gap-2">
        {items.length ? (
          items.map((r) => (
            <li key={r} className="flex gap-2.5 text-sm leading-snug">
              <span
                className={`grid size-[22px] shrink-0 place-items-center rounded-lg text-xs font-black ${tone === 'up' ? 'bg-up/15 text-up' : 'bg-ember/15 text-ember'}`}
              >
                {tone === 'up' ? '▲' : '!'}
              </span>
              {r}
            </li>
          ))
        ) : (
          <li className="text-sm text-dim">{empty}</li>
        )}
      </ul>
    </div>
  );
}

function HistorySection({ id, segment }: { id: string; segment: Segment }) {
  const [period, setPeriod] = useState<Period>('90d');
  const h = useHistory(id, segment, period);
  const pts = (h.data?.points ?? []).filter((p) => p.median !== null);
  const median = pts.map((p) => ({ t: Date.parse(p.t), v: p.median as number }));
  const first = median[0],
    last = median.at(-1);
  const band = pts.filter((p) => p.p25 !== null && p.p75 !== null).map((p) => ({ t: Date.parse(p.t), lo: p.p25 as number, hi: p.p75 as number }));
  const min = pts.filter((p) => p.min !== null).map((p) => ({ t: Date.parse(p.t), v: p.min as number }));
  return (
    <Panel className="mt-6">
      <SectionHeader
        icon="📈"
        title="Historique des prix"
        sub={`${SEGMENTS[segment].label} · relevés enregistrés dans la base HoloVault`}
        action={<Segmented label="Période" value={period} onChange={setPeriod} options={[{ id: '24h', label: '24 h' }, ...PERIODS]} />}
      />
      {h.isError ? (
        <ErrorState error={h.error} retry={() => h.refetch()} />
      ) : !h.data ? (
        <Skeleton className="h-64" />
      ) : first && last ? (
        <>
          <div className="mb-3 space-y-1 text-sm">
            <strong className="text-ink">
              {median.length} relevé{median.length > 1 ? 's' : ''} avec cote · {eur(last.v, 2)}
            </strong>
            {median.length > 1 ? (
              <p>
                {dateTime(pts[0]!.t)} → {dateTime(pts.at(-1)!.t)} · {h.data.change == null ? 'Variation indisponible sur la période' : pct(h.data.change)}
              </p>
            ) : (
              <p>
                {dateTime(pts[0]!.t)} · {h.data.change == null ? 'Variation indisponible sur la période' : pct(h.data.change)}
              </p>
            )}
          </div>
          <Legend
            items={[
              { label: 'Prix médian', color: '#ffd23f' },
              { label: 'Moitié centrale des annonces (25-75 %)', color: '#ffd23f', band: true },
              { label: 'Annonce la moins chère', color: '#38e1ff', dashed: true },
            ]}
          />
          <TimeChart
            ariaLabel="Historique du prix médian"
            series={[
              { id: 'med', label: 'Médiane', color: '#ffd23f', points: median, area: false, dots: median.length < 30 },
              { id: 'min', label: 'Minimum', color: '#38e1ff', points: min, dashed: true },
            ]}
            bands={[{ id: 'iqr', color: '#ffd23f', points: band }]}
            format={(v) => eur(v, 2)}
          />
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-bold text-volt">Détail des relevés ({h.data.points.length})</summary>
            <div className="max-h-72 overflow-auto" tabIndex={0} role="region" aria-label="Relevés de prix">
              <table className="w-full text-right tnum">
                <thead>
                  <tr>
                    <th className="text-left">Date et heure</th>
                    <th>Min.</th>
                    <th>Médiane</th>
                    <th>Max.</th>
                    <th>Offres</th>
                  </tr>
                </thead>
                <tbody>
                  {[...h.data.points].reverse().map((p, i) => (
                    <tr key={p.t + i} className="border-t border-line">
                      <td className="text-left py-2">{dateTime(p.t)}</td>
                      <td>{eur(p.min, 2)}</td>
                      <td>{p.median === null ? 'Sans cote FR' : eur(p.median, 2)}</td>
                      <td>{eur(p.max, 2)}</td>
                      <td>{p.offers}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      ) : (
        <EmptyState
          title="Sans cote FR"
          action={
            period !== 'all' && (
              <button className="underline text-volt" onClick={() => setPeriod('all')}>
                Voir tout l’historique
              </button>
            )
          }
        >
          Aucune médiane exploitable pour cet état sur la période choisie.
        </EmptyState>
      )}
    </Panel>
  );
}

function Legacy({ id }: { id: string }) {
  const [open, set] = useState(false);
  const q = useQuery({
    queryKey: ['archive', id],
    queryFn: () => api<{ points: HistoryPoint[] }>('/api/cards/' + encodeURIComponent(id) + '/legacy'),
    enabled: open,
  });
  return (
    <details className="panel mt-3 p-4 text-sm" onToggle={(e) => set(e.currentTarget.open)}>
      <summary className="cursor-pointer font-bold text-volt">Archives des prix non gradés · ancienne méthode</summary>
      <p className="my-3">
        Ces prix demandés mélangeaient les quasi neuves et les autres cartes non gradées. Historique en lecture seule, exclu des indicateurs, variations et
        prévisions actuels.
      </p>
      {q.isError ? (
        <ErrorState error={q.error} retry={() => q.refetch()} />
      ) : !q.data ? (
        <Skeleton className="h-16" />
      ) : !q.data.points.length ? (
        <p>Aucun ancien relevé.</p>
      ) : (
        <div className="overflow-auto max-h-64" tabIndex={0} role="region" aria-label="Anciennes cotes">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th>Date</th>
                <th>Médiane</th>
                <th>Offres</th>
              </tr>
            </thead>
            <tbody>
              {[...q.data.points].reverse().map((p, i) => (
                <tr key={i}>
                  <td>{dateTime(p.t)}</td>
                  <td>{p.median === null ? 'Sans cote FR' : eur(p.median, 2)}</td>
                  <td>{p.offers}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}
