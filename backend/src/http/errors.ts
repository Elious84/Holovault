import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { logger } from '../logger.ts';

const log = logger('http');

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = 'error',
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Ressource') => new ApiError(404, `${what} introuvable`, 'not_found');

/** Valide une entrée avec zod ; renvoie 400 avec le détail des champs en cas d'erreur. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const fields = Object.fromEntries(r.error.issues.map((i) => [i.path.join('.') || '_', i.message]));
    throw new ApiError(400, 'Données invalides', 'validation', fields);
  }
  return r.data;
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ error: err.message, code: err.code, details: err.details });
  }
  const status = (err as { status?: number; statusCode?: number }).status ?? (err as { statusCode?: number }).statusCode;
  if (status && status >= 400 && status < 500) {
    return res.status(status).json({ error: (err as Error).message || 'Requête invalide', code: 'bad_request' });
  }
  log.error(`${req.method} ${req.path}`, err);
  res.status(500).json({ error: 'Erreur interne du serveur', code: 'internal' });
}
