import type { Hex } from 'viem';
import { describe, expect, it } from 'vitest';
import {
  attachAnchor,
  createPresentation,
  issueBatch,
  verifyPresentationOffline,
} from '../src/index';
import { CHAIN_ID, GRADING, ISSUER, REGISTRY, sampleTranscript, seededRng } from './helpers';

function issue(count: number) {
  const transcripts = Array.from({ length: count }, (_, i) =>
    sampleTranscript({ nim: `21111024410${(i + 1).toString().padStart(2, '0')}` }),
  );
  return issueBatch(
    {
      transcripts,
      grading: GRADING,
      batchId: '2027-1',
      issuer: ISSUER,
      chainId: CHAIN_ID,
      registry: REGISTRY,
    },
    { rng: seededRng(99) },
  );
}

describe('issueBatch', () => {
  it('menghasilkan satu kredensial per transkrip dengan batchRoot sama', () => {
    const { batchRoot, credentials } = issue(5);
    expect(credentials).toHaveLength(5);
    expect(batchRoot).toMatch(/^0x[0-9a-f]{64}$/);
    for (const c of credentials) {
      expect(c.version).toBe('tcred/1');
      expect(c.batch.root).toBe(batchRoot);
      expect(c.chainId).toBe(CHAIN_ID);
      expect(c.batch.txHash).toBeNull();
      expect(c.batch.anchoredAt).toBeNull();
    }
  });

  it('setiap transkrip punya transcriptId unik', () => {
    const { credentials } = issue(5);
    const ids = new Set(credentials.map((c) => c.transcript.transcriptId));
    expect(ids.size).toBe(5);
  });

  it('kredensial yang diterbitkan lolos verifikasi offline untuk semua daun', () => {
    const { credentials } = issue(3);
    for (const c of credentials) {
      const pres = createPresentation(
        c,
        c.leaves.map((l) => l.key),
      );
      const res = verifyPresentationOffline(pres);
      expect(res.ok).toBe(true);
    }
  });

  it('menyertakan daun atribut IPK dan totalSks yang dihitung', () => {
    const { credentials } = issue(1);
    const c = credentials[0]!;
    expect(c.leaves.find((l) => l.key === 'attr:ipk')!.value).toBe('"3.50"');
    expect(c.leaves.find((l) => l.key === 'attr:totalSks')!.value).toBe('10');
  });
});

describe('attachAnchor', () => {
  it('mengisi txHash & anchoredAt tanpa mengubah kredensial asli', () => {
    const { credentials } = issue(1);
    const original = credentials[0]!;
    const txHash = `0x${'cd'.repeat(32)}` as Hex;
    const anchored = attachAnchor(original, { txHash, anchoredAt: '2027-02-20T03:12:00Z' });

    expect(anchored.batch.txHash).toBe(txHash);
    expect(anchored.batch.anchoredAt).toBe('2027-02-20T03:12:00Z');
    // asli tidak berubah (immutable)
    expect(original.batch.txHash).toBeNull();
    expect(original.batch.anchoredAt).toBeNull();
  });
});
