import {Alerts} from './Alerts';
// Collection du compte : valeur, plus-value, alertes de prix, export, reprise de la collection v1.
import { useMemo } from 'react';
import {Push} from './Push'
import { Link } from 'react-router-dom';
import { useMe, useWatchlist, useWatchMutations, type WatchEntry } from '../api/queries';
import { Button, Change, EmptyState, ErrorState, SectionHeader, Skeleton, StatTile } from '../components/ui/primitives';
import { useToast } from '../components/ui/Toasts';
import { cardImage } from '../lib/images';
import { ago, eur, pct } from '../lib/format';
import { SEGMENTS } from '../lib/labels';

const V1_KEY = 'holovault.watchlist.v1';

function readV1(): { id: string; buy?: number | null; qty?: number; alert?: number | null }[] {
  try {
    const raw = JSON.parse(localStorage.getItem(V1_KEY) || '{}') as Record<string, { buy?: string | number | null; qty?: number | string; alert?: string | number | null }>;
    return Object.entries(raw).map(([id, w]) => ({
      id,
      buy: w.buy ? Number(w.buy) : null,
      qty: w.qty ? Math.max(1, Math.round(Number(w.qty))) : 1,
      alert: w.alert ? Number(w.alert) : null,
    }));
  } catch {
    return [];
  }
}

export default function Collection() {
  const me = useMe();
  const user = me.data?.user;
  const list = useWatchlist(Boolean(user));
  const { importV1 } = useWatchMutations();
  const toast = useToast();
  const v1 = useMemo(() => readV1(), []);

  if (me.isLoading) return <Skeleton className="h-64" />;
  if (me.isError) return <ErrorState error={me.error} retry={() => me.refetch()} />;
  if (!user)
    return (
      <EmptyState
        title="Connecte-toi pour retrouver ta collection"
        action={
          <Link to="/connexion" state={{ from: '/collection' }} className="inline-flex rounded-2xl bg-volt px-5 py-3 font-bold text-[#1a1300]">
            Se connecter ou créer un compte
          </Link>
        }
      >
        Ta collection, tes prix d'achat et tes alertes sont enregistrés dans ton compte : tu les retrouves après fermeture de l'application.
      </EmptyState>
    );
  if (list.isError) return <ErrorState error={list.error} retry={() => list.refetch()} />;
  if (!list.data) return <Skeleton className="h-64" />;

  const items = list.data.items;
  let value = 0;
  let invested = 0;
  let valued = 0;
  for (const w of items) {
    const p = w.segmentPrice?.median;
    if (p) {
      value += p * w.quantity;
      valued++;
    }
    if (w.buy_price) invested += w.buy_price * w.quantity;
  }
  const alerts = items.filter((w) => w.alert_below !== null && w.segmentPrice?.median && w.segmentPrice.median <= w.alert_below);

  const doImport = async () => {
    try {
      const r = await importV1.mutateAsync(v1);
      toast(`${r.imported} carte${r.imported > 1 ? 's' : ''} reprise${r.imported > 1 ? 's' : ''}${r.failed.length ? `, ${r.failed.length} introuvable(s)` : ''}`, '📦');
      localStorage.removeItem(V1_KEY);
    } catch {
      toast('Reprise impossible', '⚠️', 'error');
    }
  };

  const exportCsv = () => {
    const rows = [['id', 'nom', 'extension', 'numero', 'etat_suivi', 'cote_eur', 'achat_eur', 'quantite', 'alerte_eur', 'derniere_cote']];
    for (const w of items) {
      rows.push([w.card_id, w.card?.name ?? '', w.card?.set.name ?? '', w.card?.number ?? '', SEGMENTS[w.segment].label, w.segmentPrice?.median?.toFixed(2) ?? '', w.buy_price?.toFixed(2) ?? '', String(w.quantity), w.alert_below?.toFixed(2) ?? '', w.segmentPrice?.capturedAt ?? '']);
    }
    const blob = new Blob([`\uFEFF${rows.map((r) => r.map((x) => `"${x.replace(/"/g, '""')}"`).join(';')).join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'holovault-collection.csv' });
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="animate-rise">
      <SectionHeader icon="⭐" title="Ma collection" sub={`${user.display_name}, tes cartes suivies et ton portefeuille, enregistrés dans ton compte.`} action={items.length ? <Button size="sm" onClick={exportCsv}>⬇ Exporter en CSV</Button> : undefined} />

      <Alerts user={user.id}/>
      <Link className="inline-block py-2 underline text-volt" to="/transactions">Journal des transactions →</Link>
      <Push/>
      {v1.length > 0 && (
        <div className="panel mb-5 flex flex-wrap items-center gap-4 border-volt/30 px-5 py-4">
          <span className="text-2xl" aria-hidden>
            📦
          </span>
          <p className="min-w-0 flex-1 text-sm">
            <b>{v1.length} carte{v1.length > 1 ? 's' : ''}</b> de l'ancienne version (enregistrées dans ce navigateur) peuvent être reprises dans ton compte.
          </p>
          <Button size="sm" variant="primary" onClick={doImport} disabled={importV1.isPending}>
            Reprendre
          </Button>
        </div>
      )}

      {alerts.length > 0 && (
        <div role="status" className="panel mb-5 border-volt/40 bg-volt/10 px-5 py-4 text-sm">
          🔔 <b>{alerts.length} alerte{alerts.length > 1 ? 's' : ''} déclenchée{alerts.length > 1 ? 's' : ''}</b> :{' '}
          {alerts.map((w, i) => (
            <span key={w.card_id}>
              {i > 0 && ', '}
              <Link className="font-bold text-volt hover:underline" to={`/carte/${encodeURIComponent(w.card_id)}`}>
                {w.card?.name}
              </Link>{' '}
              à {eur(w.segmentPrice?.median)}
            </span>
          ))}
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <StatTile label="Cartes" value={items.reduce((a, w) => a + w.quantity, 0)} sub={<span className="text-muted">{items.length} référence{items.length > 1 ? 's' : ''}</span>} />
        <StatTile label="Valeur aux prix demandés" value={valued ? eur(value, 2) : '—'} sub={<span className="text-muted">{valued}/{items.length} cotée{valued > 1 ? 's' : ''}</span>} accent="var(--color-sky)" />
        <StatTile label="Investi" value={invested ? eur(invested, 2) : '—'} sub={<span className="text-muted">prix d'achat renseignés</span>} accent="var(--color-violet)" />
        <StatTile
          label="Plus-value"
          value={invested ? <span className={value - invested >= 0 ? 'text-up' : 'text-down'}>{eur(value - invested, 2)}</span> : '—'}
          sub={invested ? <Change value={value / invested - 1} /> : <span className="text-muted">renseigne tes achats</span>}
          accent={value - invested >= 0 ? 'var(--color-up)' : 'var(--color-down)'}
        />
      </div>

      {!items.length ? (
        <EmptyState title="Ta collection est vide" action={<Link to="/explorer" className="inline-flex rounded-2xl bg-volt px-5 py-3 font-bold text-[#1a1300]">Explorer les cartes</Link>}>
          Clique sur le cœur d'une carte pour la suivre : ses prix sont alors relevés en priorité.
        </EmptyState>
      ) : (
        <div className="-mx-2 overflow-x-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-y-2 text-sm">
            <thead>
              <tr className="text-left text-[11px] tracking-wider text-muted uppercase">
                <th className="px-3">Carte</th>
                <th className="px-3">État suivi</th>
                <th className="px-3 text-right">Cote FR</th>
                <th className="px-3 text-right">7 j</th>
                <th className="px-3 text-right">Depuis l'ajout</th>
                <th className="px-3 text-right">Achat × qté</th>
                <th className="px-3 text-right">Alerte</th>
              </tr>
            </thead>
            <tbody>
              {items.map((w) => (
                <Row key={w.card_id} w={w} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Row({ w }: { w: WatchEntry }) {
  const p = w.segmentPrice;
  const since = w.price_at_add && p?.median ? p.median / w.price_at_add - 1 : null;
  const hit = w.alert_below !== null && p?.median && p.median <= w.alert_below;
  const img = cardImage(w.card?.image);
  return (
    <tr className="[&>td]:border-y [&>td]:border-line [&>td]:bg-panel [&>td]:py-2.5 [&>td:first-child]:rounded-l-2xl [&>td:first-child]:border-l [&>td:last-child]:rounded-r-2xl [&>td:last-child]:border-r">
      <td className="px-3">
        <Link to={`/carte/${encodeURIComponent(w.card_id)}`} className="flex items-center gap-3 hover:underline">
          {img ? <img src={img} alt="" className="h-14 rounded" loading="lazy" /> : <span className="h-14 w-10 rounded bg-white/5" />}
          <span>
            <b className="block">{w.card?.name ?? w.card_id}</b>
            <span className="text-xs text-muted">
              {w.card?.set.name} · {w.card?.number}
            </span>
          </span>
        </Link>
      </td>
      <td className="px-3 text-muted">{SEGMENTS[w.segment].short}</td>
      <td className="tnum px-3 text-right font-mono font-bold">
        {eur(p?.median)}
        {p?.capturedAt && <span className="block font-sans text-[11px] font-normal text-dim">{ago(p.capturedAt)}</span>}
      </td>
      <td className="px-3 text-right">
        <Change value={p?.change7d} />
      </td>
      <td className="px-3 text-right">
        <Change value={since} title={since === null ? 'Prix inconnu à l’ajout' : undefined} />
      </td>
      <td className="tnum px-3 text-right font-mono">
        {w.buy_price !== null ? `${eur(w.buy_price)} × ${w.quantity}` : <span className="text-dim">× {w.quantity}</span>}
        {w.buy_price && p?.median ? <span className="block text-[11px]">{pct(p.median / w.buy_price - 1)}</span> : null}
      </td>
      <td className={`tnum px-3 text-right font-mono ${hit ? 'font-bold text-volt' : 'text-muted'}`}>{w.alert_below !== null ? `${hit ? '🔔 ' : '≤ '}${eur(w.alert_below)}` : '—'}</td>
    </tr>
  );
}
