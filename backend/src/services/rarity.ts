import { DEFAULT_RARITIES } from '../config.ts';
const key = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
const names = new Map(DEFAULT_RARITIES.map((s) => [key(s), s]));
names.set('magnifique rare', 'Magnifique');
export function rarityName(s: string | null) {
  if (!s?.trim()) return null;
  return names.get(key(s)) ?? s.trim().replace(/\s+/g, ' ');
}
