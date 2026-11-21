import { describe, expect, it } from 'vitest';
import { canonicalJson } from '../src/index';

describe('canonicalJson', () => {
  it('menghasilkan string sama untuk urutan kunci yang berbeda', () => {
    const a = { b: 1, a: 2, c: 3 };
    const b = { c: 3, a: 2, b: 1 };
    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(canonicalJson(a)).toBe('{"a":2,"b":1,"c":3}');
  });

  it('mengurutkan kunci secara rekursif pada objek bersarang', () => {
    const v = { z: { y: 1, x: 2 }, a: [{ q: 1, p: 2 }] };
    expect(canonicalJson(v)).toBe('{"a":[{"p":2,"q":1}],"z":{"x":2,"y":1}}');
  });

  it('tanpa spasi', () => {
    expect(canonicalJson({ a: 1, b: [1, 2] })).not.toContain(' ');
  });

  it('angka tanpa nol di belakang yang tidak perlu', () => {
    expect(canonicalJson(1.0)).toBe('1');
    expect(canonicalJson(3.5)).toBe('3.5');
    expect(canonicalJson(144)).toBe('144');
    expect(canonicalJson(0)).toBe('0');
  });

  it('menangani tipe primitif', () => {
    expect(canonicalJson('abc')).toBe('"abc"');
    expect(canonicalJson(true)).toBe('true');
    expect(canonicalJson(false)).toBe('false');
    expect(canonicalJson(null)).toBe('null');
    expect(canonicalJson([])).toBe('[]');
    expect(canonicalJson({})).toBe('{}');
  });

  it('mengabaikan properti bernilai undefined pada objek', () => {
    expect(canonicalJson({ a: 1, b: undefined, c: 3 })).toBe('{"a":1,"c":3}');
  });

  it('menolak angka non-finite', () => {
    expect(() => canonicalJson(NaN)).toThrow();
    expect(() => canonicalJson(Infinity)).toThrow();
  });

  it('menolak bigint', () => {
    expect(() => canonicalJson(10n)).toThrow();
  });

  it('menolak tipe yang tidak didukung', () => {
    expect(() => canonicalJson(() => 1)).toThrow();
    expect(() => canonicalJson(Symbol('x'))).toThrow();
  });

  it('cocok dengan nilai daun contoh pada PRD', () => {
    const course = {
      kode: 'IF101',
      nama: 'Algoritma dan Pemrograman',
      nilai: 'A',
      semester: 1,
      sks: 3,
    };
    expect(canonicalJson(course)).toBe(
      '{"kode":"IF101","nama":"Algoritma dan Pemrograman","nilai":"A","semester":1,"sks":3}',
    );
  });
});
