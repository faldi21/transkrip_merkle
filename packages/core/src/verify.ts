import { StandardMerkleTree } from '@openzeppelin/merkle-tree';
import { getAddress, type Hex, type PublicClient } from 'viem';
import { REGISTRY_ABI } from './abi';
import type { VerifyErrorCode } from './errors';
import { BATCH_TYPES, LEAF_TYPES } from './leaf';
import { presentationSchema } from './schema';

// Base Sepolia. Pemeriksa boleh menimpa lewat opts.expectedChainId.
export const DEFAULT_CHAIN_ID = 84532;

export interface Timings {
  parse: number; // ms parsing + validasi skema
  offchain: number; // ms verifikasi bukti off-chain
  rpc: number; // ms panggilan RPC (0 untuk verifikasi offline)
  total: number; // ms total
}

export type VerifyResult =
  | { ok: true; disclosed: { key: string; value: unknown }[]; timings: Timings }
  | { ok: false; code: VerifyErrorCode; detail: string; timings: Timings };

export interface OfflineOptions {
  expectedChainId?: number;
}

function now(): number {
  return performance.now();
}

// Verifikasi tanpa cek blockchain (tahap 1–5 dari PRD bagian 7). Dipakai eksperimen dan
// sebagai fondasi verifyPresentation daring (F4). Berhenti pada galat pertama.
export function verifyPresentationOffline(p: unknown, opts?: OfflineOptions): VerifyResult {
  const expectedChainId = opts?.expectedChainId ?? DEFAULT_CHAIN_ID;
  const start = now();
  let parseEnd = start;

  const fail = (code: VerifyErrorCode, detail: string): VerifyResult => {
    const end = now();
    return {
      ok: false,
      code,
      detail,
      timings: { parse: parseEnd - start, offchain: end - parseEnd, rpc: 0, total: end - start },
    };
  };

  // 1. skema tpres/1
  const parsed = presentationSchema.safeParse(p);
  parseEnd = now();
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join('.')})` : '';
    return fail('E_SCHEMA', `${issue?.message ?? 'skema tidak valid'}${where}`);
  }
  const pres = parsed.data;

  // 2. minimal satu daun; tidak ada kunci duplikat
  if (pres.leaves.length === 0) {
    return fail('E_EMPTY', 'presentasi tidak memuat satu pun daun');
  }
  const keys = pres.leaves.map((l) => l.key);
  if (new Set(keys).size !== keys.length) {
    return fail('E_DUPLICATE_KEY', 'terdapat kunci daun yang duplikat');
  }

  // 3. chainId sesuai harapan pemeriksa
  if (pres.chainId !== expectedChainId) {
    return fail(
      'E_CHAIN_MISMATCH',
      `chainId ${pres.chainId} tidak sesuai (diharapkan ${expectedChainId})`,
    );
  }

  // 4. setiap daun: bukti membawa ke transcript.root
  const { transcriptId, root: transcriptRoot } = pres.transcript;
  for (const leaf of pres.leaves) {
    const value = [transcriptId, leaf.key, leaf.value, leaf.salt];
    const okLeaf = StandardMerkleTree.verify(transcriptRoot, [...LEAF_TYPES], value, leaf.proof);
    if (!okLeaf) {
      return fail('E_LEAF_PROOF', `bukti daun gagal untuk kunci "${leaf.key}"`);
    }
  }

  // 5. daun batch (transcriptId, transcript.root): bukti membawa ke batch.root
  const batchValue = [transcriptId, transcriptRoot];
  const okBatch = StandardMerkleTree.verify(
    pres.batch.root,
    [...BATCH_TYPES],
    batchValue,
    pres.transcript.batchProof,
  );
  if (!okBatch) {
    return fail('E_TRANSCRIPT_PROOF', 'bukti transkrip tidak membawa ke akar batch');
  }

  const end = now();
  const disclosed = pres.leaves.map((l) => ({ key: l.key, value: JSON.parse(l.value) as unknown }));
  return {
    ok: true,
    disclosed,
    timings: { parse: parseEnd - start, offchain: end - parseEnd, rpc: 0, total: end - start },
  };
}

// Hanya readContract yang dipakai; tipe dipersempit agar PublicClient terspesialisasi
// (chain tertentu) tetap bisa diterima tanpa friksi varian generik viem.
export interface OnlineDeps {
  client: Pick<PublicClient, 'readContract'>;
  expectedChainId?: number;
}

// Verifikasi lengkap (tahap 1–7 PRD bagian 7): off-chain + cek blockchain.
// Tahap 6 isValidRoot, tahap 7 kecocokan penerbit. Kegagalan RPC → E_RPC (bukan "tidak sah").
export async function verifyPresentation(p: unknown, deps: OnlineDeps): Promise<VerifyResult> {
  const expectedChainId = deps.expectedChainId ?? DEFAULT_CHAIN_ID;

  // Tahap 1–5 off-chain. Jika sudah gagal, kembalikan apa adanya (rpc = 0).
  const offline = verifyPresentationOffline(p, { expectedChainId });
  if (!offline.ok) return offline;

  // Sudah lolos skema, aman untuk parse langsung demi mengambil registry/root/issuer.
  const pres = presentationSchema.parse(p);
  const { parse, offchain } = offline.timings;
  const rpcStart = now();

  const withRpc = (): Timings => {
    const rpc = now() - rpcStart;
    return { parse, offchain, rpc, total: parse + offchain + rpc };
  };

  try {
    const registry = getAddress(pres.registry) as Hex;
    const root = pres.batch.root as Hex;

    // Tahap 6: akar tercatat DAN penerbit masih memegang ISSUER_ROLE.
    const valid = (await deps.client.readContract({
      address: registry,
      abi: REGISTRY_ABI,
      functionName: 'isValidRoot',
      args: [root],
    })) as boolean;
    if (!valid) {
      return {
        ok: false,
        code: 'E_ROOT_NOT_ANCHORED',
        detail: 'akar batch tidak tercatat atau penerbitnya tidak lagi berperan',
        timings: withRpc(),
      };
    }

    // Tahap 7: penerbit pencatat == issuer.address pada presentasi.
    const batch = (await deps.client.readContract({
      address: registry,
      abi: REGISTRY_ABI,
      functionName: 'getBatch',
      args: [root],
    })) as { issuer: Hex };
    if (getAddress(batch.issuer) !== getAddress(pres.issuer.address)) {
      return {
        ok: false,
        code: 'E_ISSUER_MISMATCH',
        detail: `penerbit pencatat ${batch.issuer} tidak sama dengan ${pres.issuer.address}`,
        timings: withRpc(),
      };
    }

    return { ok: true, disclosed: offline.disclosed, timings: withRpc() };
  } catch (err) {
    return {
      ok: false,
      code: 'E_RPC',
      detail: `kegagalan RPC: ${err instanceof Error ? err.message : String(err)}`,
      timings: withRpc(),
    };
  }
}
