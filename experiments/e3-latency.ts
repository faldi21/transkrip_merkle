// E3 — Waktu verifikasi (PRD bagian 10, E3).
// Waktu off-chain (verifikasi bukti) diukur 100× per kombinasi batch{10,100,1000} × rows{1,10,semua}.
// Waktu RPC (eth_call ke Base Sepolia) diukur terpisah lawan batch yang benar-benar tercatat
// (independen ukuran batch). Laporkan median, p95, min, maks.
import os from 'node:os';
import {
  createPresentation,
  verifyPresentation,
  verifyPresentationOffline,
  type Credential,
} from 'core';
import { createPublicClient, http } from 'viem';
import { baseSepolia } from 'viem/chains';
import {
  buildBatch,
  fmt,
  getRpcUrl,
  loadAnchoredCredentials,
  loadEnvFile,
  stats,
  writeCsv,
  writeSummary,
  type Stats,
} from './lib';

const SEED = 42;
const CHAIN_ID = 84532;
const RUNS_OFFCHAIN = 100;
const RUNS_RPC = 30;
const WARMUP = 5;

function keysForRows(cred: Credential, rows: number | 'all'): string[] {
  if (rows === 'all') return cred.leaves.map((l) => l.key);
  return cred.leaves.slice(0, rows).map((l) => l.key);
}

// --- Off-chain: scaling bukti terhadap ukuran batch & jumlah baris ---
function offchainRow(batch: number, rows: number | 'all', cred: Credential): {
  csv: (string | number)[];
  s: Stats;
} {
  const pres = createPresentation(cred, keysForRows(cred, rows));
  for (let i = 0; i < WARMUP; i++) verifyPresentationOffline(pres, { expectedChainId: CHAIN_ID });
  const samples: number[] = [];
  for (let i = 0; i < RUNS_OFFCHAIN; i++) {
    const res = verifyPresentationOffline(pres, { expectedChainId: CHAIN_ID });
    samples.push(res.timings.offchain);
  }
  const s = stats(samples);
  const label = rows === 'all' ? 'semua' : String(rows);
  return {
    csv: [batch, label, s.n, fmt(s.median, 3), fmt(s.p95, 3), fmt(s.min, 3), fmt(s.max, 3)],
    s,
  };
}

// --- RPC: eth_call round-trip lewat verifyPresentation lawan batch tercatat ---
async function rpcStats(): Promise<{ s: Stats; ran: boolean; host: string; note: string }> {
  loadEnvFile();
  const rpc = getRpcUrl();
  const host = (() => {
    try {
      return new URL(rpc).hostname;
    } catch {
      return 'tidak diketahui';
    }
  })();
  const client = createPublicClient({ chain: baseSepolia, transport: http(rpc) });
  const cred = loadAnchoredCredentials(1)[0];
  if (!cred) return { s: stats([]), ran: false, host, note: 'tidak ada kredensial tercatat' };
  const pres = createPresentation(cred, ['attr:ipk']);
  const samples: number[] = [];
  try {
    // warmup koneksi
    await verifyPresentation(pres, { client, expectedChainId: CHAIN_ID });
    for (let i = 0; i < RUNS_RPC; i++) {
      const res = await verifyPresentation(pres, { client, expectedChainId: CHAIN_ID });
      samples.push(res.timings.rpc);
    }
    return { s: stats(samples), ran: true, host, note: '' };
  } catch (err) {
    return {
      s: stats(samples),
      ran: false,
      host,
      note: `jaringan gagal: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

async function main(): Promise<void> {
  const sizes = [10, 100, 1000];
  const rowsVariants: (number | 'all')[] = [1, 10, 'all'];

  console.log(`[e3] off-chain ${RUNS_OFFCHAIN}× per kombinasi…`);
  const offRows: (string | number)[][] = [];
  const offTable: { batch: number; rows: string; s: Stats }[] = [];
  for (const size of sizes) {
    const { credentials } = buildBatch(size, SEED);
    const cred = credentials[0]!;
    for (const rows of rowsVariants) {
      const { csv, s } = offchainRow(size, rows, cred);
      offRows.push(csv);
      offTable.push({ batch: size, rows: rows === 'all' ? 'semua' : String(rows), s });
    }
  }
  writeCsv(
    'e3-offchain.csv',
    ['batch', 'rows', 'n', 'median_ms', 'p95_ms', 'min_ms', 'max_ms'],
    offRows,
  );

  console.log(`[e3] RPC ${RUNS_RPC}× lawan batch tercatat…`);
  const rpc = await rpcStats();
  if (rpc.ran) {
    writeCsv(
      'e3-rpc.csv',
      ['n', 'median_ms', 'p95_ms', 'min_ms', 'max_ms', 'mean_ms'],
      [[rpc.s.n, fmt(rpc.s.median, 1), fmt(rpc.s.p95, 1), fmt(rpc.s.min, 1), fmt(rpc.s.max, 1), fmt(rpc.s.mean, 1)]],
    );
    console.log(
      `[e3] RPC (${rpc.host}): median ${fmt(rpc.s.median, 1)} ms, p95 ${fmt(rpc.s.p95, 1)} ms`,
    );
  } else {
    console.log(`[e3] RPC DILEWATI — ${rpc.note}`);
  }

  const cpu = os.cpus()[0]?.model ?? 'tidak diketahui';
  const memGb = (os.totalmem() / 1024 ** 3).toFixed(1);

  const md = `# E3 — Waktu verifikasi

Seed: ${SEED}. Data sintetis. Mesin: ${cpu}, ${memGb} GB RAM, Node ${process.version}, ${os.platform()}/${os.arch()}.

## Waktu off-chain (verifikasi bukti Merkle), ${RUNS_OFFCHAIN}× per kombinasi

| Batch | Baris | n | median (ms) | p95 (ms) | min (ms) | maks (ms) |
|---|---|---|---|---|---|---|
${offTable
  .map(
    (r) =>
      `| ${r.batch} | ${r.rows} | ${r.s.n} | ${fmt(r.s.median, 3)} | ${fmt(r.s.p95, 3)} | ${fmt(r.s.min, 3)} | ${fmt(r.s.max, 3)} |`,
  )
  .join('\n')}

Waktu off-chain tumbuh dengan jumlah baris diungkap (lebih banyak bukti daun) dan sedikit dengan
ukuran batch (panjang bukti batch ~ log n). Semua di orde **milidetik**.

## Waktu RPC (eth_call isValidRoot + getBatch ke Base Sepolia)

${
  rpc.ran
    ? `RPC host: \`${rpc.host}\`. ${RUNS_RPC}× lawan batch tercatat (independen ukuran batch).

| n | median (ms) | p95 (ms) | min (ms) | maks (ms) |
|---|---|---|---|---|
| ${rpc.s.n} | ${fmt(rpc.s.median, 1)} | ${fmt(rpc.s.p95, 1)} | ${fmt(rpc.s.min, 1)} | ${fmt(rpc.s.max, 1)} |`
    : `⚠️ Dilewati: ${rpc.note}. Jalankan ulang dengan jaringan aktif.`
}

Waktu total verifikasi ≈ waktu off-chain + waktu RPC. RPC mendominasi (jaringan), tetapi tetap
di bawah satu-dua detik — berbanding dengan proses manual di bagian akademik yang memakan **hari**.

Catatan: RPC publik \`sepolia.base.org\` dapat membatasi laju; pakai \`RPC_URL\` privat untuk hasil stabil.
Pengukuran dari peramban tersedia lewat tombol tersembunyi di \`/verify?bench=1\` (F5).
`;
  writeSummary('summary-e3.md', md);
  console.log('[e3] CSV + summary-e3.md ditulis ke experiments/results/');
}

void main();
