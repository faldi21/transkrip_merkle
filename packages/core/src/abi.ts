// ABI TranscriptRegistry (lihat contracts/src/TranscriptRegistry.sol). Dibagikan antara
// verifikasi daring (verify.ts) dan CLI (anchor via writeContract). Jangan duplikasi.
export const REGISTRY_ABI = [
  {
    type: 'function',
    name: 'isValidRoot',
    stateMutability: 'view',
    inputs: [{ name: 'root', type: 'bytes32' }],
    outputs: [{ type: 'bool' }],
  },
  {
    type: 'function',
    name: 'getBatch',
    stateMutability: 'view',
    inputs: [{ name: 'root', type: 'bytes32' }],
    outputs: [
      {
        type: 'tuple',
        components: [
          { name: 'issuer', type: 'address' },
          { name: 'anchoredAt', type: 'uint64' },
          { name: 'count', type: 'uint32' },
          { name: 'batchId', type: 'string' },
        ],
      },
    ],
  },
  {
    type: 'function',
    name: 'anchorBatch',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'root', type: 'bytes32' },
      { name: 'batchId', type: 'string' },
      { name: 'count', type: 'uint32' },
    ],
    outputs: [],
  },
  {
    type: 'event',
    name: 'BatchAnchored',
    inputs: [
      { name: 'root', type: 'bytes32', indexed: true },
      { name: 'issuer', type: 'address', indexed: true },
      { name: 'batchId', type: 'string', indexed: false },
      { name: 'count', type: 'uint32', indexed: false },
    ],
  },
] as const;
