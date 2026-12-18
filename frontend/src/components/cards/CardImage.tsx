// Visuel officiel français d'une carte, avec effet holographique au survol.
// Sans visuel FR publié, un emplacement neutre l'indique : jamais d'image d'une autre langue à la place.
import { useRef, useState, type PointerEvent } from 'react';
import { cardImage, type ImageSize } from '../../lib/images';
import { TYPE_COLOR } from '../../lib/labels';
import { cx } from '../ui/cx';

interface Props {
  image: string | null;
  name: string;
  types?: string[];
  size?: ImageSize;
  tilt?: number;
  className?: string;
  eager?: boolean;
}

export function CardImage(props: Props) {
  return <Artwork key={props.image + '-' + props.size} {...props} />;
}
function Artwork({ image, name, types = [], size = 'low', tilt = 14, className, eager }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const src = cardImage(image, size);

  const move = (e: PointerEvent) => {
    const el = ref.current;
    if (!el || !tilt || e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    el.dataset.tilting = 'true';
    el.style.setProperty('--rx', `${(0.5 - y) * tilt}deg`);
    el.style.setProperty('--ry', `${(x - 0.5) * tilt}deg`);
    el.style.setProperty('--mx', `${x * 100}%`);
    el.style.setProperty('--my', `${y * 100}%`);
    el.style.setProperty('--o', '1');
  };
  const leave = () => {
    const el = ref.current;
    if (!el) return;
    el.dataset.tilting = 'false';
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--o', '0');
  };

  return (
    <div
      ref={ref}
      className={cx('holo', className)}
      style={{ ['--glow' as string]: TYPE_COLOR[types[0] ?? ''] ?? '#ffd23f' }}
      onPointerMove={move}
      onPointerLeave={leave}
    >
      <div className="holo-inner">
        {src && state !== 'error' ? (
          <>
            {state === 'loading' && <div className="skeleton absolute inset-0" />}
            <img
              src={src}
              alt={`Carte ${name}`}
              loading={eager ? 'eager' : 'lazy'}
              width={630}
              height={880}
              fetchPriority={eager ? 'high' : 'auto'}
              decoding="async"
              onLoad={() => setState('ok')}
              onError={() => setState('error')}
              className={cx('size-full object-cover transition-opacity duration-300', state === 'ok' ? 'opacity-100' : 'opacity-0')}
            />
          </>
        ) : (
          <div className="grid size-full place-items-center p-4 text-center">
            <div>
              <div className="pokeball mx-auto size-10 opacity-40" />
              <p className="mt-3 break-words text-[13px] font-bold">{name}</p>
              <p className="mt-1 text-[11px] text-muted">{state === 'error' ? 'Image momentanément indisponible' : 'Visuel français non publié'}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
