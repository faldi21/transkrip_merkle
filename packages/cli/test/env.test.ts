import { describe, expect, it } from 'vitest';
import { assertChainId, resolveIssueContext } from '../src/env';

// Kunci privat anvil publik (hanya untuk uji turunan alamat) — bukan rahasia.
const TEST_PK = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const TEST_ADDR = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';

describe('assertChainId', () => {
  it('lolos untuk 84532 atau CHAIN_ID tidak diset', () => {
    expect(() => assertChainId({})).not.toThrow();
    expect(() => assertChainId({ CHAIN_ID: '84532' })).not.toThrow();
  });

  it('menolak CHAIN_ID selain 84532', () => {
    expect(() => assertChainId({ CHAIN_ID: '1' })).toThrow(/84532/);
    expect(() => assertChainId({ CHAIN_ID: '11155111' })).toThrow(/ditolak/);
  });
});

describe('resolveIssueContext', () => {
  it('memakai placeholder bila env minimal', () => {
    const ctx = resolveIssueContext({ CHAIN_ID: '84532' });
    expect(ctx.chainId).toBe(84532);
    expect(ctx.registry).toMatch(/^0x0{40}$/);
    expect(ctx.issuer.address).toMatch(/^0x0{40}$/);
    expect(ctx.issuer.name).toContain('data sintetis');
  });

  it('memakai ISSUER_ADDRESS, REGISTRY_ADDRESS, dan ISSUER_NAME dari env', () => {
    const ctx = resolveIssueContext({
      CHAIN_ID: '84532',
      REGISTRY_ADDRESS: '0x1111111111111111111111111111111111111111',
      ISSUER_ADDRESS: TEST_ADDR,
      ISSUER_NAME: 'Kampus Uji',
    });
    expect(ctx.registry.toLowerCase()).toBe('0x1111111111111111111111111111111111111111');
    expect(ctx.issuer.address).toBe(TEST_ADDR);
    expect(ctx.issuer.name).toBe('Kampus Uji');
  });

  it('menurunkan alamat penerbit dari PRIVATE_KEY', () => {
    const ctx = resolveIssueContext({ CHAIN_ID: '84532', PRIVATE_KEY: TEST_PK });
    expect(ctx.issuer.address).toBe(TEST_ADDR);
  });

  it('menolak jalan bila CHAIN_ID salah', () => {
    expect(() => resolveIssueContext({ CHAIN_ID: '1' })).toThrow(/84532/);
  });
});
