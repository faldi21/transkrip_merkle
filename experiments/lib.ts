// Helper bersama untuk eksperimen F6 (E1, E2, E3). Lihat docs/PRD.md bagian 10.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  credentialSchema,
  issueBatch,
  type Credential,
  type Grading,
  type Transcript,
} from 'core';
import type { Hex } from 'viem';
import { generateTranscripts } from '../packages/cli/src/generate';
import { loadGrading } from '../packages/cli/src/config';

export const REPO_ROOT = fileURLToPath(new URL('../', import.meta.url));
export const RESULTS_DIR = join(REPO_ROOT, 'experiments', 'results');
export const DATA_DIR = join(REPO_ROOT, 'data', 'batch-2027-1');

// Muat .env ke process.env secara diam-diam (tanpa menampilkan isinya — lihat CLAUDE.md).
// Hanya mengisi kunci yang belum ada. Dipakai agar uji daring memakai RPC_URL terkonfigurasi.
export function loadEnvFile(): void {
  try {
    const raw = readFileSync(join(REPO_ROOT, '.env'), 'utf8');
    for (const line of raw.split('\n')) {
      const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!m) continue;
      const key = m[1]!;
      let val = m[2]!.trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) process.env[key] = val;
    }
  } catch {
    // .env tidak ada — abaikan, pakai default publik.
  }
}

export function getRpcUrl(): string {
  return process.env.RPC_URL ?? 'https://sepolia.base.org';
}

// Alamat registry & penerbit dari deployment nyata (dipakai agar presentasi in-memory
// lolos skema; verifikasi off-chain tidak menyentuh jaringan).
interface Deployment {
  chainId: number;
  registry: Hex;
  deployer: Hex;
}
export function loadDeployment(): Deployment {
  const raw = JSON.parse(
    readFileSync(join(REPO_ROOT, 'deployments', 'base-sepolia.json'), 'utf8'),
  ) as Deployment;
  return raw;
}

const ISSUER_NAME = 'Universitas Muhammadiyah Kalimantan Timur (data sintetis)';

export interface Batch {
  credentials: Credential[];
  batchRoot: Hex;
  transcripts: Transcript[];
}

// Bangun satu batch sepenuhnya di memori: generate transkrip sintetis (deterministik per
// seed) lalu issueBatch (pohon + kredensial). Salt tetap CSPRNG (default core).
export function buildBatch(count: number, seed: number): Batch {
  const grading: Grading = loadGrading();
  const transcripts = generateTranscripts({ count, seed });
  const dep = loadDeployment();
  const { batchRoot, credentials } = issueBatch({
    transcripts,
    grading,
    batchId: `exp-${count}`,
    issuer: { address: dep.deployer, name: ISSUER_NAME },
    chainId: dep.chainId,
    registry: dep.registry,
  });
  return { credentials, batchRoot, transcripts };
}

// Kredensial yang benar-benar tercatat di Base Sepolia (hasil F4), untuk uji daring.
export function loadAnchoredCredentials(limit?: number): Credential[] {
  const dir = join(DATA_DIR, 'credentials');
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort();
  const picked = limit ? files.slice(0, limit) : files;
  return picked.map((f) =>
    credentialSchema.parse(JSON.parse(readFileSync(join(dir, f), 'utf8'))),
  );
}

// --- Statistik ---
export interface Stats {
  n: number;
  median: number;
  p95: number;
  min: number;
  max: number;
  mean: number;
}

export function stats(values: number[]): Stats {
  if (values.length === 0) return { n: 0, median: 0, p95: 0, min: 0, max: 0, mean: 0 };
  const sorted = [...values].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!;
  const mean = sorted.reduce((s, x) => s + x, 0) / sorted.length;
  return {
    n: sorted.length,
    median: q(0.5),
    p95: q(0.95),
    min: sorted[0]!,
    max: sorted[sorted.length - 1]!,
    mean,
  };
}

// --- Penulis berkas ---
export function writeCsv(name: string, header: string[], rows: (string | number)[][]): string {
  const path = join(RESULTS_DIR, name);
  mkdirSync(dirname(path), { recursive: true });
  const lines = [header.join(','), ...rows.map((r) => r.join(','))];
  writeFileSync(path, `${lines.join('\n')}\n`);
  return path;
}

export function writeSummary(name: string, markdown: string): string {
  const path = join(RESULTS_DIR, name);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, markdown.endsWith('\n') ? markdown : `${markdown}\n`);
  return path;
}

// --- Util presentasi/tamper ---
// Klon dalam (presentasi adalah JSON murni).
export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function fmt(n: number, digits = 2): string {
  return n.toFixed(digits);
}
