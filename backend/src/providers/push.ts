import * as webpush from 'web-push';
import { z } from 'zod';
import type { Config } from '../config.ts';
export const endpoint = z
  .string()
  .max(2048)
  .url()
  .refine((s) => {
    const u = new URL(s);
    return (
      !u.username &&
      !u.password &&
      !u.port &&
      u.protocol === 'https:' &&
      ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(u.hostname) &&
      u.pathname.length > 1
    );
  });
export const subscription = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}$/), auth: z.string().regex(/^[A-Za-z0-9_-]{22}$/) }),
});
export function pushProvider(c: Config) {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_EMAIL: email } = c;
  if (!publicKey || !privateKey || !email || c.DEMO_MODE) return null;
  return {
    publicKey,
    send: async (sub: z.infer<typeof subscription>) => {
      await webpush.sendNotification(sub, 'HoloVault', { TTL: 900, timeout: 10000, vapidDetails: { subject: 'mailto:' + email, publicKey, privateKey } });
    },
  };
}
