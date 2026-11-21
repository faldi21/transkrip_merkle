import type { Grading } from 'core';

// Label manusiawi untuk kunci daun (PRD 5.2 & 3.1).
const ATTR_LABELS: Record<string, string> = {
  'attr:nim': 'NIM',
  'attr:nama': 'Nama',
  'attr:prodi': 'Program Studi',
  'attr:ipk': 'IPK',
  'attr:totalSks': 'Total SKS',
  'attr:tanggalLulus': 'Tanggal Lulus',
  'attr:nomor': 'Nomor Transkrip',
  'attr:predikat': 'Predikat',
};

export function keyLabel(key: string): string {
  const label = ATTR_LABELS[key];
  if (label) return label;
  if (key.startsWith('course:')) return key.slice('course:'.length);
  return key;
}

export interface CourseValue {
  kode: string;
  nama: string;
  nilai: string;
  semester: number;
  sks: number;
}

export function isCourseKey(key: string): boolean {
  return key.startsWith('course:');
}

export function asCourse(value: unknown): CourseValue | null {
  if (value && typeof value === 'object' && 'kode' in value && 'nilai' in value) {
    return value as CourseValue;
  }
  return null;
}

export function scalarText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  return String(value);
}

// Warna chip nilai (PRD 7.2): A hijau, AB/B biru, BC/C kuning, D/E merah. Huruf selalu tampil.
export function gradeChipClass(nilai: string): string {
  const n = nilai.toUpperCase();
  if (n === 'A') return 'grade-chip grade-a';
  if (n === 'AB' || n === 'B') return 'grade-chip grade-b';
  if (n === 'BC' || n === 'C') return 'grade-chip grade-c';
  return 'grade-chip grade-d';
}

// Pesan galat untuk pemeriksa awam (PRD tabel 7.4). Kunci: kode galat (verify & official).
export const AWAM_MESSAGE: Record<string, string> = {
  E_TREE_MISMATCH: 'Isi transkrip tidak sama dengan yang dicatat kampus. Data kemungkinan telah diubah.',
  E_LEAF_PROOF: 'Isi transkrip tidak sama dengan yang dicatat kampus. Data kemungkinan telah diubah.',
  E_NUMBER_MISMATCH: 'Data yang diterima bukan milik nomor transkrip ini.',
  E_TRANSCRIPT_PROOF: 'Transkrip ini tidak tercatat sebagai terbitan resmi.',
  E_ROOT_NOT_ANCHORED: 'Transkrip ini tidak tercatat sebagai terbitan resmi.',
  E_ISSUER_MISMATCH: 'Penerbit yang tercantum tidak sesuai dengan catatan resmi.',
  E_CHAIN_MISMATCH: 'Transkrip ini tercatat di jaringan yang berbeda dari jaringan resmi.',
  E_SCHEMA: 'Format data rusak atau tidak dikenali.',
  E_DUPLICATE_KEY: 'Format data rusak atau tidak dikenali.',
  E_EMPTY: 'Format data rusak atau tidak dikenali.',
  E_RPC: 'Belum dapat dipastikan. Coba lagi beberapa saat lagi.',
  W_SUMMARY_INCONSISTENT: 'Ringkasan IPK atau SKS tidak sesuai dengan daftar nilai. Konfirmasikan ke kampus.',
};

export function awamMessage(code: string): string {
  return AWAM_MESSAGE[code] ?? 'Terjadi masalah saat memverifikasi.';
}

// E_RPC & galat server = "belum dapat dipastikan" (bukan palsu).
export function isUncertain(code: string): boolean {
  return code === 'E_RPC';
}

const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function formatTanggal(iso: string | null | undefined): string {
  if (!iso) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const [, y, mo, d] = m;
  return `${Number(d)} ${BULAN[Number(mo) - 1]} ${y}`;
}

export function downloadJson(obj: unknown, filename: string): void {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function timestampSlug(d: Date = new Date()): string {
  return d.toISOString().replace(/[:.]/g, '-').replace('Z', '');
}

export function ms(n: number): string {
  return `${n.toFixed(0)} ms`;
}

// Skala nilai (config/grading.json) untuk pemeriksaan ringkasan W_SUMMARY_INCONSISTENT.
export const GRADING: Grading = { A: 4.0, AB: 3.5, B: 3.0, BC: 2.5, C: 2.0, D: 1.0, E: 0.0 };
