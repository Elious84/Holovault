import nodemailer from 'nodemailer';
import type { Config } from '../config.ts';
export function createMailer(c: Config) {
  if (c.DEMO_MODE || !c.SMTP_HOST || !c.SMTP_FROM) return null;
  const smtp = nodemailer.createTransport({
    host: c.SMTP_HOST,
    port: c.SMTP_PORT,
    secure: c.SMTP_PORT === 465,
    requireTLS: true,
    auth: c.SMTP_USER ? { user: c.SMTP_USER, pass: c.SMTP_PASS } : undefined,
    connectionTimeout: 10000,
    socketTimeout: 15000,
  });
  return async (to: string, text: string) => {
    await smtp.sendMail({ from: c.SMTP_FROM, to, subject: 'HoloVault · Alerte de marché FR', text });
  };
}
