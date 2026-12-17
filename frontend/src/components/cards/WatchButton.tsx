// Ajout / retrait d'une carte dans la collection du compte connecté.
import { useNavigate } from 'react-router-dom';
import { useMe, useWatchlist, useWatchMutations } from '../../api/queries';
import { Button } from '../ui/primitives';
import { cx } from '../ui/cx';
import { useToast } from '../ui/Toasts';
import { ApiError } from '../../api/client';

const Heart = () => (
  <svg viewBox="0 0 24 24" className="size-[17px]" aria-hidden>
    <path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.1 5.2 3 1.6-1.9 3.1-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z" />
  </svg>
);

export function WatchButton({ cardId, compact }: { cardId: string; compact?: boolean }) {
  const me = useMe();
  const user = me.data?.user;
  const list = useWatchlist(Boolean(user));
  const { save, remove } = useWatchMutations();
  const toast = useToast();
  const navigate = useNavigate();
  const on = Boolean(list.data?.items.some((w) => w.card_id === cardId));
  const busy = save.isPending || remove.isPending;

  const toggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast('Connecte-toi pour suivre des cartes', '🔒');
      navigate('/connexion', { state: { from: `/carte/${cardId}` } });
      return;
    }
    try {
      if (on) {
        await remove.mutateAsync(cardId);
        toast('Retirée de ta collection', '💨');
      } else {
        await save.mutateAsync({ id: cardId, patch: {} });
        toast('Ajoutée à ta collection', '⭐');
      }
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Action impossible', '⚠️', 'error');
    }
  };

  if (compact) {
    return (
      <button
        onClick={toggle}
        disabled={busy}
        aria-pressed={on}
        aria-label={on ? 'Retirer de ma collection' : 'Ajouter à ma collection'}
        className={cx('grid size-9 place-items-center rounded-full border backdrop-blur transition hover:scale-110', on ? 'border-ball bg-ball' : 'border-line-2 bg-night/70')}
      >
        <Heart />
      </button>
    );
  }
  return (
    <Button variant={on ? 'ghost' : 'primary'} onClick={toggle} disabled={busy} aria-pressed={on} className="w-full">
      <Heart /> {on ? 'Dans ma collection' : 'Suivre cette carte'}
    </Button>
  );
}
