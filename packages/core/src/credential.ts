import type { Hex } from 'viem';
import { transcriptToLeaves, type Rng } from './leaf';
import type { Credential, Grading, Issuer, Transcript } from './schema';
import { buildBatchTree, buildTranscriptTree } from './tree';

export interface IssueBatchInput {
  transcripts: Transcript[];
  grading: Grading;
  batchId: string;
  issuer: Issuer;
  chainId: number;
  registry: Hex;
}

export interface IssueBatchResult {
  batchRoot: Hex;
  credentials: Credential[];
}

// Bangun pohon per transkrip, lalu pohon batch, dan rakit kredensial per mahasiswa.
// Kredensial belum tercatat (txHash/anchoredAt = null); diisi kemudian oleh attachAnchor.
export function issueBatch(input: IssueBatchInput, opts?: { rng?: Rng }): IssueBatchResult {
  const { transcripts, grading, batchId, issuer, chainId, registry } = input;

  const per = transcripts.map((t) => {
    const leaves = transcriptToLeaves(t, grading, opts);
    const tree = buildTranscriptTree(leaves);
    // setiap transkrip punya minimal daun atribut, jadi leaves[0] selalu ada.
    const transcriptId = leaves[0]!.transcriptId;
    return { leaves, tree, transcriptId };
  });

  const batch = buildBatchTree(
    per.map((p) => ({ transcriptId: p.transcriptId, transcriptRoot: p.tree.root })),
  );

  const credentials: Credential[] = per.map((p) => ({
    version: 'tcred/1',
    chainId,
    registry,
    issuer,
    batch: { batchId, root: batch.root, txHash: null, anchoredAt: null },
    transcript: {
      transcriptId: p.transcriptId,
      root: p.tree.root,
      batchProof: batch.proofs.get(p.transcriptId)!,
    },
    leaves: p.leaves.map((l) => ({
      key: l.key,
      value: l.value,
      salt: l.salt,
      proof: p.tree.proofs.get(l.key)!,
    })),
  }));

  return { batchRoot: batch.root, credentials };
}

export function attachAnchor(c: Credential, a: { txHash: Hex; anchoredAt: string }): Credential {
  return { ...c, batch: { ...c.batch, txHash: a.txHash, anchoredAt: a.anchoredAt } };
}
