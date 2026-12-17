import { createHash } from 'node:crypto';
export const fingerprint = (card: string, id: string, title: string) =>
  createHash('sha256')
    .update(JSON.stringify([card, id, title]))
    .digest('hex');
