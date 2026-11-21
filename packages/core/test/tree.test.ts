import { StandardMerkleTree } from '@openzeppelin/merkle-tree';
import type { Hex } from 'viem';
import { describe, expect, it } from 'vitest';
import {
  BATCH_TYPES,
  LEAF_TYPES,
  buildBatchTree,
  buildTranscriptTree,
  transcriptToLeaves,
} from '../src/index';
import { GRADING, sampleTranscript, seededRng } from './helpers';

describe('buildTranscriptTree', () => {
  it('menghasilkan root dan bukti per kunci yang terverifikasi', () => {
    const leaves = transcriptToLeaves(sampleTranscript(), GRADING, { rng: seededRng(3) });
    const { root, proofs } = buildTranscriptTree(leaves);
    expect(root).toMatch(/^0x[0-9a-f]{64}$/);
    expect(proofs.size).toBe(leaves.length);

    for (const l of leaves) {
      const proof = proofs.get(l.key)!;
      const ok = StandardMerkleTree.verify(
        root,
        [...LEAF_TYPES],
        [l.transcriptId, l.key, l.value, l.salt],
        proof,
      );
      expect(ok).toBe(true);
    }
  });

  it('bukti palsu tidak terverifikasi', () => {
    const leaves = transcriptToLeaves(sampleTranscript(), GRADING, { rng: seededRng(3) });
    const { root, proofs } = buildTranscriptTree(leaves);
    const first = leaves[0]!;
    const ok = StandardMerkleTree.verify(
      root,
      [...LEAF_TYPES],
      [first.transcriptId, first.key, '"nilai-palsu"', first.salt],
      proofs.get(first.key)!,
    );
    expect(ok).toBe(false);
  });
});

describe('buildBatchTree', () => {
  const items = [
    { transcriptId: `0x${'a1'.repeat(32)}` as Hex, transcriptRoot: `0x${'b1'.repeat(32)}` as Hex },
    { transcriptId: `0x${'a2'.repeat(32)}` as Hex, transcriptRoot: `0x${'b2'.repeat(32)}` as Hex },
    { transcriptId: `0x${'a3'.repeat(32)}` as Hex, transcriptRoot: `0x${'b3'.repeat(32)}` as Hex },
  ];

  it('menghasilkan bukti per transcriptId yang terverifikasi ke batch root', () => {
    const { root, proofs } = buildBatchTree(items);
    expect(proofs.size).toBe(items.length);
    for (const it of items) {
      const ok = StandardMerkleTree.verify(
        root,
        [...BATCH_TYPES],
        [it.transcriptId, it.transcriptRoot],
        proofs.get(it.transcriptId)!,
      );
      expect(ok).toBe(true);
    }
  });

  it('bekerja untuk batch berisi satu transkrip (bukti kosong)', () => {
    const single = [items[0]!];
    const { root, proofs } = buildBatchTree(single);
    const proof = proofs.get(single[0]!.transcriptId)!;
    expect(proof).toEqual([]);
    const ok = StandardMerkleTree.verify(
      root,
      [...BATCH_TYPES],
      [single[0]!.transcriptId, single[0]!.transcriptRoot],
      proof,
    );
    expect(ok).toBe(true);
  });
});
