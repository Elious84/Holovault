// Requêtes et mutations (TanStack Query) : cache, chargement, erreurs et rafraîchissement centralisés.
import { useInfiniteQuery, keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, qs } from './client';
import type { CardDetail, CardRow, CompareSeries, Forecast, HistoryPoint, IndexPoint, Meta, Overview, Period, Segment, Status, User, WatchItem } from './types';

/** Clés « marché » : invalidées à chaque cycle de relevé, sans toucher au compte ni à la collection. */
export const useQuality = () =>
  useQuery({
    queryKey: ['quality'],
    queryFn: () => api<{ cards: number; received: number; accepted: number; incomplete: number }>('/api/quality'),
    refetchInterval: 60000,
  });
export const MARKET_KEYS = [
  'quality',
  'alerts',
  'opportunities',
  'deals',
  'overview',
  'cards',
  'card',
  'history',
  'forecast',
  'index',
  'compare',
  'meta',
  'watchlist',
] as const;

export interface CardFilters {
  segment?: Segment;
  confidence?: number;
  q?: string;
  rarity?: string;
  set?: string;
  type?: string;
  signal?: string;
  min?: number;
  max?: number;
  priced?: '0' | '1';
  sort?: string;
  limit?: number;
  offset?: number;
  ids?: string;
}

export const useStatus = () => useQuery({ queryKey: ['status'], queryFn: () => api<Status>('/api/status'), refetchInterval: 60_000 });
export const useMeta = () => useQuery({ queryKey: ['meta'], queryFn: () => api<Meta>('/api/meta'), staleTime: 10 * 60_000 });
export const useOverview = (movers: '24h' | '7d' | '30d') =>
  useQuery({
    queryKey: ['overview', movers],
    refetchInterval: 300000,
    queryFn: () => api<Overview>(`/api/market/overview${qs({ movers })}`),
    placeholderData: keepPreviousData,
  });
export const useMarketIndex = (period: Period) =>
  useQuery({ queryKey: ['index', period], refetchInterval: 300000, queryFn: () => api<{ points: IndexPoint[] }>(`/api/market/index${qs({ period })}`) });
export const useCards = (f: CardFilters, enabled = true) =>
  useQuery({
    queryKey: ['cards', f],
    queryFn: () => api<{ total: number; items: CardRow[] }>(`/api/cards${qs({ ...f })}`),
    placeholderData: keepPreviousData,
    enabled,
  });
export const useExplorer = (filters: CardFilters, enabled: boolean) =>
  useInfiniteQuery({
    queryKey: ['cards', 'explore', filters],
    enabled,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => api<{ items: CardRow[]; total: number }>('/api/cards' + qs({ ...filters, offset: pageParam }), { signal }),
    getNextPageParam: (last, _pages, offset) => (last.items.length && offset + last.items.length < last.total ? offset + last.items.length : undefined),
    select: (data) => ({ items: data.pages.flatMap((p) => p.items), total: data.pages[0]?.total ?? 0 }),
  });
export const useCard = (id: string) =>
  useQuery({
    queryKey: ['card', id],
    queryFn: () => api<CardDetail>(`/api/cards/${encodeURIComponent(id)}`),
    // Relevé à la demande en cours : on revient chercher le résultat (secours si le flux temps réel est coupé)
    refetchInterval: (q) => (q.state.data?.refreshing ? 2500 : 300000),
  });
export const useHistory = (id: string, segment: Segment, period: Period) =>
  useQuery({
    queryKey: ['history', id, segment, period],
    queryFn: () => api<{ points: HistoryPoint[]; change: number | null }>(`/api/cards/${encodeURIComponent(id)}/history${qs({ segment, period })}`),
    refetchInterval: 300000,
  });
export const useForecast = (id: string, segment: Segment) =>
  useQuery({
    queryKey: ['forecast', id, segment],
    refetchInterval: 300000,
    queryFn: () => api<Forecast>(`/api/cards/${encodeURIComponent(id)}/forecast${qs({ segment })}`),
  });
export const useCompare = (ids: string[], period: Period, segment: Segment = 'raw') =>
  useQuery({
    queryKey: ['compare', ids, period, segment],
    queryFn: () => api<{ series: CompareSeries[] }>(`/api/compare${qs({ ids: ids.join(','), period, segment })}`),
    refetchInterval: (q) => (q.state.data?.series.some((s) => s.refreshing) ? 2500 : 300000),
    enabled: ids.length > 0,
  });
export const useSearch = (q: string) =>
  useQuery({
    queryKey: ['search', q],
    queryFn: ({ signal }) =>
      api<{ local: CardRow[]; remote: { id: string; name: string; localId: string; image: string | null }[]; remoteError: string | null }>(
        `/api/search${qs({ q })}`,
        { signal },
      ),
    enabled: q.trim().length >= 2,
    staleTime: 60_000,
  });

// ── Compte
export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api<{ user: User | null }>('/api/auth/me'), staleTime: Infinity });

export function useAuthMutations() {
  const qc = useQueryClient();
  const onAuth = (d: { user: User }) => {
    qc.setQueryData(['me'], { user: d.user });
    qc.invalidateQueries({ queryKey: ['watchlist'] });
    qc.invalidateQueries({ queryKey: ['card'] });
  };
  return {
    login: useMutation({
      mutationFn: (b: { email: string; password: string }) => api<{ user: User }>('/api/auth/login', { method: 'POST', body: b }),
      onSuccess: onAuth,
    }),
    register: useMutation({
      mutationFn: (b: { email: string; password: string; displayName: string }) => api<{ user: User }>('/api/auth/register', { method: 'POST', body: b }),
      onSuccess: onAuth,
    }),
    logout: useMutation({
      mutationFn: () => api('/api/auth/logout', { method: 'POST', body: {} }),
      onSuccess: () => {
        qc.setQueryData(['me'], { user: null });
        qc.removeQueries({ queryKey: ['watchlist'] });
        qc.removeQueries({ queryKey: ['alerts'] });
        qc.invalidateQueries({ queryKey: ['card'] });
      },
    }),
    updateProfile: useMutation({
      mutationFn: (b: { displayName?: string; email?: string; currentPassword?: string }) => api<{ user: User }>('/api/me', { method: 'PATCH', body: b }),
      onSuccess: (d) => qc.setQueryData(['me'], { user: d.user }),
    }),
    changePassword: useMutation({ mutationFn: (b: { currentPassword: string; newPassword: string }) => api('/api/me/password', { method: 'POST', body: b }) }),
    deleteAccount: useMutation({
      mutationFn: (b: { password: string }) => api('/api/me', { method: 'DELETE', body: b }),
      onSuccess: () => {
        qc.setQueryData(['me'], { user: null });
        qc.removeQueries({ queryKey: ['watchlist'] });
        qc.removeQueries({ queryKey: ['alerts'] });
      },
    }),
  };
}

// ── Collection
export interface WatchEntry extends WatchItem {
  card: CardRow | null;
  segmentPrice: CardRow['price'];
}
export const useWatchlist = (enabled: boolean) => useQuery({ queryKey: ['watchlist'], queryFn: () => api<{ items: WatchEntry[] }>('/api/me/watchlist'), enabled });

export interface WatchPatch {
  segment?: Segment;
  buyPrice?: number | null;
  quantity?: number;
  alertBelow?: number | null;
  note?: string | null;
}
export function useWatchMutations() {
  const qc = useQueryClient();
  const done = () => {
    qc.invalidateQueries({ queryKey: ['watchlist'] });
    qc.invalidateQueries({ queryKey: ['card'] });
  };
  return {
    save: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: WatchPatch }) => api(`/api/me/watchlist/${encodeURIComponent(id)}`, { method: 'PUT', body: patch }),
      onSuccess: done,
    }),
    remove: useMutation({ mutationFn: (id: string) => api(`/api/me/watchlist/${encodeURIComponent(id)}`, { method: 'DELETE' }), onSuccess: done }),
    importV1: useMutation({
      mutationFn: (items: { id: string; buy?: number | null; qty?: number; alert?: number | null }[]) =>
        api<{ imported: number; failed: string[] }>('/api/me/watchlist/import', { method: 'POST', body: { items } }),
      onSuccess: done,
    }),
  };
}

export interface Deal {
  image: string | null;
  verified_at: string | null;
  shipping: number | null;
  delivery_zip: string | null;
  confidence: import('./types').Confidence | null;
  card_id: string;
  item_id: string;
  name: string;
  title: string;
  extension: string;
  segment: Segment;
  url: string;
  price: number;
  median: number;
  offers: number;
  discount: number;
  captured_at: string;
}
export const useDeals = (params: string) =>
  useQuery({ queryKey: ['deals', params], queryFn: () => api<{ items: Deal[] }>('/api/deals?' + params), refetchInterval: 60000 });
type Picks = Record<'top' | 'momentum' | 'value' | 'hot', { card: CardRow; discount: number | null }[]>;
export const useOpportunities = (filters: Record<string, string>) =>
  useQuery({ queryKey: ['opportunities', filters], queryFn: () => api<Picks>('/api/opportunities' + qs(filters)) });

interface Alerts {
  items: {
    card_id: string;
    event_key: string;
    segment: Segment;
    created_at: string;
    name: string;
    price: number | null;
    threshold: number | null;
    url: string | null;
    seen: number;
  }[];
  unread: number;
  email: boolean;
  smtp: boolean;
}
export const useAlerts = (user?: number) =>
  useQuery({ queryKey: ['alerts', user], queryFn: () => api<Alerts>('/api/me/alerts'), enabled: !!user, refetchInterval: 60000 });
export function useAlertSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { email?: boolean; read?: boolean }) => api('/api/me/alerts', { method: 'PATCH', body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts'] }),
  });
}
