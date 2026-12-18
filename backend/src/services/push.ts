import type { pushRepo } from '../repos/pushRepo.ts';
import { subscription, type pushProvider } from '../providers/push.ts';
import { pool } from '../providers/http.ts';
export async function flushPush(repo: ReturnType<typeof pushRepo>, provider: NonNullable<ReturnType<typeof pushProvider>>) {
  await pool(await repo.claim(), 4, async (row) => {
    try {
      await provider.send(subscription.parse({ endpoint: row.endpoint, keys: JSON.parse(row.keys_json) }));
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 410 || status === 404 || status === 400) await repo.remove(row.user_id, row.endpoint);
      else await repo.mark(row.user_id, row.endpoint);
    }
  });
}
