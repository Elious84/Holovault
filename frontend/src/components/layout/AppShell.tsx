// Structure de l'application : barre supérieure, fraîcheur des données, recherche, navigation mobile, pied de page.
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAlerts, useMe, useStatus } from '../../api/queries';
import { useMarketEvents } from '../../hooks/useMarketEvents';
import { ago, dateTime } from '../../lib/format';
import { cx } from '../ui/cx';
import { SearchPalette } from './SearchPalette';

const NAV = [
  { to: '/', label: 'Marché', icon: '📈', end: true },
  { to: '/explorer', label: 'Explorer', icon: '🧭' },
  { to: '/comparer', label: 'Comparer', icon: '⚖️' },
  { to: '/bonnes-affaires', label: 'Affaires', icon: '🏷️' },
  { to: '/collection', label: 'Collection', icon: '⭐' },
];

function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function Freshness() {
  const { connected } = useMarketEvents();
  const status = useStatus();
  const now = useNow();
  const s = status.data;
  const last = s?.data.lastSnapshotAt ?? null;
  const tone = !s ? 'dim' : !s.ebay.configured ? 'warn' : s.providers.some((p) => p.provider === 'ebay_fr' && p.paused_until && p.paused_until > new Date().toISOString()) ? 'warn' : 'ok';
  const text = !s ? 'Connexion…' : !s.ebay.configured ? 'Prix demandés FR non configurés' : last ? `Prix demandés FR · ${ago(last, now)}` : 'Premier relevé en attente';
  return (
    <Link
      to="/sources"
      title={s ? `Dernier relevé : ${dateTime(last)} · relevé toutes les ${s.refreshMinutes} min${connected ? ' · mises à jour en direct' : ''}` : undefined}
      className="hidden items-center gap-2 rounded-full border border-line bg-white/5 px-3 py-1.5 text-[13px] text-muted transition hover:border-line-2 hover:text-ink xl:flex"
    >
      <span
        className={cx('size-2 rounded-full', tone === 'ok' && 'bg-up shadow-[0_0_10px_var(--color-up)]', tone === 'warn' && 'bg-ember', tone === 'dim' && 'bg-dim', connected && tone === 'ok' && 'animate-[pulse-dot_1.8s_infinite]')}
      />
      {text}
    </Link>
  );
}

function AccountLink() {
  const me = useMe();
  const user = me.data?.user;
  if (me.isLoading) return <span className="skeleton h-9 w-28 rounded-full" aria-hidden />;
  return (
    <NavLink
      to={user ? '/compte' : '/connexion'}
      className="flex items-center gap-2 rounded-full border border-line-2 bg-white/5 py-1 pr-3 pl-1 text-sm font-semibold transition hover:bg-white/10"
    >
      <span className="grid size-7 place-items-center rounded-full bg-volt font-display text-sm text-[#1a1300]">{user ? user.display_name.slice(0, 1).toUpperCase() : '?'}</span>
      <span className="hidden max-w-24 truncate xl:inline">{user ? user.display_name : 'Connexion'}</span>
    </NavLink>
  );
}

/** Démonstration : rappel permanent que les courbes passées sont simulées. */
function DemoBanner() {
  const s = useStatus().data;
  if (!s?.demo) return null;
  return (
    <div role="note" className="border-b border-volt/40 bg-volt/15 px-4 py-2 text-center text-[13px] leading-snug text-ink">
      <strong className="text-volt">Démonstration</strong> · prix actuels réels (eBay.fr, cartes en français), <strong>historique des 12 mois simulé</strong> pour
      montrer les courbes et prévisions · compte démo : <span className="font-mono">demo@holovault.test</span> / <span className="font-mono">holovault-demo</span>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const unread=useAlerts(useMe().data?.user?.id).data?.unread;
  const badge=unread?<span className="text-ember" aria-label={unread+' notifications non lues'}> ●</span>:null;
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.matches?.('input, textarea, select');
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-volt focus:px-3 focus:py-2 focus:text-[#1a1300]">
        Aller au contenu
      </a>
      <DemoBanner />
      <header className="sticky top-0 z-40 border-b border-line bg-night/75 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex max-w-[1480px] items-center gap-3 px-4 py-3 md:gap-4 md:px-8 lg:gap-6">
          <Link to="/" className="group flex items-center gap-2.5" aria-label="HoloVault, accueil">
            <span className="pokeball size-[30px] transition-transform duration-700 group-hover:rotate-[360deg]" />
            <span className="font-display text-[26px] tracking-wide">
              Holo<span className="text-volt [text-shadow:0_0_18px_rgb(255_210_63/0.5)]">Vault</span>
            </span>
            <span className="hidden rounded-md border border-line-2 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-muted sm:inline">FR</span>
          </Link>
          <nav aria-label="Navigation principale" className="hidden gap-1 lg:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end={n.end}
                className={({ isActive }) =>
                  cx('rounded-full px-3 py-2 text-[14px] xl:px-4 font-semibold transition', isActive ? 'bg-volt text-[#1a1300] shadow-[0_6px_24px_-6px_rgb(255_210_63/0.7)]' : 'text-muted hover:bg-white/5 hover:text-ink')
                }
              >
                <span>{n.label}{n.to==='/collection'&&badge}</span>
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2.5">
            <Freshness />
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2.5 rounded-full border border-line bg-white/5 py-2 pr-2.5 pl-3.5 text-muted transition hover:border-line-2 hover:bg-white/10"
              aria-label="Rechercher une carte"
            >
              <svg viewBox="0 0 24 24" className="size-[18px]" aria-hidden>
                <path fill="currentColor" d="M10 2a8 8 0 0 1 6.32 12.9l5.39 5.4-1.41 1.4-5.4-5.39A8 8 0 1 1 10 2zm0 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z" />
              </svg>
              <span className="hidden text-sm 2xl:inline">Rechercher une carte…</span>
              <kbd className="hidden rounded-md border border-line-2 bg-black/25 px-1.5 font-mono text-[11px] xl:inline">/</kbd>
            </button>
            <AccountLink />
          </div>
        </div>
      </header>

      <main id="contenu" className="mx-auto w-full max-w-[1480px] flex-1 px-4 pt-7 pb-28 md:px-8 lg:pb-16">
        <p className="mb-4 text-xs text-muted">Cotes eBay.fr · prix demandés hors port en euros · aucune vente conclue vérifiée · aucun conseil financier</p>
        {children}
      </main>

      <footer className="border-t border-line px-5 pt-7 pb-28 text-center text-[13px] text-muted lg:pb-10">
        <p>
          Prix : <b className="text-ink">eBay.fr</b> (prix demandés hors port, annonces actives à prix fixe pour des articles en France, cartes en français) · Catalogue et visuels : <b className="text-ink">TCGdex</b> ·{' '}
          <Link to="/methode" className="text-volt hover:underline">
            Méthode
          </Link>{' '}
          ·{' '}
          <Link to="/sources" className="text-volt hover:underline">
            État des sources
          </Link>
        </p>
        <p className="mt-1 text-dim">Projet de fan non officiel, sans lien avec The Pokémon Company, Nintendo, eBay ou TCGdex. Les analyses ne sont pas des conseils financiers.</p>
      </footer>

      <nav aria-label="Navigation mobile" className="fixed bottom-3 left-1/2 z-50 flex w-[96%] max-w-md -translate-x-1/2 gap-1 rounded-full border border-line-2 bg-[rgb(15_20_55/0.92)] p-1.5 shadow-2xl backdrop-blur-xl lg:hidden">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) => cx('flex flex-col items-center rounded-full flex-1 px-1 py-1.5 text-[10px] font-bold', isActive ? 'bg-volt text-[#1a1300]' : 'text-muted')}
          >
            <span aria-hidden className="text-base leading-tight">
              {n.icon}
            </span>
            <span>{n.label}{n.to==='/collection'&&badge}</span>
          </NavLink>
        ))}
      </nav>

      <SearchPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
