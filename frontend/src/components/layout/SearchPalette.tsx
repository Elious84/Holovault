// Recherche globale (touche / ou Ctrl+K) : catalogue suivi + catalogue français complet de TCGdex.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSearch } from '../../api/queries';
import { cardImage } from '../../lib/images';
import { priceLabel } from '../../lib/format';
import { Spinner } from '../ui/primitives';

function useDebounced<T>(v: T, ms: number) {
  const [d, setD] = useState(v);
  useEffect(() => {
    const t = setTimeout(() => setD(v), ms);
    return () => clearTimeout(t);
  }, [v, ms]);
  return d;
}

export function SearchPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState('');
  const dq = useDebounced(q.trim(), 250);
  const search = useSearch(dq);
  const navigate = useNavigate();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      setQ('');
    }
    if (!open && d.open) d.close();
  }, [open]);

  const go = (id: string) => {
    onClose();
    navigate(`/carte/${encodeURIComponent(id)}`);
  };
  const local = search.data?.local ?? [];
  const remote = search.data?.remote ?? [];

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
      aria-label="Rechercher une carte"
      className="m-auto mt-[9vh] w-[min(720px,94vw)] bg-transparent p-0 text-ink backdrop:bg-[rgb(4_6_20/0.72)] backdrop:backdrop-blur-sm"
    >
      <div className="overflow-hidden rounded-3xl border border-line-2 bg-panel-solid shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line px-5 py-4 text-muted">
          <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
            <path fill="currentColor" d="M10 2a8 8 0 0 1 6.32 12.9l5.39 5.4-1.41 1.4-5.4-5.39A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" />
          </svg>
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Dracaufeu, Noctali, Pikachu, « 151 »…"
            className="flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-dim"
            aria-label="Nom de la carte"
          />
          {search.isFetching && <Spinner />}
          <kbd className="rounded-md border border-line-2 px-1.5 font-mono text-[11px]">Échap</kbd>
        </div>
        <div className="max-h-[62vh] overflow-auto p-3">
          {dq.length < 2 ? (
            <p className="px-4 py-8 text-center text-sm text-muted">Cherche une carte par son nom français, son extension ou son numéro.</p>
          ) : search.isError ? (
            <p className="px-4 py-8 text-center text-sm text-down">Recherche impossible pour le moment.</p>
          ) : (
            <>
              {local.length > 0 && <h3 className="px-2 pt-1 pb-2 text-xs font-bold tracking-wider text-muted uppercase">Cartes suivies</h3>}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-2.5">
                {local.map((c) => (
                  <button key={c.id} onClick={() => go(c.id)} className="grid gap-1.5 rounded-xl p-2 text-left transition hover:-translate-y-0.5 hover:bg-white/5 focus-visible:bg-white/5">
                    <Thumb src={cardImage(c.image)} />
                    <span className="truncate text-xs font-semibold">{c.name}</span>
                    <span className="truncate text-[11px] text-muted">
                      {c.set.name} · {priceLabel(c)}
                    </span>
                  </button>
                ))}
              </div>
              {remote.length > 0 && <h3 className="px-2 pt-4 pb-2 text-xs font-bold tracking-wider text-muted uppercase">Autres cartes en français (non suivies)</h3>}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-2.5">
                {remote.map((c) => (
                  <button key={c.id} onClick={() => go(c.id)} className="grid gap-1.5 rounded-xl p-2 text-left transition hover:-translate-y-0.5 hover:bg-white/5 focus-visible:bg-white/5">
                    <Thumb src={cardImage(c.image)} />
                    <span className="truncate text-xs font-semibold">{c.name}</span>
                    <span className="truncate text-[11px] text-muted">{c.id}</span>
                  </button>
                ))}
              </div>
              {search.data?.remoteError && <p className="px-2 pt-3 text-xs text-ember">{search.data.remoteError}</p>}
              {search.isSuccess && !local.length && !remote.length && <p className="px-4 py-8 text-center text-sm text-muted">Aucune carte trouvée.</p>}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

function Thumb({ src }: { src: string | null }) {
  return src ? <img src={src} alt="" loading="lazy" className="aspect-[63/88] w-full rounded-md bg-[#1b2058] object-cover" /> : <span className="grid aspect-[63/88] w-full place-items-center rounded-md bg-[#1b2058] text-[10px] text-dim">Sans visuel FR</span>;
}
