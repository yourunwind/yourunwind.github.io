/**
 * FitStreak server — optional. The app is fully usable as static files; this
 * adds the AI coach endpoint and short-lived device-sync codes, and serves the
 * built client. `--dev` mounts Vite in middleware mode for hot reload.
 *
 *   npm run dev     → http://localhost:8787 (Vite + API)
 *   npm start       → serves ./dist + API (run `npm run build` first)
 */
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { randomInt } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { sanitizeCoachInput } from '../src/lib/coach.ts';
import { aiConfigured, coachReply, COACH_MODEL } from './ai.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));

const DEV = process.argv.includes('--dev');
const PORT = Number(process.env.PORT) || 8787;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 'loopback');

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (!DEV) {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
  }
  next();
});

/* ---------------- tiny in-memory rate limiter ---------------- */
const hits = new Map<string, { count: number; reset: number }>();
function limit(max: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.path}:${req.ip}`;
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < now) hits.set(key, { count: 1, reset: now + windowMs });
    else if (++h.count > max) {
      res.status(429).json({ error: 'Too many requests — please wait a minute and try again.' });
      return;
    }
    next();
  };
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
}, 60_000).unref();

const api = express.Router();
api.use(express.json({ limit: '2mb' }));

api.get('/health', (_req, res) => {
  res.json({ ok: true, ai: aiConfigured(), model: aiConfigured() ? COACH_MODEL : null });
});

api.post('/coach', limit(12, 60_000), async (req, res) => {
  const input = sanitizeCoachInput(req.body);
  if (!input) {
    res.status(400).json({ error: 'Invalid coach request.' });
    return;
  }
  res.json(await coachReply(input));
});

/* ---------------- optional device sync (in-memory, 24h codes) ---------------- */
const SYNC_TTL_MS = 24 * 60 * 60 * 1000;
const SYNC_MAX_ENTRIES = 500;
const SYNC_MAX_BYTES = 1_500_000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const store = new Map<string, { payload: string; expiresAt: number }>();

function newCode(): string {
  let code = '';
  do {
    code = Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
  } while (store.has(code));
  return code;
}

function sweep() {
  const now = Date.now();
  for (const [k, v] of store) if (v.expiresAt < now) store.delete(k);
}
setInterval(sweep, 10 * 60_000).unref();

api.post('/sync', limit(10, 60_000), (req, res) => {
  const payload = (req.body as { payload?: unknown } | undefined)?.payload;
  if (typeof payload !== 'string' || payload.length === 0) {
    res.status(400).json({ error: 'Nothing to sync.' });
    return;
  }
  if (payload.length > SYNC_MAX_BYTES) {
    res.status(413).json({ error: 'Your data is too large to sync — export a JSON backup instead.' });
    return;
  }
  try {
    const parsed = JSON.parse(payload) as { app?: unknown };
    if (parsed.app !== 'fitstreak' && parsed.app !== 'unwind') throw new Error('bad');
  } catch {
    res.status(400).json({ error: 'Sync data must be a FitStreak backup.' });
    return;
  }
  sweep();
  if (store.size >= SYNC_MAX_ENTRIES) {
    res.status(503).json({ error: 'Sync is busy right now — try again later or use a JSON backup.' });
    return;
  }
  const code = newCode();
  const expiresAt = Date.now() + SYNC_TTL_MS;
  store.set(code, { payload, expiresAt });
  res.status(201).json({ code, expiresAt: new Date(expiresAt).toISOString() });
});

api.get('/sync/:code', limit(20, 60_000), (req, res) => {
  const code = String(req.params.code ?? '').toUpperCase();
  const entry = /^[A-Z0-9]{6,12}$/.test(code) ? store.get(code) : undefined;
  if (!entry || entry.expiresAt < Date.now()) {
    res.status(404).json({ error: 'That code was not found or has expired.' });
    return;
  }
  res.json({ payload: entry.payload });
});

api.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

api.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  void next;
  const status = typeof err === 'object' && err && 'status' in err && typeof err.status === 'number' ? err.status : 500;
  res.status(status).json({ error: status === 413 ? 'Request too large.' : status === 400 ? 'Malformed request.' : 'Server error.' });
});

app.use('/api', api);

const httpServer = createServer(app);

if (DEV) {
  const { createServer: createVite } = await import('vite');
  const vite = await createVite({
    root,
    appType: 'spa',
    server: { middlewareMode: true, hmr: { server: httpServer } },
  });
  app.use(vite.middlewares);
} else {
  const dist = path.join(root, 'dist');
  if (!existsSync(path.join(dist, 'index.html'))) {
    console.error('dist/ not found — run `npm run build` first (or `npm run dev` for development).');
    process.exit(1);
  }
  app.use(express.static(dist, { index: false, maxAge: '1h', setHeaders: (res, file) => file.includes(`${path.sep}assets${path.sep}`) && res.setHeader('Cache-Control', 'public, max-age=31536000, immutable') }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

httpServer.listen(PORT, () => {
  console.log(`FitStreak ${DEV ? '(dev) ' : ''}running at http://localhost:${PORT}`);
  console.log(aiConfigured() ? `AI coach: enabled (${COACH_MODEL})` : 'AI coach: offline mode (set ANTHROPIC_API_KEY to enable)');
});
