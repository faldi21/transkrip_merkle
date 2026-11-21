import { describe, expect, it } from 'vitest';
import { loadGrading, loadPrograms } from '../src/config';
import { generateTranscripts } from '../src/generate';

const PROGRAMS = loadPrograms();
const GRADING = loadGrading();

describe('generateTranscripts', () => {
  it('seed sama menghasilkan transkrip identik', () => {
    const a = generateTranscripts({ count: 10, seed: 42 });
    const b = generateTranscripts({ count: 10, seed: 42 });
    expect(a).toEqual(b);
  });

  it('seed berbeda menghasilkan transkrip berbeda', () => {
    const a = generateTranscripts({ count: 10, seed: 42 });
    const b = generateTranscripts({ count: 10, seed: 43 });
    expect(a).not.toEqual(b);
  });

  it('menghormati count dan membuat NIM unik 13 digit', () => {
    const ts = generateTranscripts({ count: 25, seed: 7 });
    expect(ts).toHaveLength(25);
    const nims = new Set(ts.map((t) => t.nim));
    expect(nims.size).toBe(25);
    for (const t of ts) expect(t.nim).toMatch(/^\d{13}$/);
  });

  it('setiap transkrip memakai kurikulum penuh satu prodi (total ~144 SKS)', () => {
    const ts = generateTranscripts({ count: 6, seed: 1, programs: PROGRAMS });
    const prodiSet = new Set(PROGRAMS.map((p) => p.prodi));
    for (const t of ts) {
      expect(prodiSet.has(t.prodi)).toBe(true);
      const program = PROGRAMS.find((p) => p.prodi === t.prodi)!;
      expect(t.courses).toHaveLength(program.courses.length);
      const total = t.courses.reduce((s, c) => s + c.sks, 0);
      expect(total).toBe(144);
    }
  });

  it('memakai beberapa prodi (round-robin) untuk count besar', () => {
    const ts = generateTranscripts({ count: 9, seed: 1, programs: PROGRAMS });
    expect(new Set(ts.map((t) => t.prodi)).size).toBe(PROGRAMS.length);
  });

  it('nilai selalu ada pada skala grading', () => {
    const ts = generateTranscripts({ count: 20, seed: 3 });
    const grades = new Set(Object.keys(GRADING));
    for (const t of ts) for (const c of t.courses) expect(grades.has(c.nilai)).toBe(true);
  });

  it('tanggalLulus format ISO YYYY-MM-DD', () => {
    const ts = generateTranscripts({ count: 3, seed: 3 });
    for (const t of ts) expect(t.tanggalLulus).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
