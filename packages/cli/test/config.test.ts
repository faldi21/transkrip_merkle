import { describe, expect, it } from 'vitest';
import { loadGrading, loadPrograms } from '../src/config';

describe('loadPrograms', () => {
  const programs = loadPrograms();

  it('memuat 2-3 prodi S1 sintetis', () => {
    expect(programs.length).toBeGreaterThanOrEqual(2);
    expect(programs.length).toBeLessThanOrEqual(3);
  });

  it('tiap prodi 45-60 mata kuliah, SKS 2-4, total sekitar 144', () => {
    for (const p of programs) {
      expect(p.courses.length).toBeGreaterThanOrEqual(45);
      expect(p.courses.length).toBeLessThanOrEqual(60);
      for (const c of p.courses) {
        expect(c.sks).toBeGreaterThanOrEqual(2);
        expect(c.sks).toBeLessThanOrEqual(4);
        expect(c.semester).toBeGreaterThanOrEqual(1);
        expect(c.semester).toBeLessThanOrEqual(8);
      }
      const total = p.courses.reduce((s, c) => s + c.sks, 0);
      expect(total).toBeGreaterThanOrEqual(140);
      expect(total).toBeLessThanOrEqual(148);
    }
  });

  it('kode mata kuliah unik dalam satu prodi', () => {
    for (const p of programs) {
      const kodes = new Set(p.courses.map((c) => c.kode));
      expect(kodes.size).toBe(p.courses.length);
    }
  });
});

describe('loadGrading', () => {
  it('memuat skala nilai A-E', () => {
    const grading = loadGrading();
    expect(grading).toMatchObject({ A: 4.0, AB: 3.5, B: 3.0, BC: 2.5, C: 2.0, D: 1.0, E: 0.0 });
  });
});
