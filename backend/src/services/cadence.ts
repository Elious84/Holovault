const DAY = 86400000;
export function cadence(jobs: { started_at: string; status: string }[], minutes: number, now = Date.now()) {
  const step = minutes * 60000;
  const ages = jobs
    .filter((j) => ['ok', 'partial'].includes(j.status))
    .map((j) => now - Date.parse(j.started_at))
    .filter((a) => a >= 0 && a < DAY)
    .sort((a, b) => a - b);
  const expected = Math.ceil(DAY / step);
  const slots = new Set(ages.map((age) => Math.floor(age / step)));
  const gaps: { from: string; to: string }[] = [];
  for (let i = 0; i < expected; i++) {
    if (slots.has(i)) continue;
    const to = new Date(now - i * step).toISOString();
    while (i + 1 < expected && !slots.has(i + 1)) i++;
    gaps.push({ from: new Date(now - Math.min(DAY, (i + 1) * step)).toISOString(), to });
  }
  return {
    covered: slots.size,
    expected,
    late: !ages.some((age) => age < 2 * step),
    gaps,
    cycles: ages.length,
    meanMinutes: ages.length < 2 ? null : Math.round((ages.at(-1)! - ages[0]!) / (ages.length - 1) / 60000),
  };
}
export function rotation(rows: { priceCheckedAt: string | null; priceStatus: string | null }[], now = Date.now()) {
  let fresh = 0,
    failed = 0,
    unseen = 0;
  for (const c of rows) {
    if (!c.priceCheckedAt) {
      unseen++;
      continue;
    }
    if (c.priceStatus === 'error') {
      failed++;
      continue;
    }
    const age = now - Date.parse(c.priceCheckedAt);
    if (age >= 0 && age < DAY) fresh++;
  }
  return { total: rows.length, fresh, unseen, failed, overdue: rows.length - fresh - unseen - failed };
}
