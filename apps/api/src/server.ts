import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { serve } from '@hono/node-server';
import Database from 'better-sqlite3';
import { createApp } from './app';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

function loadHealth(): { registry: string; chainId: number } {
  try {
    const raw = JSON.parse(
      readFileSync(join(REPO_ROOT, 'deployments', 'base-sepolia.json'), 'utf8'),
    ) as { registry: string; chainId: number };
    return { registry: raw.registry, chainId: raw.chainId };
  } catch {
    return { registry: '0x0000000000000000000000000000000000000000', chainId: 84532 };
  }
}

const dbPath = process.env.DB_PATH ?? join(REPO_ROOT, 'apps', 'api', 'data.sqlite');
const webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:5173';
const port = Number(process.env.PORT ?? 8787);

const db = new Database(dbPath, { readonly: true, fileMustExist: true });
const app = createApp({ db, webOrigin, health: loadHealth() });

console.log(`[api] db=${dbPath} origin=${webOrigin} port=${port}`);
serve({ fetch: app.fetch, port });
