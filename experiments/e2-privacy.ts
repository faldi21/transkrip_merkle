// E2 — Privasi (PRD bagian 10, E2).
// 1. Baris yang bisa dibaca dari sebuah presentasi harus tepat k.
// 2. Uji tebak nilai pada daun tersembunyi yang hash-nya terlihat sebagai saudara dalam bukti:
//    - tanpa salt  -> tingkat keberhasilan tebakan mendekati 100% (nilai bocor)
//    - dengan salt -> 0% (salt menutup kebocoran)
import {
  buildTranscriptTree,
  canonicalJson,
  createPresentation,
  issueBatch,
  leafHash,
  transcriptToLeaves,
  type Credential,
  type Grading,
} from 'core';
import type { Hex } from 'viem';
import { generateTranscripts } from '../packages/cli/src/generate';
import { loadGrading, loadPrograms } from '../packages/cli/src/config';
import { fmt, loadDeployment, writeCsv, writeSummary } from './lib';

const SEED = 42;
const ZERO = `0x${'00'.repeat(32)}` as Hex;
const GRADES = ['A', 'AB', 'B', 'BC', 'C', 'D', 'E'];
const FIXED_ID = `0x${'11'.repeat(32)}` as Hex; // transcriptId publik yang diketahui penyerang

// --- Bagian 1: jumlah baris terbaca = k ---

function part1(grading: Grading): {
  rows: (string | number)[][];
  allExact: boolean;
} {
  const transcripts = generateTranscripts({ count: 1, seed: SEED });
  const dep = loadDeployment();
  const { credentials } = issueBatch({
    transcripts,
    grading,
    batchId: 'exp-e2',
    issuer: { address: dep.deployer, name: 'data sintetis' },
    chainId: dep.chainId,
    registry: dep.registry,
  });
  const cred: Credential = credentials[0]!;
  const n = cred.leaves.length;
  const ks = [1, 5, 10, n];

  const rows: (string | number)[][] = [];
  let allExact = true;
  for (const k of ks) {
    const keys = cred.leaves.slice(0, k).map((l) => l.key);
    const pres = createPresentation(cred, keys);
    // "baris yang bisa dibaca" = daun bernilai cleartext yang ada di presentasi.
    const readable = pres.leaves.length;
    // daun lain tidak boleh ikut: cek tidak ada nilai di luar kunci yang dipilih.
    const leakedExtra = pres.leaves.filter((l) => !keys.includes(l.key)).length;
    const exact = readable === k && leakedExtra === 0;
    allExact &&= exact;
    rows.push([k, n, readable, leakedExtra, exact ? 'YA' : 'TIDAK']);
  }
  return { rows, allExact };
}

// --- Bagian 2: uji tebak nilai (dengan vs tanpa salt) ---

interface CatalogEntry {
  kode: string;
  nama: string;
  sks: number;
  semester: number;
}

function buildCatalog(): CatalogEntry[] {
  const seen = new Map<string, CatalogEntry>();
  for (const p of loadPrograms()) {
    for (const c of p.courses) {
      // Kunci unik per (kode+semester+sks) — katalog publik yang diketahui penyerang.
      seen.set(`${c.kode}`, { kode: c.kode, nama: c.nama, sks: c.sks, semester: c.semester });
    }
  }
  return [...seen.values()];
}

// Hash kandidat untuk sebuah mata kuliah + tebakan nilai, memakai salt nol (penyerang tak
// tahu salt sebenarnya). transcriptId publik.
function candidateHash(entry: CatalogEntry, nilai: string): Hex {
  const value = canonicalJson({
    kode: entry.kode,
    nama: entry.nama,
    nilai,
    semester: entry.semester,
    sks: entry.sks,
  });
  return leafHash({ transcriptId: FIXED_ID, key: `course:${entry.kode}`, value, salt: ZERO });
}

interface AttackOutcome {
  exposedHidden: number; // daun course tersembunyi yang hash-nya terekspos sebagai saudara
  recovered: number; // berhasil ditebak (kode+nilai cocok)
}

function runAttack(withSalt: boolean, grading: Grading, catalog: CatalogEntry[]): AttackOutcome {
  const transcripts = generateTranscripts({ count: 20, seed: SEED });
  const rng = withSalt
    ? undefined // default CSPRNG
    : () => ZERO; // salt nol (hanya untuk eksperimen E2, ditandai eksplisit — lihat PRD 11)

  // Peta hash kandidat -> nilai, dihitung sekali (ruang: |katalog| × 7).
  const candidates = new Map<Hex, string>();
  for (const e of catalog) {
    for (const g of GRADES) candidates.set(candidateHash(e, g), g);
  }

  let exposedHidden = 0;
  let recovered = 0;

  for (const t of transcripts) {
    const leaves = transcriptToLeaves(t, grading, { rng, transcriptId: FIXED_ID });
    const { proofs } = buildTranscriptTree(leaves);

    // Ungkap baris berindeks genap; sisanya (ganjil) disembunyikan.
    const disclosed = leaves.filter((_, i) => i % 2 === 0);
    const hidden = leaves.filter((_, i) => i % 2 === 1 && _.key.startsWith('course:'));

    // Kumpulan hash saudara yang terlihat dari bukti baris yang diungkap.
    const exposed = new Set<Hex>();
    for (const d of disclosed) {
      for (const h of proofs.get(d.key) ?? []) exposed.add(h);
    }

    for (const h of hidden) {
      const trueHash = leafHash(h);
      if (!exposed.has(trueHash)) continue; // hanya daun yang hash-nya memang terekspos
      exposedHidden++;
      // Penyerang mencocokkan hash terekspos dengan tabel kandidat (salt nol).
      const guess = candidates.get(trueHash);
      if (guess !== undefined) {
        // nilai sebenarnya
        const actual = JSON.parse(h.value).nilai as string;
        if (guess === actual) recovered++;
      }
    }
  }
  return { exposedHidden, recovered };
}

function main(): void {
  const grading = loadGrading();
  const catalog = buildCatalog();

  // Bagian 1
  const p1 = part1(grading);
  writeCsv('e2-readable.csv', ['k_diminta', 'n_total', 'baris_terbaca', 'bocor_ekstra', 'tepat'], p1.rows);

  // Bagian 2
  const noSalt = runAttack(false, grading, catalog);
  const salted = runAttack(true, grading, catalog);
  const rateNoSalt = noSalt.exposedHidden ? (100 * noSalt.recovered) / noSalt.exposedHidden : 0;
  const rateSalt = salted.exposedHidden ? (100 * salted.recovered) / salted.exposedHidden : 0;

  writeCsv(
    'e2-guess.csv',
    ['varian', 'daun_tersembunyi_terekspos', 'berhasil_ditebak', 'tingkat_keberhasilan_persen'],
    [
      ['tanpa_salt', noSalt.exposedHidden, noSalt.recovered, fmt(rateNoSalt)],
      ['dengan_salt', salted.exposedHidden, salted.recovered, fmt(rateSalt)],
    ],
  );

  const target1 = p1.allExact ? '✅ tercapai' : '❌ gagal';
  const targetGuess =
    rateSalt === 0 && rateNoSalt > 90 ? '✅ tercapai' : '⚠️ periksa';

  const md = `# E2 — Privasi

Seed: ${SEED}. Semua offline, data sintetis.

## 1. Jumlah baris terbaca dari presentasi

Untuk presentasi dengan k baris diungkap dari n total, baris yang bisa dibaca harus **tepat k**
(daun lain beserta salt-nya tidak ikut).

| k diminta | n total | baris terbaca | bocor ekstra | tepat k? |
|---|---|---|---|---|
${p1.rows.map((r) => `| ${r[0]} | ${r[1]} | ${r[2]} | ${r[3]} | ${r[4]} |`).join('\n')}

**Target (tepat k untuk setiap k): ${target1}.**

## 2. Uji tebak nilai pada daun tersembunyi

Penyerang mengetahui katalog mata kuliah publik (kode, nama, sks, semester) dan transcriptId,
lalu mencoba seluruh ${GRADES.length} nilai huruf untuk mencocokkan hash daun tersembunyi yang
terlihat sebagai saudara dalam bukti. Agregat atas 20 transkrip.

| Varian | Daun tersembunyi terekspos | Berhasil ditebak | Tingkat keberhasilan |
|---|---|---|---|
| Tanpa salt (eksperimen) | ${noSalt.exposedHidden} | ${noSalt.recovered} | ${fmt(rateNoSalt)}% |
| Dengan salt (desain sebenarnya) | ${salted.exposedHidden} | ${salted.recovered} | ${fmt(rateSalt)}% |

**Target (tanpa salt ≈ 100%, dengan salt = 0%): ${targetGuess}.**

Kesimpulan: tanpa salt, nilai huruf (hanya ${GRADES.length} kemungkinan dengan metadata mata
kuliah publik) dapat ditebak dari hash daun saudara. Salt per daun dari CSPRNG menutup kebocoran
ini sepenuhnya — inilah alasan salt wajib (PRD 5.2).
`;
  writeSummary('summary-e2.md', md);

  console.log('[e2] Bagian 1 — baris terbaca:');
  for (const r of p1.rows) console.log(`  k=${r[0]} -> terbaca ${r[2]}, bocor ${r[3]}, tepat ${r[4]}`);
  console.log(
    `[e2] Bagian 2 — tebak nilai: tanpa salt ${fmt(rateNoSalt)}% (${noSalt.recovered}/${noSalt.exposedHidden}), ` +
      `dengan salt ${fmt(rateSalt)}% (${salted.recovered}/${salted.exposedHidden})`,
  );
  console.log(`[e2] Target bagian 1: ${target1} | Target tebak: ${targetGuess}`);
  console.log('[e2] CSV + summary-e2.md ditulis ke experiments/results/');
}

main();
