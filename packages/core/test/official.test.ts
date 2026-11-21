import type { PublicClient } from 'viem';
import { describe, expect, it } from 'vitest';
import {
  buildBatchTree,
  buildTranscriptTree,
  transcriptToLeaves,
  verifyOfficial,
  type Credential,
  type PredikatRule,
} from '../src/index';
import { CHAIN_ID, GRADING, ISSUER, REGISTRY, clone, makeCredential, sampleTranscript, seededRng } from './helpers';

const NOMOR = 'UMKT-2027-1-000001';
const PREDIKAT: PredikatRule[] = [
  { min: 3.51, label: 'Dengan Pujian' },
  { min: 3.01, label: 'Sangat Memuaskan' },
  { min: 0.0, label: 'Cukup' },
];

function mockClient(opts: { isValidRoot: boolean; issuer?: string; throwOn?: string }): PublicClient {
  return {
    readContract: async ({ functionName }: { functionName: string }) => {
      if (opts.throwOn === functionName) throw new Error('jaringan putus');
      if (functionName === 'isValidRoot') return opts.isValidRoot;
      if (functionName === 'getBatch') {
        return { issuer: opts.issuer ?? ISSUER.address, anchoredAt: 1n, count: 1, batchId: '2027-1' };
      }
      throw new Error(`fungsi tak terduga: ${functionName}`);
    },
  } as unknown as PublicClient;
}

describe('verifyOfficial — mode resmi (F8a)', () => {
  it('ASLI: kredensial utuh, nomor cocok, akar tercatat', async () => {
    const cred = makeCredential();
    const res = await verifyOfficial(cred, {
      nomor: NOMOR,
      client: mockClient({ isValidRoot: true }),
      expectedChainId: CHAIN_ID,
      grading: GRADING,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.warnings).toEqual([]);
      expect(res.disclosed.find((d) => d.key === 'attr:nomor')?.value).toBe(NOMOR);
    }
  });

  it('E_SCHEMA: bukan tcred/1', async () => {
    const res = await verifyOfficial({ foo: 'bar' }, {
      nomor: NOMOR,
      client: mockClient({ isValidRoot: true }),
    });
    expect(res).toMatchObject({ ok: false, code: 'E_SCHEMA' });
  });

  it('E_CHAIN_MISMATCH: chainId salah', async () => {
    const cred = clone(makeCredential());
    cred.chainId = 1;
    const res = await verifyOfficial(cred, { nomor: NOMOR, client: mockClient({ isValidRoot: true }) });
    expect(res).toMatchObject({ ok: false, code: 'E_CHAIN_MISMATCH' });
  });

  it('E_TREE_MISMATCH: satu nilai daun diubah (S11)', async () => {
    const cred = clone(makeCredential());
    const leaf = cred.leaves.find((l) => l.key.startsWith('course:'))!;
    const v = JSON.parse(leaf.value) as { nilai: string };
    v.nilai = v.nilai === 'A' ? 'E' : 'A';
    leaf.value = JSON.stringify(v);
    const res = await verifyOfficial(cred, { nomor: NOMOR, client: mockClient({ isValidRoot: true }) });
    expect(res).toMatchObject({ ok: false, code: 'E_TREE_MISMATCH' });
  });

  it('E_NUMBER_MISMATCH: nomor URL bukan milik kredensial (S10)', async () => {
    const cred = makeCredential();
    const res = await verifyOfficial(cred, {
      nomor: 'UMKT-2027-1-999999',
      client: mockClient({ isValidRoot: true }),
    });
    expect(res).toMatchObject({ ok: false, code: 'E_NUMBER_MISMATCH' });
  });

  it('E_ROOT_NOT_ANCHORED: akar tidak tercatat', async () => {
    const cred = makeCredential();
    const res = await verifyOfficial(cred, { nomor: NOMOR, client: mockClient({ isValidRoot: false }) });
    expect(res).toMatchObject({ ok: false, code: 'E_ROOT_NOT_ANCHORED' });
  });

  it('E_ISSUER_MISMATCH: penerbit pencatat berbeda', async () => {
    const cred = makeCredential();
    const res = await verifyOfficial(cred, {
      nomor: NOMOR,
      client: mockClient({ isValidRoot: true, issuer: '0x9999999999999999999999999999999999999999' }),
    });
    expect(res).toMatchObject({ ok: false, code: 'E_ISSUER_MISMATCH' });
  });

  it('E_RPC: kegagalan jaringan ≠ palsu', async () => {
    const cred = makeCredential();
    const res = await verifyOfficial(cred, {
      nomor: NOMOR,
      client: mockClient({ isValidRoot: true, throwOn: 'isValidRoot' }),
    });
    expect(res).toMatchObject({ ok: false, code: 'E_RPC' });
  });

  it('attr:predikat ikut pohon saat issueBatch diberi aturan predikat', () => {
    const leaves = transcriptToLeaves(sampleTranscript(), GRADING, {
      rng: seededRng(7),
      nomor: NOMOR,
      predikat: PREDIKAT,
    });
    expect(leaves.find((l) => l.key === 'attr:predikat')).toBeDefined();
    expect(leaves.find((l) => l.key === 'attr:nomor')).toBeDefined();
  });

  it('W_SUMMARY_INCONSISTENT: IPK ringkasan tak cocok dengan daun MK (tetap ASLI)', async () => {
    // Rakit kredensial dengan attr:ipk yang sengaja salah, lalu bangun pohon dari daun itu
    // (pohon tetap konsisten → bukan E_TREE_MISMATCH), hanya ringkasan yang tak konsisten.
    const leaves = transcriptToLeaves(sampleTranscript(), GRADING, { rng: seededRng(3), nomor: NOMOR });
    const ipkLeaf = leaves.find((l) => l.key === 'attr:ipk')!;
    ipkLeaf.value = JSON.stringify('1.00'); // IPK palsu
    const tree = buildTranscriptTree(leaves);
    const transcriptId = leaves[0]!.transcriptId;
    const batch = buildBatchTree([{ transcriptId, transcriptRoot: tree.root }]);
    const cred: Credential = {
      version: 'tcred/1',
      chainId: CHAIN_ID,
      registry: REGISTRY,
      issuer: ISSUER,
      batch: { batchId: '2027-1', root: batch.root, txHash: null, anchoredAt: null },
      transcript: { transcriptId, root: tree.root, batchProof: batch.proofs.get(transcriptId)! },
      leaves: leaves.map((l) => ({ key: l.key, value: l.value, salt: l.salt, proof: tree.proofs.get(l.key)! })),
    };
    const res = await verifyOfficial(cred, {
      nomor: NOMOR,
      client: mockClient({ isValidRoot: true }),
      grading: GRADING,
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.warnings).toContain('W_SUMMARY_INCONSISTENT');
  });
});
