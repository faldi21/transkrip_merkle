import type { Hex } from 'viem';
import { formatNomor, transcriptToLeaves, type PredikatRule, type Rng } from './leaf';
import type { Credential, Grading, Issuer, Transcript } from './schema';
import { buildBatchTree, buildTranscriptTree } from './tree';

export interface IssueBatchInput {
  transcripts: Transcript[];
  grading: Grading;
  batchId: string;
  issuer: Issuer;
  chainId: number;
  registry: Hex;
  // F8a: aturan predikat (opsional). Jika ada, setiap kredensial memperoleh daun attr:predikat.
  predikat?: PredikatRule[];
}

// F8a: nomor transkrip resmi per kredensial, sejajar urutan transcripts (UMKT-<batchId>-<urut>).
export interface IssuedNumbers {
  nomor: string;
  nim: string;
}

export interface IssueBatchResult {
  batchRoot: Hex;
  credentials: Credential[];
  numbers: IssuedNumbers[]; // F8a: nomor resmi per kredensial (urutan sama dengan transcripts)
}

// Bangun pohon per transkrip, lalu pohon batch, dan rakit kredensial per mahasiswa.
// Kredensial belum tercatat (txHash/anchoredAt = null); diisi kemudian oleh attachAnchor.
export function issueBatch(input: IssueBatchInput, opts?: { rng?: Rng }): IssueBatchResult {
  const { transcripts, grading, batchId, issuer, chainId, registry, predikat } = input;

  const numbers: IssuedNumbers[] = transcripts.map((t, i) => ({
    nomor: formatNomor(batchId, i + 1),
    nim: t.nim,
  }));

  const per = transcripts.map((t, i) => {
    const leaves = transcriptToLeaves(t, grading, {
      ...opts,
      nomor: numbers[i]!.nomor,
      predikat,
    });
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

  return { batchRoot: batch.root, credentials, numbers };
}

export function attachAnchor(c: Credential, a: { txHash: Hex; anchoredAt: string }): Credential {
  return { ...c, batch: { ...c.batch, txHash: a.txHash, anchoredAt: a.anchoredAt } };
}
