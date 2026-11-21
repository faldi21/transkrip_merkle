import { toHex, type Hex } from 'viem';

// Nilai acak 32 byte dari CSPRNG. Dipakai untuk salt daun dan transcriptId.
// WAJIB crypto.getRandomValues — Math.random dilarang (lihat CLAUDE.md & PRD bagian 11).
export function randomBytes32(): Hex {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}
