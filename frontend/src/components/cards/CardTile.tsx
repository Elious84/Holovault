// Tuile de carte (grilles) et ligne compacte (listes du tableau de bord).
import { Link } from 'react-router-dom';
import type { CardRow } from '../../api/types';
import { eur, priceLabel, dateTime } from '../../lib/format';
import { setAsset } from '../../lib/images';
import { TYPE_ICON, TYPE_COLOR } from '../../lib/labels';
import { cardImage } from '../../lib/images';
import { Change, ScoreRing, SignalChip } from '../ui/primitives';
import { CardImage } from './CardImage';
import { WatchButton } from './WatchButton';

export function TypeDots({ types }: { types: string[] }) {
  return (
    <span className="flex gap-1">
      {types.map((t) => (
        <span
          key={t}
          title={t}
          className="grid size-[18px] place-items-center rounded-full text-[10px] shadow-[inset_0_-2px_0_rgb(0_0_0/0.25)]"
          style={{ background: TYPE_COLOR[t] ?? '#888' }}
        >
          {TYPE_ICON[t] ?? ''}
        </span>
      ))}
    </span>
  );
}

export function SetLine({ card }: { card: CardRow }) {
  const sym = setAsset(card.set.symbol);
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted">
      {sym && <img src={sym} alt="" className="size-4 shrink-0 object-contain" loading="lazy" onError={(e) => e.currentTarget.remove()} />}
      <span className="break-words">
        {card.set.name} · {card.number}
      </span>
    </span>
  );
}

export function CardTile({
  card,
  rank,
  index = 0,
  segment = 'raw',
  metric = 'change7d',
}: {
  card: CardRow;
  segment?: string;
  rank?: number;
  index?: number;
  metric?: 'change7d' | 'change30d' | 'change24h';
}) {
  const p = card.price;
  return (
    <article className="group relative animate-rise" style={{ animationDelay: `${Math.min(index, 24) * 28}ms` }}>
      <Link
        to={`/carte/${encodeURIComponent(card.id)}?segment=${segment}`}
        className="panel flex h-full flex-col gap-3 p-3 pb-3.5 transition duration-300 hover:-translate-y-1 hover:border-line-2 hover:bg-[rgb(30_38_96/0.75)]"
      >
        {rank && (
          <span className="absolute -top-2.5 -left-2.5 z-10 grid size-9 -rotate-6 place-items-center rounded-xl bg-volt font-display text-[17px] text-[#1a1300] shadow-lg">
            {rank}
          </span>
        )}
        <div className="relative">
          <CardImage eager={index < 2} image={card.image} name={card.name} types={card.types} />
          <div className="absolute -right-1.5 -bottom-3.5 z-10">
            <ScoreRing score={card.score.score} signal={card.score.signal} />
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-1.5 px-0.5">
          <div className="flex items-center justify-between gap-2">
            <SignalChip signal={card.score.signal} />
            <TypeDots types={card.types} />
          </div>
          <h3 className="break-words text-base font-bold" title={card.name}>
            {card.name}
          </h3>
          <SetLine card={card} />
          <small className="block text-muted">Relevé · {dateTime(p?.capturedAt ?? card.priceCheckedAt)}</small>
          <div className="flex items-center justify-between gap-2">
            <span className="tnum font-mono text-lg font-bold">{p?.median ? eur(p.median) : <span className="text-sm text-dim">{priceLabel(card)}</span>}</span>
            {p?.median ? <Change value={p[metric]} /> : null}
          </div>
          {p?.median ? (
            <span className="text-[11px] text-dim">
              {p.confidence ? 'Confiance ' + p.confidence.score + '/100 · ' : ''}
              {p.offers} annonce{p.offers > 1 ? 's' : ''} FR
            </span>
          ) : null}
        </div>
      </Link>
      <div className="absolute top-5 right-5 z-20 md:opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 has-[[aria-pressed=true]]:opacity-100">
        <WatchButton cardId={card.id} compact />
      </div>
    </article>
  );
}

export function CardLine({ card, value, valueLabel }: { card: CardRow; value?: number | null; valueLabel?: string }) {
  const img = cardImage(card.image, 'low');
  return (
    <Link to={`/carte/${encodeURIComponent(card.id)}`} className="grid grid-cols-[42px_1fr_auto] items-center gap-3 rounded-xl p-2 transition hover:bg-white/5">
      {img ? (
        <img src={img} alt="" loading="lazy" className="aspect-[63/88] w-[42px] rounded bg-[#1b2058] object-cover" />
      ) : (
        <span className="aspect-[63/88] w-[42px] rounded bg-[#1b2058]" />
      )}
      <span className="min-w-0">
        <span className="block break-words text-sm font-semibold">{card.name}</span>
        <span className="block break-words text-xs text-muted">
          {card.set.name} · {card.number}
        </span>
      </span>
      <span className="text-right">
        <small className="block text-muted">{dateTime(card.price?.capturedAt ?? card.priceCheckedAt)}</small>
        <span className={`tnum block font-mono text-sm ${card.price?.median ? 'font-bold' : 'text-dim'}`}>{priceLabel(card)}</span>
        {valueLabel ? <span className="text-xs text-muted">{valueLabel}</span> : <Change value={value} />}
      </span>
    </Link>
  );
}
