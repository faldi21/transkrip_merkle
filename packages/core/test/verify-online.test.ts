import type { PublicClient } from 'viem';
import { describe, expect, it } from 'vitest';
import { verifyPresentation } from '../src/index';
import { ISSUER, clone, makePresentation } from './helpers';

// Mock PublicClient minimal: hanya readContract yang dipakai verifyPresentation.
// isValidRoot & getBatch dikontrol per-uji; tidak menyentuh jaringan.
function mockClient(opts: {
  isValidRoot: boolean;
  issuer?: string;
  throwOn?: 'isValidRoot' | 'getBatch';
}): PublicClient {
  return {
    readContract: async ({ functionName }: { functionName: string }) => {
      if (opts.throwOn === functionName) throw new Error('jaringan putus');
      if (functionName === 'isValidRoot') return opts.isValidRoot;
      if (functionName === 'getBatch') {
        return {
          issuer: opts.issuer ?? ISSUER.address,
          anchoredAt: 1n,
          count: 1,
          batchId: '2027-1',
        };
      }
      throw new Error(`fungsi tak terduga: ${functionName}`);
    },
  } as unknown as PublicClient;
}

describe('verifyPresentation — daring (tahap 6–7)', () => {
  it('SAH: akar tercatat & penerbit cocok', async () => {
    const pres = makePresentation(['attr:ipk', 'course:IF101']);
    const res = await verifyPresentation(pres, { client: mockClient({ isValidRoot: true }) });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.disclosed).toHaveLength(2);
      expect(res.timings.rpc).toBeGreaterThanOrEqual(0);
      expect(res.timings.total).toBeGreaterThanOrEqual(res.timings.rpc);
    }
  });

  it('E_ROOT_NOT_ANCHORED: isValidRoot = false', async () => {
    const pres = makePresentation(['attr:ipk']);
    const res = await verifyPresentation(pres, { client: mockClient({ isValidRoot: false }) });
    expect(res).toMatchObject({ ok: false, code: 'E_ROOT_NOT_ANCHORED' });
  });

  it('E_ISSUER_MISMATCH: penerbit pencatat berbeda', async () => {
    const pres = makePresentation(['attr:ipk']);
    const res = await verifyPresentation(pres, {
      client: mockClient({
        isValidRoot: true,
        issuer: '0x9999999999999999999999999999999999999999',
      }),
    });
    expect(res).toMatchObject({ ok: false, code: 'E_ISSUER_MISMATCH' });
  });

  it('E_RPC: kegagalan jaringan bukan berarti tidak sah', async () => {
    const pres = makePresentation(['attr:ipk']);
    const res = await verifyPresentation(pres, {
      client: mockClient({ isValidRoot: true, throwOn: 'isValidRoot' }),
    });
    expect(res).toMatchObject({ ok: false, code: 'E_RPC' });
  });

  it('galat off-chain berhenti sebelum RPC (rpc = 0)', async () => {
    const pres = clone(makePresentation(['attr:ipk']));
    pres.chainId = 1; // E_CHAIN_MISMATCH di tahap 3
    const res = await verifyPresentation(pres, { client: mockClient({ isValidRoot: true }) });
    expect(res).toMatchObject({ ok: false, code: 'E_CHAIN_MISMATCH' });
    expect(res.timings.rpc).toBe(0);
  });
});
