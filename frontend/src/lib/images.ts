// Images officielles TCGdex servies par le cache du backend (/img).
export type ImageSize = 'low' | 'high';

/** URL d'un visuel de carte (base TCGdex sans suffixe) ; null si la carte n'a pas de visuel français. */
export function cardImage(base: string | null | undefined, size: ImageSize = 'low'): string | null {
  if (!base) return null;
  return `/img?u=${encodeURIComponent(`${base}/${size}.webp`)}`;
}

/** Symbole ou logo d'extension (TCGdex fournit des URL sans extension de fichier). */
export function setAsset(base: string | null | undefined): string | null {
  if (!base) return null;
  return `/img?u=${encodeURIComponent(/\.(webp|png)$/.test(base) ? base : `${base}.webp`)}`;
}
