import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { Remote } from './Remote';
import { api } from '../api/client';
import { useCards } from '../api/queries';
import { SectionHeader, Panel, Button, inputCls } from '../components/ui/primitives';
import { eur } from '../lib/format';
import { SEGMENTS } from '../lib/labels';
type Ledger = {
  profit: number;
  invested: number;
  items: {
    id: number;
    card_id: string;
    name: string;
    day: string;
    kind: string;
    segment: keyof typeof SEGMENTS;
    unit: number;
    fees: number;
    quantity: number;
    gain: number | null;
  }[];
};
const path = '/api/me/trades';
export default function Transactions() {
  const [query, set] = useState('');
  const cards = useCards({ q: query, limit: 50 });
  const m = useMutation({
    mutationFn: (value: number | FormData) => {
      if (typeof value === 'number') return api(path + '/' + value, { method: 'DELETE' });
      const data = Object.fromEntries(value);
      return api(path, {
        method: 'POST',
        body: { ...data, quantity: Number(data.quantity), fees: Math.round(Number(data.fees) * 100), unit: Math.round(Number(data.unit) * 100) },
      });
    },
  });
  return (
    <Remote<Ledger> path={path}>
      {(r, reload) => (
        <>
          <SectionHeader title="Journal des transactions" sub="Achats et ventes saisis en euros · calcul FIFO par carte et état · indépendant de la collection" />
          <Panel className="p-5 flex gap-5 flex-wrap">
            <strong>Résultat réalisé {eur(r.profit / 100, 2)}</strong>
            <span>Coût du stock restant {eur(r.invested / 100, 2)}</span>
          </Panel>
          <form
            className="panel grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              m.mutate(new FormData(form), {
                onSuccess: () => {
                  form.reset();
                  set('');
                  reload();
                },
              });
            }}
          >
            <label>
              Recherche
              <input type="search" value={query} className={inputCls} onChange={(e) => set(e.target.value)} />
            </label>
            <label className="min-w-0">
              Carte
              <select key={query} required name="card_id" className={inputCls}>
                <option value="">
                  {cards.isFetching ? 'Chargement…' : cards.error ? 'Erreur du catalogue' : cards.data?.items.length ? 'Sélectionner' : 'Aucune carte'}
                </option>
                {cards.data?.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.set.name} · {c.number}
                  </option>
                ))}
              </select>
            </label>
            <label>
              État
              <select className={inputCls} name="segment">
                {Object.entries(SEGMENTS).map(([k, s]) => (
                  <option key={k} value={k}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Opération
              <select className={inputCls} name="kind">
                <option value="buy">Achat</option>
                <option value="sell">Vente</option>
              </select>
            </label>
            <label className="min-w-0">
              Date
              <input className={inputCls} type="date" name="day" required max={new Date().toISOString().slice(0, 10)} />
            </label>
            <label>
              Quantité
              <input className={inputCls} name="quantity" type="number" defaultValue={1} required min={1} max={10000} />
            </label>
            {['unit', 'fees'].map((k) => (
              <label key={k}>
                {k === 'fees' ? 'Frais totaux (€)' : 'Prix unitaire (€)'}
                <input className={inputCls} name={k} type="number" step=".01" min="0" required />
              </label>
            ))}
            <Button disabled={m.isPending || cards.isFetching}>Enregistrer</Button>
          </form>
          {m.error && <p role="alert">{m.error.message}</p>}
          {!r.items.length ? (
            <p>Aucune transaction enregistrée</p>
          ) : (
            r.items.map((x) => (
              <Panel className="p-4 flex flex-wrap items-center justify-between gap-3" key={x.id}>
                <div>
                  <b>
                    {x.name} · {x.card_id} · {SEGMENTS[x.segment].label}
                  </b>
                  <p>
                    {x.day} · {x.kind === 'buy' ? 'Achat' : 'Vente'} · {x.quantity} × {eur(x.unit / 100, 2)} · frais {eur(x.fees / 100, 2)}
                  </p>
                </div>
                {x.gain !== null && <strong>Résultat {eur(x.gain / 100, 2)}</strong>}
                <Button
                  variant="quiet"
                  disabled={m.isPending}
                  onClick={() => {
                    if (window.confirm('Supprimer cette écriture et recalculer le journal ?')) m.mutate(x.id, { onSuccess: reload });
                  }}
                >
                  Supprimer
                </Button>
              </Panel>
            ))
          )}
        </>
      )}
    </Remote>
  );
}
