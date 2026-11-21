import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import { credentialSchema } from 'core';
import type { Flags } from './args';
import { requireString } from './args';
import { hashKode } from './kode';

// Skema tabel transcripts (F8a, PRD bagian 4). Server hanya membaca; penulisan lewat CLI ini.
export function ensureSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS transcripts (
      nomor      TEXT PRIMARY KEY,
      kode_hash  TEXT NOT NULL,
      credential TEXT NOT NULL,
      batch_root TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);
}

// Baca codes.csv (nomor,nim,kode) -> peta nomor->kode.
export function readCodes(batchDir: string): Map<string, string> {
  const raw = readFileSync(join(batchDir, 'codes.csv'), 'utf8').trim();
  const lines = raw.split('\n').slice(1); // lewati header
  const map = new Map<string, string>();
  for (const line of lines) {
    const [nomor, , kode] = line.split(',');
    if (nomor && kode) map.set(nomor, kode);
  }
  return map;
}

// Masukkan kredensial + hash kode ke basis data. Mengembalikan jumlah baris.
export function publishBatch(batchDir: string, dbPath: string): number {
  const codes = readCodes(batchDir);
  const credDir = join(batchDir, 'credentials');
  const files = readdirSync(credDir).filter((f) => f.endsWith('.json'));

  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  try {
    ensureSchema(db);
    const stmt = db.prepare(
      `INSERT INTO transcripts (nomor, kode_hash, credential, batch_root, created_at)
       VALUES (@nomor, @kode_hash, @credential, @batch_root, @created_at)
       ON CONFLICT(nomor) DO UPDATE SET
         kode_hash = excluded.kode_hash,
         credential = excluded.credential,
         batch_root = excluded.batch_root,
         created_at = excluded.created_at`,
    );
    const now = new Date().toISOString();
    let n = 0;
    const insertAll = db.transaction((rows: Record<string, string>[]) => {
      for (const r of rows) stmt.run(r);
    });
    const rows: Record<string, string>[] = [];
    for (const f of files) {
      const cred = credentialSchema.parse(JSON.parse(readFileSync(join(credDir, f), 'utf8')));
      const nomorLeaf = cred.leaves.find((l) => l.key === 'attr:nomor');
      if (!nomorLeaf) throw new Error(`kredensial ${f} tidak memuat attr:nomor (terbitkan ulang dengan F8a).`);
      const nomor = JSON.parse(nomorLeaf.value) as string;
      const kode = codes.get(nomor);
      if (!kode) throw new Error(`kode untuk nomor ${nomor} tidak ada di codes.csv.`);
      rows.push({
        nomor,
        kode_hash: hashKode(kode),
        credential: JSON.stringify(cred),
        batch_root: cred.batch.root,
        created_at: now,
      });
      n++;
    }
    insertAll(rows);
    return n;
  } finally {
    db.close();
  }
}

export function runPublish(flags: Flags): void {
  const batchDir = requireString(flags, 'batch');
  const dbPath = requireString(flags, 'db');
  const n = publishBatch(batchDir, dbPath);
  console.log(`publish: ${n} transkrip dimasukkan ke ${dbPath}`);
}
