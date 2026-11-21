import type { VerifyErrorCode } from 'core';

// Label manusiawi untuk kunci daun (lihat PRD 5.2).
const ATTR_LABELS: Record<string, string> = {
  'attr:nim': 'NIM',
  'attr:nama': 'Nama',
  'attr:prodi': 'Program Studi',
  'attr:ipk': 'IPK',
  'attr:totalSks': 'Total SKS',
  'attr:tanggalLulus': 'Tanggal Lulus',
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

// Nilai atribut untuk tampilan ringkas (string/number sudah ter-parse dari JSON kanonis).
export function scalarText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  return String(value);
}

// Penjelasan ramah bahasa Indonesia per kode galat (PRD bagian 7 & 9).
export const ERROR_EXPLANATIONS: Record<VerifyErrorCode, string> = {
  E_SCHEMA: 'Berkas presentasi tidak sesuai format yang diharapkan (tpres/1).',
  E_EMPTY: 'Presentasi tidak memuat satu pun baris yang diungkap.',
  E_DUPLICATE_KEY: 'Terdapat baris dengan kunci ganda pada presentasi.',
  E_CHAIN_MISMATCH: 'Presentasi dibuat untuk jaringan yang berbeda dari yang diperiksa.',
  E_LEAF_PROOF:
    'Bukti Merkle sebuah baris tidak cocok dengan akar transkrip. Isi baris kemungkinan telah diubah.',
  E_TRANSCRIPT_PROOF:
    'Bukti transkrip tidak membawa ke akar batch. Akar transkrip atau akar batch kemungkinan telah diganti.',
  E_ROOT_NOT_ANCHORED:
    'Akar batch tidak tercatat di blockchain, atau penerbitnya tidak lagi berwenang.',
  E_ISSUER_MISMATCH:
    'Penerbit yang mencatat akar di blockchain berbeda dari penerbit yang tertera di presentasi.',
  E_RPC: 'Gagal menghubungi jaringan blockchain. Status keabsahan tidak dapat disimpulkan — coba lagi.',
};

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
  return `${n.toFixed(1)} ms`;
}
