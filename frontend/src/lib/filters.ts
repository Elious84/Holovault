export function updateFilter(current: URLSearchParams, key: string, value: string | null) {
  const p = new URLSearchParams(current);
  if (value) p.set(key, value);
  else p.delete(key);
  const removeEmpty = () => {
    const next = (p.get('signal') ?? '').split(',').filter((s) => s && s !== 'unpriced');
    if (next.length) p.set('signal', next.join(','));
    else p.delete('signal');
    if (p.get('priced') === '0') p.delete('priced');
  };
  if (key === 'signal' && value === 'unpriced') for (const k of ['priced', 'min', 'max', 'confidence']) p.delete(k);
  else if (value && ['min', 'max', 'confidence', 'signal', 'priced'].includes(key)) removeEmpty();
  return p;
}
export function validateBudget(p: URLSearchParams) {
  const a = p.get('min'),
    b = p.get('max');
  if ([a, b].some((x) => x !== null && (!/^\d+(?:\.\d{1,2})?$/.test(x) || !Number.isFinite(Number(x)))))
    return 'Saisis des prix positifs ou nuls avec deux décimales au maximum.';
  if (a && b && Number(a) > Number(b)) return 'Le prix minimum dépasse le prix maximum.';
  return '';
}
