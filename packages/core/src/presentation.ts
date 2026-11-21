import type { Credential, Presentation } from './schema';

// Buat presentasi dari kredensial, hanya memuat daun untuk kunci terpilih.
// Daun lain beserta salt-nya TIDAK ikut (lihat PRD 5.5 — jaminan privasi).
export function createPresentation(c: Credential, keys: string[]): Presentation {
  if (keys.length === 0) {
    throw new Error('presentasi minimal memuat satu kunci');
  }

  const unique = [...new Set(keys)];
  const leaves = unique.map((k) => {
    const leaf = c.leaves.find((l) => l.key === k);
    if (!leaf) {
      throw new Error(`kunci tidak ada pada kredensial: ${k}`);
    }
    return leaf;
  });

  return {
    version: 'tpres/1',
    chainId: c.chainId,
    registry: c.registry,
    issuer: c.issuer,
    batch: c.batch,
    transcript: c.transcript,
    leaves,
    createdAt: new Date().toISOString(),
  };
}
