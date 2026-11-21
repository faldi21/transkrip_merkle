import { encodeAbiParameters, keccak256, type AbiParameter, type Hex } from 'viem';
import { canonicalJson } from './canonical';
import { randomBytes32 } from './salt';
import type { Course, Grading, Transcript } from './schema';

// Tipe ABI daun (PRD 5.2 & 5.3). Jangan ubah tanpa memperbarui PRD, fixtures, dan kontrak.
export const LEAF_TYPES = ['bytes32', 'string', 'string', 'bytes32'] as const;
export const BATCH_TYPES = ['bytes32', 'bytes32'] as const;

const LEAF_ABI: AbiParameter[] = LEAF_TYPES.map((type) => ({ type }));
const BATCH_ABI: AbiParameter[] = BATCH_TYPES.map((type) => ({ type }));

// Sumber keacakan. Default randomBytes32 (CSPRNG). Bisa di-inject untuk uji/eksperimen.
export type Rng = () => Hex;

export interface LeafInput {
  transcriptId: Hex;
  key: string;
  value: string; // JSON kanonis
  salt: Hex;
}

// Hash daun identik dengan StandardMerkleTree.leafHash:
// keccak256(keccak256(abi.encode(types, value))).
export function leafHash(l: LeafInput): Hex {
  const encoded = encodeAbiParameters(LEAF_ABI, [l.transcriptId, l.key, l.value, l.salt]);
  return keccak256(keccak256(encoded));
}

export function batchLeafHash(transcriptId: Hex, transcriptRoot: Hex): Hex {
  const encoded = encodeAbiParameters(BATCH_ABI, [transcriptId, transcriptRoot]);
  return keccak256(keccak256(encoded));
}

export function computeTotalSks(courses: Course[]): number {
  return courses.reduce((sum, c) => sum + c.sks, 0);
}

// Aturan predikat kelulusan (F8a). Dinilai dari atas; label pertama yang min-nya ≤ IPK dipakai.
export interface PredikatRule {
  min: number;
  label: string;
}

// Predikat dari IPK (string dua desimal). Mengembalikan label dari aturan, atau '' bila tak cocok.
export function computePredikat(ipk: string, rules: PredikatRule[]): string {
  const v = Number(ipk);
  for (const r of rules) {
    if (v >= r.min) return r.label;
  }
  return '';
}

// Nomor transkrip resmi (F8a): UMKT-<batchId>-<6 digit urut>. Contoh: UMKT-2027-1-000123.
export function formatNomor(batchId: string, seq: number): string {
  return `UMKT-${batchId}-${String(seq).padStart(6, '0')}`;
}

// IPK = Σ(bobot nilai × sks) / Σ(sks), dua desimal. Bobot dari config/grading.json.
export function computeIpk(courses: Course[], grading: Grading): string {
  const totalSks = computeTotalSks(courses);
  if (totalSks === 0) return '0.00';
  let weighted = 0;
  for (const c of courses) {
    const bobot = grading[c.nilai];
    if (bobot === undefined) {
      throw new Error(`nilai tidak dikenal pada skala penilaian: ${c.nilai}`);
    }
    weighted += bobot * c.sks;
  }
  return (weighted / totalSks).toFixed(2);
}

// Susun semua daun ber-salt untuk satu transkrip. transcriptId yang sama disematkan ke
// setiap daun (mengikat daun ke transkripnya). IPK & total SKS dihitung, bukan diisi.
export function transcriptToLeaves(
  t: Transcript,
  grading: Grading,
  opts?: { rng?: Rng; transcriptId?: Hex; nomor?: string; predikat?: PredikatRule[] },
): LeafInput[] {
  const rng = opts?.rng ?? randomBytes32;
  const transcriptId = opts?.transcriptId ?? rng();
  const leaves: LeafInput[] = [];

  const push = (key: string, value: string): void => {
    leaves.push({ transcriptId, key, value, salt: rng() });
  };

  const ipk = computeIpk(t.courses, grading);

  // atribut
  push('attr:nim', canonicalJson(t.nim));
  push('attr:nama', canonicalJson(t.nama));
  push('attr:prodi', canonicalJson(t.prodi));
  push('attr:ipk', canonicalJson(ipk));
  push('attr:totalSks', canonicalJson(computeTotalSks(t.courses)));
  push('attr:tanggalLulus', canonicalJson(t.tanggalLulus));
  // F8a: nomor transkrip resmi (mengikat kredensial ke nomor di server/URL)
  if (opts?.nomor !== undefined) {
    push('attr:nomor', canonicalJson(opts.nomor));
  }
  // F8a: predikat kelulusan (opsional, dihitung dari IPK)
  if (opts?.predikat !== undefined) {
    push('attr:predikat', canonicalJson(computePredikat(ipk, opts.predikat)));
  }

  // mata kuliah
  for (const c of t.courses) {
    push(
      `course:${c.kode}`,
      canonicalJson({
        kode: c.kode,
        nama: c.nama,
        nilai: c.nilai,
        semester: c.semester,
        sks: c.sks,
      }),
    );
  }

  const keys = leaves.map((l) => l.key);
  if (new Set(keys).size !== keys.length) {
    throw new Error('kunci daun duplikat dalam satu transkrip');
  }

  return leaves;
}
