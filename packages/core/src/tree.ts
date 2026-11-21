import { StandardMerkleTree } from '@openzeppelin/merkle-tree';
import type { Hex } from 'viem';
import { BATCH_TYPES, LEAF_TYPES, type LeafInput } from './leaf';

type TranscriptLeafValue = [string, string, string, string];
type BatchLeafValue = [string, string];

export interface TranscriptTree {
  root: Hex;
  proofs: Map<string, Hex[]>; // kunci daun -> bukti
  tree: StandardMerkleTree<TranscriptLeafValue>;
}

export function buildTranscriptTree(leaves: LeafInput[]): TranscriptTree {
  const values: TranscriptLeafValue[] = leaves.map((l) => [l.transcriptId, l.key, l.value, l.salt]);
  const tree = StandardMerkleTree.of(values, [...LEAF_TYPES]);
  const proofs = new Map<string, Hex[]>();
  for (const [i, v] of tree.entries()) {
    proofs.set(v[1], tree.getProof(i) as Hex[]);
  }
  return { root: tree.root as Hex, proofs, tree };
}

export interface BatchTree {
  root: Hex;
  proofs: Map<Hex, Hex[]>; // transcriptId -> bukti
  tree: StandardMerkleTree<BatchLeafValue>;
}

export function buildBatchTree(items: { transcriptId: Hex; transcriptRoot: Hex }[]): BatchTree {
  const values: BatchLeafValue[] = items.map((it) => [it.transcriptId, it.transcriptRoot]);
  const tree = StandardMerkleTree.of(values, [...BATCH_TYPES]);
  const proofs = new Map<Hex, Hex[]>();
  for (const [i, v] of tree.entries()) {
    proofs.set(v[0] as Hex, tree.getProof(i) as Hex[]);
  }
  return { root: tree.root as Hex, proofs, tree };
}
