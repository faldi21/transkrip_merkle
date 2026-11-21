import { StandardMerkleTree } from '@openzeppelin/merkle-tree';
import { getAddress, type Hex, type PublicClient } from 'viem';
import { REGISTRY_ABI } from './abi';
import type { OfficialErrorCode, OfficialWarningCode } from './errors';
import { BATCH_TYPES, computeIpk, computeTotalSks } from './leaf';
import { credentialSchema, type Course, type Grading } from './schema';
import { buildTranscriptTree } from './tree';
import { DEFAULT_CHAIN_ID, type Timings } from './verify';

// Verifikasi mode resmi (F8a, PRD bagian 5). Kredensial LENGKAP (tcred/1) diambil dari server
// kampus memakai nomor+kode; verifikasi membuktikan keutuhan seluruh isi transkrip.
export interface OfficialDisclosed {
  key: string;
  value: unknown;
}

export type OfficialResult =
  | {
      ok: true;
      disclosed: OfficialDisclosed[];
      warnings: OfficialWarningCode[];
      timings: Timings;
    }
  | { ok: false; code: OfficialErrorCode; detail: string; timings: Timings };

export interface OfficialDeps {
  nomor: string;
  client: Pick<PublicClient, 'readContract'>;
  expectedChainId?: number;
  grading?: Grading; // untuk peringatan W_SUMMARY_INCONSISTENT (opsional)
}

function now(): number {
  return performance.now();
}

// Bangun ulang pohon transkrip dari SEMUA daun dan bandingkan akarnya dengan transcript.root.
// Lebih ketat daripada cek bukti per daun: menjamin tidak ada daun yang ditambah/dihapus/diubah.
export async function verifyOfficial(cred: unknown, deps: OfficialDeps): Promise<OfficialResult> {
  const expectedChainId = deps.expectedChainId ?? DEFAULT_CHAIN_ID;
  const start = now();
  let parseEnd = start;
  let offchainEnd = start;

  const timings = (): Timings => {
    const total = now() - start;
    return {
      parse: parseEnd - start,
      offchain: offchainEnd - parseEnd,
      rpc: now() - offchainEnd,
      total,
    };
  };
  const fail = (code: OfficialErrorCode, detail: string): OfficialResult => ({
    ok: false,
    code,
    detail,
    timings: timings(),
  });

  // 1. skema tcred/1
  const parsed = credentialSchema.safeParse(cred);
  parseEnd = now();
  offchainEnd = now();
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.length ? ` (${issue.path.join('.')})` : '';
    return fail('E_SCHEMA', `${issue?.message ?? 'skema tidak valid'}${where}`);
  }
  const c = parsed.data;

  // 2. chainId
  if (c.chainId !== expectedChainId) {
    offchainEnd = now();
    return fail('E_CHAIN_MISMATCH', `chainId ${c.chainId} tidak sesuai (diharapkan ${expectedChainId})`);
  }

  // 3. bangun ulang seluruh pohon → akar harus sama dengan transcript.root
  const leaves = c.leaves.map((l) => ({
    transcriptId: c.transcript.transcriptId as Hex,
    key: l.key,
    value: l.value,
    salt: l.salt as Hex,
  }));
  let rebuiltRoot: Hex;
  try {
    rebuiltRoot = buildTranscriptTree(leaves).root;
  } catch (err) {
    offchainEnd = now();
    return fail('E_TREE_MISMATCH', `gagal membangun ulang pohon: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (rebuiltRoot.toLowerCase() !== c.transcript.root.toLowerCase()) {
    offchainEnd = now();
    return fail('E_TREE_MISMATCH', 'akar hasil bangun-ulang pohon tidak sama dengan transcript.root');
  }

  // 4. attr:nomor sama dengan nomor pada URL
  const nomorLeaf = c.leaves.find((l) => l.key === 'attr:nomor');
  const nomorValue = nomorLeaf ? (JSON.parse(nomorLeaf.value) as unknown) : undefined;
  if (nomorValue !== deps.nomor) {
    offchainEnd = now();
    return fail('E_NUMBER_MISMATCH', `nomor pada transkrip (${String(nomorValue)}) ≠ nomor diminta (${deps.nomor})`);
  }

  // 5. bukti batch membawa (transcriptId, transcript.root) ke batch.root
  const okBatch = StandardMerkleTree.verify(
    c.batch.root,
    [...BATCH_TYPES],
    [c.transcript.transcriptId, c.transcript.root],
    c.transcript.batchProof,
  );
  offchainEnd = now();
  if (!okBatch) {
    return fail('E_TRANSCRIPT_PROOF', 'bukti transkrip tidak membawa ke akar batch');
  }

  // 6 & 7. cek on-chain: akar valid + penerbit cocok
  try {
    const registry = getAddress(c.registry) as Hex;
    const root = c.batch.root as Hex;
    const valid = (await deps.client.readContract({
      address: registry,
      abi: REGISTRY_ABI,
      functionName: 'isValidRoot',
      args: [root],
    })) as boolean;
    if (!valid) {
      return fail('E_ROOT_NOT_ANCHORED', 'akar batch tidak tercatat atau penerbitnya tidak lagi berperan');
    }
    const batch = (await deps.client.readContract({
      address: registry,
      abi: REGISTRY_ABI,
      functionName: 'getBatch',
      args: [root],
    })) as { issuer: Hex };
    if (getAddress(batch.issuer) !== getAddress(c.issuer.address)) {
      return fail('E_ISSUER_MISMATCH', `penerbit pencatat ${batch.issuer} ≠ ${c.issuer.address}`);
    }
  } catch (err) {
    return fail('E_RPC', `kegagalan RPC: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 8. (peringatan) IPK & total SKS dihitung ulang dari daun MK — tidak menggagalkan.
  const warnings: OfficialWarningCode[] = [];
  const courses: Course[] = [];
  for (const l of c.leaves) {
    if (l.key.startsWith('course:')) courses.push(JSON.parse(l.value) as Course);
  }
  const totalSksLeaf = c.leaves.find((l) => l.key === 'attr:totalSks');
  if (totalSksLeaf && courses.length > 0) {
    const expected = computeTotalSks(courses);
    if (JSON.parse(totalSksLeaf.value) !== expected) warnings.push('W_SUMMARY_INCONSISTENT');
  }
  const ipkLeaf = c.leaves.find((l) => l.key === 'attr:ipk');
  if (deps.grading && ipkLeaf && courses.length > 0) {
    const expected = computeIpk(courses, deps.grading);
    if (JSON.parse(ipkLeaf.value) !== expected && !warnings.includes('W_SUMMARY_INCONSISTENT')) {
      warnings.push('W_SUMMARY_INCONSISTENT');
    }
  }

  const disclosed = c.leaves.map((l) => ({ key: l.key, value: JSON.parse(l.value) as unknown }));
  return { ok: true, disclosed, warnings, timings: timings() };
}
