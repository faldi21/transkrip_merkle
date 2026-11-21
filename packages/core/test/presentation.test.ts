import { describe, expect, it } from 'vitest';
import { createPresentation } from '../src/index';
import { makeCredential } from './helpers';

describe('createPresentation', () => {
  it('hanya memuat daun untuk kunci terpilih', () => {
    const cred = makeCredential();
    const pres = createPresentation(cred, ['attr:ipk', 'course:IF101']);
    expect(pres.leaves.map((l) => l.key).sort()).toEqual(['attr:ipk', 'course:IF101']);
  });

  it('tidak membocorkan daun lain maupun salt-nya', () => {
    const cred = makeCredential();
    const pres = createPresentation(cred, ['attr:ipk']);
    const hiddenSalts = cred.leaves.filter((l) => l.key !== 'attr:ipk').map((l) => l.salt);
    const presSalts = pres.leaves.map((l) => l.salt);
    for (const s of hiddenSalts) expect(presSalts).not.toContain(s);
    expect(pres.leaves).toHaveLength(1);
  });

  it('menandai versi tpres/1 dan menyertakan createdAt ISO 8601', () => {
    const pres = createPresentation(makeCredential(), ['attr:ipk']);
    expect(pres.version).toBe('tpres/1');
    expect(() => new Date(pres.createdAt).toISOString()).not.toThrow();
    expect(new Date(pres.createdAt).toISOString()).toBe(pres.createdAt);
  });

  it('mempertahankan batch, transcript, dan issuer dari kredensial', () => {
    const cred = makeCredential();
    const pres = createPresentation(cred, ['attr:ipk']);
    expect(pres.batch).toEqual(cred.batch);
    expect(pres.transcript).toEqual(cred.transcript);
    expect(pres.issuer).toEqual(cred.issuer);
  });

  it('menghapus duplikat kunci', () => {
    const pres = createPresentation(makeCredential(), ['attr:ipk', 'attr:ipk']);
    expect(pres.leaves).toHaveLength(1);
  });

  it('melempar galat untuk daftar kunci kosong', () => {
    expect(() => createPresentation(makeCredential(), [])).toThrow(/minimal/);
  });

  it('melempar galat untuk kunci yang tidak ada pada kredensial', () => {
    expect(() => createPresentation(makeCredential(), ['course:TIDAK-ADA'])).toThrow(/tidak ada/);
  });
});
