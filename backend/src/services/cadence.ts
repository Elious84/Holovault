export function cadence(jobs: { started_at: string; status: string }[], minutes: number, now = Date.now()) {
  const step = minutes * 60000;
  const ages = jobs
    .filter((j) => ['ok', 'partial'].includes(j.status))
    .map((j) => now - Date.parse(j.started_at))
    .filter((age) => age >= 0 && age < 86400000);
  return { covered: new Set(ages.map((age) => Math.floor(age / step))).size, expected: Math.ceil(86400000 / step), late: !ages.some((age) => age < 2 * step) };
}
