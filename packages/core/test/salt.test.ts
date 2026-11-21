import { describe, expect, it } from 'vitest';
import { randomBytes32 } from '../src/index';

describe('randomBytes32', () => {
  it('menghasilkan hex 0x + 64 karakter', () => {
    const v = randomBytes32();
    expect(v).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('menghasilkan nilai unik (CSPRNG) pada banyak panggilan', () => {
    const n = 2000;
    const set = new Set<string>();
    for (let i = 0; i < n; i++) set.add(randomBytes32());
    expect(set.size).toBe(n);
  });
});
