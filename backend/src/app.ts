// Application Express : sécurité, sessions, routes /api, images, interface compilée.
import { existsSync } from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import type { AppContext } from './context.ts';
import { csrfGuard } from './auth/sessions.ts';
import { errorHandler, notFound } from './http/errors.ts';
import { operationsRouter } from './routes/operations.ts';
import { authRouter } from './routes/auth.ts';
import { cardsRouter } from './routes/cards.ts';
import { marketRouter } from './routes/market.ts';
import { imagesRouter, systemRouter } from './routes/system.ts';
import { watchlistRouter } from './routes/watchlist.ts';

export function createApp(ctx: AppContext) {
  const app = express();
  // Derrière Render (+ Netlify) : l'IP du visiteur sert à limiter les tentatives de connexion
  app.set('trust proxy', ctx.config.TRUST_PROXY || 'loopback');
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          imgSrc: ["'self'", 'data:'],
          styleSrc: ["'self'", "'unsafe-inline'"],
          fontSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  app.use(ctx.sessions.load());

  const api = express.Router();
  api.use(csrfGuard([ctx.config.APP_ORIGIN, `http://localhost:${ctx.config.PORT}`, `http://127.0.0.1:${ctx.config.PORT}`]));
  api.use(systemRouter(ctx));
  api.use(cardsRouter(ctx));
  api.use(marketRouter(ctx));
  api.use(operationsRouter(ctx));
  api.use(authRouter(ctx));
  api.use(watchlistRouter(ctx));
  api.use(() => {
    throw notFound('Route');
  });
  app.use('/api', api);
  app.use(imagesRouter(ctx));

  // En production, le backend sert aussi l'interface compilée (frontend/dist)
  const dist = ctx.config.FRONTEND_DIST;
  if (existsSync(path.join(dist, 'index.html'))) {
    app.use(express.static(dist, { index: false, maxAge: '7d', setHeaders: (res, p) => p.endsWith('.html') && res.setHeader('Cache-Control', 'no-cache') }));
    app.get(/^(?!\/api\/|\/img).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
