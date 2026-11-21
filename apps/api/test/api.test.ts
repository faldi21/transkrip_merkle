import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { hashKode } from '../src/kode';

const NOMOR = 'UMKT-2027-1-000001';
const KODE = '7KQ2-M9XD-4TRB-HC1W';
const CREDENTIAL = JSON.stringify({ version: 'tcred/1', demo: true });

let db: Database.Database;

beforeEach(() => {
  db = new Database(':memory:');
  db.exec(`CREATE TABLE transcripts (
    nomor TEXT PRIMARY KEY, kode_hash TEXT NOT NULL, credential TEXT NOT NULL,
    batch_root TEXT NOT NULL, created_at TEXT NOT NULL)`);
  db.prepare(
    'INSERT INTO transcripts VALUES (?,?,?,?,?)',
  ).run(NOMOR, hashKode(KODE), CREDENTIAL, '0xabc', new Date().toISOString());
});
afterEach(() => db.close());

function makeApp(rateMax = 1000) {
  return createApp({
    db,
    webOrigin: 'http://localhost:5173',
    health: { registry: '0xReg', chainId: 84532 },
    rateLimit: { max: rateMax, windowMs: 60_000 },
    log: false,
  });
}

describe('API mode resmi (F8a)', () => {
  it('/api/health → 200 ok', async () => {
    const res = await makeApp().request('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, chainId: 84532 });
  });

  it('nomor + kode benar → 200 kredensial', async () => {
    const res = await makeApp().request(`/api/t/${NOMOR}`, { headers: { 'X-Kode': KODE } });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ version: 'tcred/1' });
  });

  it('kode diterima tanpa strip / huruf kecil', async () => {
    const res = await makeApp().request(`/api/t/${NOMOR}`, {
      headers: { 'X-Kode': '7kq2m9xd4trbhc1w' },
    });
    expect(res.status).toBe(200);
  });

  it('S12: kode salah → 404, identik dengan nomor tak ada', async () => {
    const app = makeApp();
    const wrongKode = await app.request(`/api/t/${NOMOR}`, { headers: { 'X-Kode': 'XXXX-XXXX-XXXX-XXXX' } });
    const noNomor = await app.request('/api/t/UMKT-2027-1-999999', { headers: { 'X-Kode': KODE } });
    expect(wrongKode.status).toBe(404);
    expect(noNomor.status).toBe(404);
    expect(await wrongKode.json()).toEqual(await noNomor.json());
  });

  it('tanpa header X-Kode → 404 (keberadaan nomor tak bocor)', async () => {
    const res = await makeApp().request(`/api/t/${NOMOR}`);
    expect(res.status).toBe(404);
  });

  it('S13: 429 setelah permintaan ke-30 dari satu IP', async () => {
    const app = makeApp(30);
    const headers = { 'X-Kode': KODE, 'x-forwarded-for': '203.0.113.9' };
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) {
      const res = await app.request(`/api/t/${NOMOR}`, { headers });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
    expect(statuses[30]).toBe(429);
  });
});
