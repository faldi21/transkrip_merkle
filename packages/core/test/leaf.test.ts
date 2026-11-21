import { StandardMerkleTree } from '@openzeppelin/merkle-tree';
import { describe, expect, it } from 'vitest';
import {
  BATCH_TYPES,
  LEAF_TYPES,
  batchLeafHash,
  computeIpk,
  computeTotalSks,
  leafHash,
  transcriptToLeaves,
  type LeafInput,
} from '../src/index';
import { GRADING, sampleTranscript, seededRng } from './helpers';

const TID = `0x${'11'.repeat(32)}` as const;
const SALT = `0x${'22'.repeat(32)}` as const;
const ROOT = `0x${'33'.repeat(32)}` as const;

describe('leafHash / batchLeafHash', () => {
  it('leafHash identik dengan StandardMerkleTree.leafHash', () => {
    const l: LeafInput = {
      transcriptId: TID,
      key: 'course:IF101',
      value: '{"nilai":"A"}',
      salt: SALT,
    };
    const tree = StandardMerkleTree.of([[l.transcriptId, l.key, l.value, l.salt]], [...LEAF_TYPES]);
    expect(leafHash(l)).toBe(tree.leafHash([l.transcriptId, l.key, l.value, l.salt]));
  });

  it('batchLeafHash identik dengan StandardMerkleTree.leafHash untuk daun batch', () => {
    const tree = StandardMerkleTree.of([[TID, ROOT]], [...BATCH_TYPES]);
    expect(batchLeafHash(TID, ROOT)).toBe(tree.leafHash([TID, ROOT]));
  });

  it('salt berbeda menghasilkan hash daun berbeda', () => {
    const base: LeafInput = { transcriptId: TID, key: 'attr:ipk', value: '"3.50"', salt: SALT };
    const other: LeafInput = { ...base, salt: `0x${'44'.repeat(32)}` };
    expect(leafHash(base)).not.toBe(leafHash(other));
  });
});

describe('computeTotalSks / computeIpk', () => {
  it('menghitung total SKS', () => {
    expect(computeTotalSks(sampleTranscript().courses)).toBe(10);
  });

  it('menghitung IPK berbobot dua desimal dari grading', () => {
    // (4*3 + 3*3 + 3.5*4) / 10 = 35/10 = 3.50
    expect(computeIpk(sampleTranscript().courses, GRADING)).toBe('3.50');
  });

  it('IPK 0.00 jika tidak ada SKS', () => {
    expect(computeIpk([], GRADING)).toBe('0.00');
    expect(computeTotalSks([])).toBe(0);
  });

  it('melempar galat untuk nilai yang tidak ada pada skala', () => {
    const courses = [{ kode: 'X', nama: 'X', sks: 3, nilai: 'Z', semester: 1 }];
    expect(() => computeIpk(courses, GRADING)).toThrow(/nilai tidak dikenal/);
  });
});

describe('transcriptToLeaves', () => {
  it('menyematkan transcriptId yang sama pada SETIAP daun', () => {
    const leaves = transcriptToLeaves(sampleTranscript(), GRADING, { rng: seededRng(7) });
    const ids = new Set(leaves.map((l) => l.transcriptId));
    expect(ids.size).toBe(1);
    expect([...ids][0]).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('memberi salt unik untuk setiap daun', () => {
    const leaves = transcriptToLeaves(sampleTranscript(), GRADING, { rng: seededRng(7) });
    const salts = new Set(leaves.map((l) => l.salt));
    expect(salts.size).toBe(leaves.length);
  });

  it('menghasilkan kunci atribut dan mata kuliah yang diharapkan', () => {
    const leaves = transcriptToLeaves(sampleTranscript(), GRADING, { rng: seededRng(7) });
    const keys = leaves.map((l) => l.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        'attr:nim',
        'attr:nama',
        'attr:prodi',
        'attr:ipk',
        'attr:totalSks',
        'attr:tanggalLulus',
        'course:IF101',
        'course:IF102',
        'course:IF103',
      ]),
    );
  });

  it('nilai IPK dan totalSks berupa JSON kanonis yang dihitung', () => {
    const leaves = transcriptToLeaves(sampleTranscript(), GRADING, { rng: seededRng(7) });
    expect(leaves.find((l) => l.key === 'attr:ipk')!.value).toBe('"3.50"');
    expect(leaves.find((l) => l.key === 'attr:totalSks')!.value).toBe('10');
  });

  it('determinisme: rng + transcriptId sama menghasilkan daun sama', () => {
    const a = transcriptToLeaves(sampleTranscript(), GRADING, {
      rng: seededRng(7),
      transcriptId: TID,
    });
    const b = transcriptToLeaves(sampleTranscript(), GRADING, {
      rng: seededRng(7),
      transcriptId: TID,
    });
    expect(a).toEqual(b);
  });

  it('memakai CSPRNG bawaan bila rng tidak di-inject', () => {
    const leaves = transcriptToLeaves(sampleTranscript(), GRADING);
    expect(leaves).toHaveLength(9);
    expect(new Set(leaves.map((l) => l.salt)).size).toBe(9);
    expect(new Set(leaves.map((l) => l.transcriptId)).size).toBe(1);
    expect(leaves[0]!.transcriptId).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('melempar galat jika kode mata kuliah duplikat', () => {
    const t = sampleTranscript({
      courses: [
        { kode: 'IF101', nama: 'A', sks: 3, nilai: 'A', semester: 1 },
        { kode: 'IF101', nama: 'B', sks: 3, nilai: 'B', semester: 2 },
      ],
    });
    expect(() => transcriptToLeaves(t, GRADING, { rng: seededRng(7) })).toThrow(/duplikat/);
  });
});
