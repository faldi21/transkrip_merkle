import { createHash, randomBytes } from 'node:crypto';

// Kode verifikasi (F8a, PRD 3.1): 16 karakter Crockford Base32 (80 bit, CSPRNG).
// TIDAK masuk pohon Merkle — hanya kunci akses server. Server menyimpan sha256(kode), bukan kode.
const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // tanpa I, L, O, U

// 10 byte (80 bit) -> 16 karakter base32.
export function generateKode(): string {
  const bytes = randomBytes(10);
  let bits = 0n;
  for (const b of bytes) bits = (bits << 8n) | BigInt(b);
  let out = '';
  for (let i = 15; i >= 0; i--) {
    const idx = Number((bits >> BigInt(i * 5)) & 31n);
    out += CROCKFORD[idx];
  }
  return out;
}

// Tampilan per 4 karakter: 7KQ2-M9XD-4TRB-HC1W.
export function formatKode(kode: string): string {
  return (kode.match(/.{1,4}/g) ?? [kode]).join('-');
}

// Normalisasi masukan pemeriksa: huruf besar, buang pemisah, dan terapkan padanan Crockford
// (I/L -> 1, O -> 0) supaya salah ketik umum tetap cocok.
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
