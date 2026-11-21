import type DatabaseType from 'better-sqlite3';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { hashKode, safeEqualHex } from './kode';

export interface Health {
  registry: string;
  chainId: number;
}

export interface AppOptions {
  db: DatabaseType.Database;
  webOrigin: string;
  health: Health;
  rateLimit?: { max: number; windowMs: number };
  log?: boolean; // default true; set false di uji
}

interface Row {
  nomor: string;
  kode_hash: string;
  credential: string;
}

// Server API mode resmi (F8a, PRD bagian 4). Hanya baca; penulisan lewat CLI `publish`.
export function createApp(opts: AppOptions): Hono {
  const max = opts.rateLimit?.max ?? 30;
  const windowMs = opts.rateLimit?.windowMs ?? 60_000;
  const doLog = opts.log !== false;
  const hits = new Map<string, { count: number; start: number }>();
  const stmt = opts.db.prepare('SELECT nomor, kode_hash, credential FROM transcripts WHERE nomor = ?');

  // Log tanpa data pribadi: hanya waktu, status, dan 4 karakter pertama nomor.
  const log = (status: number, nomor = '----') => {
    if (doLog) console.log(`${new Date().toISOString()} ${status} ${nomor.slice(0, 4)}`);
  };

  const app = new Hono();

  // CORS hanya dari domain web.
  app.use('/api/*', cors({ origin: opts.webOrigin, allowHeaders: ['X-Kode', 'Content-Type'] }));

  // Batas laju per IP.
  app.use('/api/*', async (c, next) => {
    const ip = (c.req.header('x-forwarded-for')?.split(',')[0] ?? 'unknown').trim();
    const now = Date.now();
    const e = hits.get(ip);
    if (!e || now - e.start > windowMs) {
      hits.set(ip, { count: 1, start: now });
    } else {
      e.count++;
      if (e.count > max) {
        log(429);
        return c.json({ error: 'rate_limited' }, 429);
      }
    }
    return next();
  });

  app.get('/api/health', (c) =>
    c.json({ ok: true, registry: opts.health.registry, chainId: opts.health.chainId }),
  );

  app.get('/api/t/:nomor', (c) => {
    const nomor = c.req.param('nomor');
    const kode = c.req.header('X-Kode') ?? '';
    const row = stmt.get(nomor) as Row | undefined;

    // 404 YANG SAMA PERSIS untuk nomor tak ada, kode kosong, atau kode salah —
    // supaya keberadaan nomor tidak bisa ditebak.
    const notFound = () => {
      log(404, nomor);
      return c.json({ error: 'not_found' }, 404);
    };
    if (!row || !kode) return notFound();
    if (!safeEqualHex(hashKode(kode), row.kode_hash)) return notFound();

    log(200, nomor);
    return c.json(JSON.parse(row.credential));
  });

  return app;
}
