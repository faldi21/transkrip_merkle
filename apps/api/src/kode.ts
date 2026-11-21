import { createHash, timingSafeEqual } from 'node:crypto';

// Normalisasi & hash kode verifikasi. HARUS identik dengan packages/cli/src/kode.ts supaya
// hash yang disimpan cocok dengan hash dari masukan pemeriksa.
export function normalizeKode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
}

export function hashKode(kode: string): string {
  return createHash('sha256').update(normalizeKode(kode)).digest('hex');
}

// Perbandingan waktu-tetap untuk dua hash heks (panjang sama).
export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
