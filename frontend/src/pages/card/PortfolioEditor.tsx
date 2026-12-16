// Données personnelles d'une carte suivie : état suivi, prix d'achat, quantité, alerte.
import { useState } from 'react';
import { useWatchMutations } from '../../api/queries';
import type { Price, Segment, WatchItem } from '../../api/types';
import { Button, Field, inputCls } from '../../components/ui/primitives';
import { useToast } from '../../components/ui/Toasts';
import { SEGMENTS } from '../../lib/labels';
import { eur, pct } from '../../lib/format';
import { ApiError } from '../../api/client';

const toNum = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

export function PortfolioEditor({ watch, segments }: { watch: WatchItem; segments: Record<Segment, Price | null> }) {
  const { save } = useWatchMutations();
  const toast = useToast();
  const [form, setForm] = useState({
    segment: watch.segment,
    buy: watch.buy_price?.toString() ?? '',
    qty: String(watch.quantity),
    alert: watch.alert_below?.toString() ?? '',
  });
  const current = segments[form.segment]?.median ?? null;
  const buy = toNum(form.buy);
  const qty = Number(form.qty) || 0;
  const pl = buy !== null && current !== null ? (current - buy) * qty : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const b = toNum(form.buy);
    const a = toNum(form.alert);
    if ((b !== null && !(b >= 0)) || (a !== null && !(a >= 0)) || !(qty >= 1)) {
      toast('Valeurs invalides', '⚠️', 'error');
      return;
    }
    try {
      await save.mutateAsync({ id: watch.card_id, patch: { segment: form.segment, buyPrice: b, quantity: qty, alertBelow: a } });
      toast('Enregistré dans ton compte', '💾');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Enregistrement impossible', '⚠️', 'error');
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-volt/20 bg-volt/[0.06] p-4">
      <h3 className="text-sm font-bold">💼 Mon portefeuille</h3>
      <Field label="État de mon exemplaire">
        <select className={inputCls} value={form.segment} onChange={(e) => setForm({ ...form, segment: e.target.value as Segment })}>
          {(Object.keys(SEGMENTS) as Segment[]).map((s) => (
            <option key={s} value={s} className="bg-panel-solid">
              {SEGMENTS[s].label}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Achat €">
          <input inputMode="decimal" className={inputCls} value={form.buy} onChange={(e) => setForm({ ...form, buy: e.target.value })} placeholder="0,00" />
        </Field>
        <Field label="Quantité">
          <input type="number" min={1} className={inputCls} value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
        </Field>
        <Field label="Alerte ≤ €">
          <input inputMode="decimal" className={inputCls} value={form.alert} onChange={(e) => setForm({ ...form, alert: e.target.value })} placeholder="—" />
        </Field>
      </div>
      <p className="text-xs text-muted">
        Cote actuelle : <b className="text-ink">{eur(current)}</b>
        {pl !== null && (
          <>
            {' '}
            · plus-value : <b className={pl >= 0 ? 'text-up' : 'text-down'}>{eur(pl)}</b> ({pct(buy ? (current as number) / buy - 1 : null)})
          </>
        )}
      </p>
      <Button type="submit" size="sm" variant="primary" disabled={save.isPending}>
        Enregistrer
      </Button>
    </form>
  );
}
