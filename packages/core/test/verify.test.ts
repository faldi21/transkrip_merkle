import { describe, expect, it } from 'vitest';
import { DEFAULT_CHAIN_ID, verifyPresentationOffline } from '../src/index';
import { CHAIN_ID, clone, makeCredential, makePresentation, sampleTranscript } from './helpers';

describe('verifyPresentationOffline — presentasi sah', () => {
  it('menerima presentasi asli (1, 5, dan semua baris)', () => {
    const all = makePresentation();
    const keysAll = all.leaves.map((l) => l.key);

    for (const n of [1, 5, keysAll.length]) {
      const pres = makePresentation(keysAll.slice(0, n));
      const res = verifyPresentationOffline(pres);
      expect(res.ok).toBe(true);
      if (res.ok) expect(res.disclosed).toHaveLength(n);
    }
  });

  it('DEFAULT_CHAIN_ID adalah Base Sepolia (84532)', () => {
    expect(DEFAULT_CHAIN_ID).toBe(84532);
  });

  it('hanya mengungkap nilai dari daun yang dipilih, dengan value ter-parse', () => {
    const pres = makePresentation(['attr:ipk', 'course:IF101']);
    const res = verifyPresentationOffline(pres);
    expect(res.ok).toBe(true);
    if (res.ok) {
      const map = new Map(res.disclosed.map((d) => [d.key, d.value]));
      expect(map.get('attr:ipk')).toBe('3.50');
      expect(map.get('course:IF101')).toMatchObject({ kode: 'IF101', nilai: 'A', sks: 3 });
    }
  });

  it('mengisi timings (parse, offchain, rpc=0, total)', () => {
    const res = verifyPresentationOffline(makePresentation(['attr:ipk']));
    expect(res.timings.rpc).toBe(0);
    expect(res.timings.parse).toBeGreaterThanOrEqual(0);
    expect(res.timings.offchain).toBeGreaterThanOrEqual(0);
    expect(res.timings.total).toBeGreaterThanOrEqual(0);
  });
});

describe('verifyPresentationOffline — kode galat', () => {
  it('E_SCHEMA: bukan objek', () => {
    expect(verifyPresentationOffline('bukan json')).toMatchObject({ ok: false, code: 'E_SCHEMA' });
  });

  it('E_SCHEMA: versi salah (tcred/1)', () => {
    const pres = clone(makePresentation(['attr:ipk'])) as Record<string, unknown>;
    pres.version = 'tcred/1';
    expect(verifyPresentationOffline(pres)).toMatchObject({ ok: false, code: 'E_SCHEMA' });
  });

  it('E_SCHEMA: salt bukan bytes32', () => {
    const pres = clone(makePresentation(['attr:ipk']));
    pres.leaves[0]!.salt = '0x1234' as `0x${string}`;
    expect(verifyPresentationOffline(pres)).toMatchObject({ ok: false, code: 'E_SCHEMA' });
  });

  it('E_EMPTY: tidak ada daun', () => {
    const pres = clone(makePresentation(['attr:ipk']));
    pres.leaves = [];
    expect(verifyPresentationOffline(pres)).toMatchObject({ ok: false, code: 'E_EMPTY' });
  });

  it('E_DUPLICATE_KEY: kunci daun duplikat', () => {
    const pres = clone(makePresentation(['attr:ipk']));
    pres.leaves.push(clone(pres.leaves[0]!));
    expect(verifyPresentationOffline(pres)).toMatchObject({ ok: false, code: 'E_DUPLICATE_KEY' });
  });

  it('E_CHAIN_MISMATCH: expectedChainId berbeda', () => {
    const pres = makePresentation(['attr:ipk']);
    expect(verifyPresentationOffline(pres, { expectedChainId: 1 })).toMatchObject({
      ok: false,
      code: 'E_CHAIN_MISMATCH',
    });
  });

  it('E_CHAIN_MISMATCH: chainId pada presentasi dipalsukan', () => {
    const pres = clone(makePresentation(['attr:ipk']));
    pres.chainId = 1;
    expect(verifyPresentationOffline(pres, { expectedChainId: CHAIN_ID })).toMatchObject({
      ok: false,
      code: 'E_CHAIN_MISMATCH',
    });
  });

  it('E_LEAF_PROOF: nilai daun diubah', () => {
    const pres = clone(makePresentation(['course:IF101']));
    pres.leaves[0]!.value = '{"kode":"IF101","nama":"X","nilai":"A","semester":1,"sks":3}';
    expect(verifyPresentationOffline(pres)).toMatchObject({ ok: false, code: 'E_LEAF_PROOF' });
  });

  it('E_LEAF_PROOF: salt diubah', () => {
    const pres = clone(makePresentation(['attr:ipk']));
    pres.leaves[0]!.salt = `0x${'ff'.repeat(32)}`;
    expect(verifyPresentationOffline(pres)).toMatchObject({ ok: false, code: 'E_LEAF_PROOF' });
  });

  it('E_LEAF_PROOF: daun dari transkrip lain disisipkan', () => {
    const credB = makeCredential(sampleTranscript({ nim: '2111102441099' }), 7);
    const foreign = credB.leaves.find((l) => l.key === 'attr:ipk')!;
    const pres = clone(makePresentation(['attr:ipk']));
    pres.leaves[0] = clone(foreign); // kunci sama, tapi terikat ke transkrip lain
    expect(verifyPresentationOffline(pres)).toMatchObject({ ok: false, code: 'E_LEAF_PROOF' });
  });

  it('E_TRANSCRIPT_PROOF: batch.root diganti (bukti daun tetap sah)', () => {
    const pres = clone(makePresentation(['attr:ipk']));
    pres.batch.root = `0x${'ab'.repeat(32)}`;
    expect(verifyPresentationOffline(pres)).toMatchObject({
      ok: false,
      code: 'E_TRANSCRIPT_PROOF',
    });
  });

  it('E_TRANSCRIPT_PROOF: batchProof dirusak', () => {
    const pres = clone(makePresentation(['attr:ipk']));
    pres.transcript.batchProof = [`0x${'cd'.repeat(32)}`];
    expect(verifyPresentationOffline(pres)).toMatchObject({
      ok: false,
      code: 'E_TRANSCRIPT_PROOF',
    });
  });
});
