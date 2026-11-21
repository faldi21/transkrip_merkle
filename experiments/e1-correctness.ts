// E1 — Kebenaran verifikasi (PRD bagian 10, E1).
// 3 batch (10/100/1000), sampel ≤50 transkrip per batch, skenario S0–S9.
// S0–S5, S8, S9 dinilai off-chain (deterministik, tanpa jaringan).
// S0 (asli) & S7 dibuktikan DARING lawan batch yang benar-benar tercatat di F4.
// S6 (akar dicatat lalu peran penerbit dicabut) didokumentasikan sebagai langkah on-chain terakhir.
import {
  canonicalJson,
  createPresentation,
  verifyPresentation,
  verifyPresentationOffline,
  type Credential,
  type Presentation,
  type VerifyErrorCode,
} from 'core';
import { createPublicClient, http, type Hex } from 'viem';
import { baseSepolia } from 'viem/chains';
import {
  buildBatch,
  clone,
  getRpcUrl,
  loadAnchoredCredentials,
  loadDeployment,
  loadEnvFile,
  writeCsv,
  writeSummary,
} from './lib';

const SEED = 42;
const CHAIN_ID = 84532;
const SAMPLE_MAX = 50;
const ALT_ROOT = `0x${'ab'.repeat(32)}` as Hex;
const ZERO = `0x${'00'.repeat(32)}` as Hex;
const FAKE_ADDR = '0x000000000000000000000000000000000000dEaD' as Hex;

type Expect = { ok: true } | { code: VerifyErrorCode };

function courseKeys(c: Credential): string[] {
  return c.leaves.filter((l) => l.key.startsWith('course:')).map((l) => l.key);
}

// Set kunci yang diungkap untuk presentasi "5 baris" — memuat atribut + mata kuliah
// agar skenario tamper nilai/salt punya daun course untuk diubah.
function discloseKeys(c: Credential): string[] {
  return ['attr:ipk', ...courseKeys(c).slice(0, 4)];
}

// --- Skenario off-chain: menghasilkan objek presentasi (mungkin cacat) + kode harapan ---
interface Case {
  scenario: string;
  pres: unknown;
  expect: Expect;
}

function offchainCases(credA: Credential, credB: Credential): Case[] {
  const genuine = createPresentation(credA, discloseKeys(credA));
  const cases: Case[] = [];

  // S0 — presentasi asli (1 baris, 5 baris, semua baris) → diterima.
  cases.push({
    scenario: 'S0',
    pres: createPresentation(credA, ['attr:ipk']),
    expect: { ok: true },
  });
  cases.push({ scenario: 'S0', pres: genuine, expect: { ok: true } });
  cases.push({
    scenario: 'S0',
    pres: createPresentation(
      credA,
      credA.leaves.map((l) => l.key),
    ),
    expect: { ok: true },
  });

  // S1 — nilai pada daun diubah.
  {
    const p = clone(genuine);
    const leaf = p.leaves.find((l) => l.key.startsWith('course:'))!;
    const v = JSON.parse(leaf.value) as { nilai: string };
    v.nilai = v.nilai === 'A' ? 'E' : 'A';
    leaf.value = canonicalJson(v);
    cases.push({ scenario: 'S1', pres: p, expect: { code: 'E_LEAF_PROOF' } });
  }

  // S2 — salt diubah.
  {
    const p = clone(genuine);
    p.leaves[0]!.salt = p.leaves[0]!.salt === ZERO ? (`0x${'11'.repeat(32)}` as Hex) : ZERO;
    cases.push({ scenario: 'S2', pres: p, expect: { code: 'E_LEAF_PROOF' } });
  }

  // S3 — daun dari transkrip lain disisipkan.
  {
    const p = clone(genuine);
    const presKeys = new Set(p.leaves.map((l) => l.key));
    const foreign = credB.leaves.find((l) => l.key.startsWith('course:') && !presKeys.has(l.key));
    if (foreign) p.leaves.push(clone(foreign));
    cases.push({ scenario: 'S3', pres: p, expect: { code: 'E_LEAF_PROOF' } });
  }

  // S4 — transkrip lain (root+daun+bukti) di bawah batchProof milik A → gagal keanggotaan batch.
  {
    const pB = createPresentation(credB, discloseKeys(credB));
    pB.transcript = { ...pB.transcript, batchProof: credA.transcript.batchProof };
    cases.push({ scenario: 'S4', pres: pB, expect: { code: 'E_TRANSCRIPT_PROOF' } });
  }

  // S5 — batch.root diganti akar yang tidak tercatat.
  {
    const p = clone(genuine);
    p.batch = { ...p.batch, root: ALT_ROOT };
    cases.push({ scenario: 'S5', pres: p, expect: { code: 'E_TRANSCRIPT_PROOF' } });
  }

  // S8 — chainId salah.
  {
    const p = clone(genuine);
    p.chainId = 1;
    cases.push({ scenario: 'S8', pres: p, expect: { code: 'E_CHAIN_MISMATCH' } });
  }

  // S9a — kunci duplikat.
  {
    const p = clone(genuine);
    p.leaves.push(clone(p.leaves[0]!));
    cases.push({ scenario: 'S9', pres: p, expect: { code: 'E_DUPLICATE_KEY' } });
  }

  // S9b — skema rusak (createdAt hilang).
  {
    const p = clone(genuine) as Partial<Presentation>;
    delete p.createdAt;
    cases.push({ scenario: 'S9', pres: p, expect: { code: 'E_SCHEMA' } });
  }

  return cases;
}

function matches(res: ReturnType<typeof verifyPresentationOffline>, expect: Expect): boolean {
  if ('ok' in expect) return res.ok === true;
  return res.ok === false && res.code === expect.code;
}

interface Tally {
  tests: number;
  accepted: number;
  rejected: number;
  correct: number;
}

function runOffchain(): {
  rows: (string | number)[][];
  allPass: boolean;
} {
  const sizes = [10, 100, 1000];
  // tally[scenario][size]
  const tally = new Map<string, Map<number, Tally>>();
  const bump = (s: string, size: number, fn: (t: Tally) => void) => {
    if (!tally.has(s)) tally.set(s, new Map());
    const bySize = tally.get(s)!;
    if (!bySize.has(size)) bySize.set(size, { tests: 0, accepted: 0, rejected: 0, correct: 0 });
    fn(bySize.get(size)!);
  };

  for (const size of sizes) {
    const { credentials } = buildBatch(size, SEED);
    const sample = Math.min(SAMPLE_MAX, size);
    for (let i = 0; i < sample; i++) {
      const credA = credentials[i]!;
      const credB = credentials[(i + 1) % size]!;
      for (const c of offchainCases(credA, credB)) {
        const res = verifyPresentationOffline(c.pres, { expectedChainId: CHAIN_ID });
        const ok = matches(res, c.expect);
        bump(c.scenario, size, (t) => {
          t.tests++;
          if (res.ok) t.accepted++;
          else t.rejected++;
          if (ok) t.correct++;
        });
      }
    }
  }

  const rows: (string | number)[][] = [];
  let allPass = true;
  const scenarios = ['S0', 'S1', 'S2', 'S3', 'S4', 'S5', 'S8', 'S9'];
  for (const s of scenarios) {
    for (const size of sizes) {
      const t = tally.get(s)?.get(size);
      if (!t) continue;
      const pass = t.correct === t.tests;
      allPass &&= pass;
      rows.push([s, size, t.tests, t.accepted, t.rejected, t.correct, pass ? 'YA' : 'TIDAK']);
    }
  }
  return { rows, allPass };
}

// --- Daring: S0 (asli → SAH) & S7 (issuer dipalsukan → E_ISSUER_MISMATCH) lawan batch nyata ---
interface OnlineResult {
  ran: boolean;
  s0ok: number;
  s0total: number;
  s7ok: number;
  s7total: number;
  note: string;
}

async function runOnline(): Promise<OnlineResult> {
  loadEnvFile();
  const dep = loadDeployment();
  const client = createPublicClient({ chain: baseSepolia, transport: http(getRpcUrl()) });
  const creds = loadAnchoredCredentials(5);
  let s0ok = 0;
  let s7ok = 0;
  try {
    for (const cred of creds) {
      // S0 asli
      const pres = createPresentation(cred, ['attr:ipk', ...courseKeys(cred).slice(0, 2)]);
      const r0 = await verifyPresentation(pres, { client, expectedChainId: CHAIN_ID });
      if (r0.ok) s0ok++;

      // S7 issuer dipalsukan
      const p7 = clone(pres);
      p7.issuer = { ...p7.issuer, address: FAKE_ADDR };
      const r7 = await verifyPresentation(p7, { client, expectedChainId: CHAIN_ID });
      if (!r7.ok && r7.code === 'E_ISSUER_MISMATCH') s7ok++;
    }
    return {
      ran: true,
      s0ok,
      s0total: creds.length,
      s7ok,
      s7total: creds.length,
      note: `registry ${dep.registry}`,
    };
  } catch (err) {
    return {
      ran: false,
      s0ok,
      s0total: creds.length,
      s7ok,
      s7total: creds.length,
      note: `jaringan gagal: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

async function main(): Promise<void> {
  console.log('[e1] menjalankan skenario off-chain (batch 10/100/1000, sampel ≤50)…');
  const off = runOffchain();
  writeCsv(
    'e1-offchain.csv',
    ['skenario', 'batch', 'uji', 'diterima', 'ditolak', 'kode_benar', 'lolos'],
    off.rows,
  );
  console.log(`[e1] off-chain selesai — semua skenario lolos: ${off.allPass ? 'YA' : 'TIDAK'}`);

  console.log('[e1] menjalankan uji daring (S0 asli, S7 issuer palsu) lawan batch tercatat…');
  const online = await runOnline();
  if (online.ran) {
    console.log(
      `[e1] daring: S0 SAH ${online.s0ok}/${online.s0total}, S7 E_ISSUER_MISMATCH ${online.s7ok}/${online.s7total}`,
    );
  } else {
    console.log(`[e1] daring DILEWATI — ${online.note}`);
  }

  const dep = loadDeployment();
  const onlinePass = online.ran && online.s0ok === online.s0total && online.s7ok === online.s7total;
  const overall = off.allPass && (onlinePass || !online.ran);

  const md = `# E1 — Kebenaran verifikasi

Seed: ${SEED}. Batch 10/100/1000, sampel ≤${SAMPLE_MAX} transkrip per batch. Data sintetis.

## Hasil off-chain (verifyPresentationOffline)

Mencakup S0–S5, S8, S9. Setiap sel: uji / diterima / ditolak / kode benar.

| Skenario | Batch | Uji | Diterima | Ditolak | Kode benar | Lolos |
|---|---|---|---|---|---|---|
${off.rows.map((r) => `| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3]} | ${r[4]} | ${r[5]} | ${r[6]} |`).join('\n')}

Keterangan skenario: S0 presentasi asli (diterima); S1 nilai diubah; S2 salt diubah; S3 daun
transkrip lain disisipkan; S4 keanggotaan batch salah; S5 batch.root tak tercatat; S8 chainId
salah; S9 kunci duplikat / skema rusak.

**Target off-chain (100% S0 diterima, S1–S5/S8/S9 ditolak kode benar): ${off.allPass ? '✅ tercapai' : '❌ gagal'}.**

## Hasil daring (verifyPresentation, lawan batch tercatat F4)

Registry: \`${dep.registry}\`.

${
  online.ran
    ? `| Skenario | Harapan | Lolos |
|---|---|---|
| S0 (presentasi asli) | SAH | ${online.s0ok}/${online.s0total} |
| S7 (issuer.address dipalsukan) | E_ISSUER_MISMATCH | ${online.s7ok}/${online.s7total} |

**Target daring: ${onlinePass ? '✅ tercapai' : '❌ gagal'}.**`
    : `⚠️ Uji daring dilewati: ${online.note}. Jalankan ulang dengan jaringan aktif untuk mengisi S0 (SAH) dan S7 (E_ISSUER_MISMATCH).`
}

## S6 — akar dicatat lalu peran penerbit dicabut (langkah on-chain terakhir)

S6 butuh satu batch tambahan yang dicatat, lalu \`ISSUER_ROLE\` penerbitnya dicabut, sehingga
\`isValidRoot\` berubah \`false\` dan verifikasi menghasilkan **E_ROOT_NOT_ANCHORED**. Ini belum
otomatis karena memerlukan transaksi on-chain (ETH testnet + peran admin). Prosedur:

1. \`pnpm cli anchor\` sebuah batch kecil khusus S6, catat \`txHash\`.
2. Cabut peran: jalankan \`contracts/script/GrantIssuer.s.sol\` dengan mode revoke untuk alamat penerbit.
3. Verifikasi sebuah presentasi dari batch itu → harus **E_ROOT_NOT_ANCHORED**; dokumentasikan kedua \`txHash\`.
4. (Opsional) beri kembali peran agar penerbit berfungsi lagi.

**Status keseluruhan E1: ${overall ? '✅ off-chain penuh' : '⚠️ periksa'}${online.ran ? ' + daring' : ' (daring belum dijalankan)'}, S6 menunggu langkah on-chain.**
`;
  writeSummary('summary-e1.md', md);
  console.log('[e1] CSV + summary-e1.md ditulis ke experiments/results/');
}

void main();
