import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { api } from '../api/client';
import { useMe } from '../api/queries';
import { Skeleton, ErrorState, Button } from '../components/ui/primitives';
export function Remote<T>({ path, children }: { path: string; children: (value: T, reload: () => void) => ReactNode }) {
  const me = useMe();
  const q = useQuery({ queryKey: [path, me.data?.user?.id], queryFn: ({ signal }) => api<T>(path, { signal }), enabled: !!me.data, gcTime: 0, retry: false });
  if (me.isError) return <ErrorState error={me.error} retry={() => me.refetch()} />;
  if (q.isError) return <ErrorState error={q.error} retry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-56" />;
  return (
    <div className="space-y-4">
      {children(q.data, () => void q.refetch())}
      <Button disabled={q.isFetching} onClick={() => q.refetch()}>
        Actualiser
      </Button>
    </div>
  );
}
