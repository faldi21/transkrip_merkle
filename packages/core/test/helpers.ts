import type { Hex } from 'viem';
import {
  createPresentation,
  issueBatch,
  type Credential,
  type Grading,
  type Presentation,
  type Rng,
  type Transcript,
} from '../src/index';

// Skala nilai sesuai config/grading.json (PRD 5.1).
export const GRADING: Grading = { A: 4.0, AB: 3.5, B: 3.0, BC: 2.5, C: 2.0, D: 1.0, E: 0.0 };

export const ISSUER = {
  address: '0x1111111111111111111111111111111111111111' as Hex,
  name: 'Universitas Muhammadiyah Kalimantan Timur (data sintetis)',
};
export const REGISTRY = '0x2222222222222222222222222222222222222222' as Hex;
export const CHAIN_ID = 84532;

// RNG deterministik (LCG 256-bit) untuk uji — BUKAN untuk produksi.
export function seededRng(seed = 1): Rng {
  let state = BigInt(seed) & ((1n << 256n) - 1n);
  const mask = (1n << 256n) - 1n;
  return (): Hex => {
    state = (state * 6364136223846793005n + 1442695040888963407n) & mask;
    return `0x${state.toString(16).padStart(64, '0')}` as Hex;
  };
}

export function sampleTranscript(overrides: Partial<Transcript> = {}): Transcript {
  return {
    nim: '2111102441001',
    nama: 'Budi Sintetis',
    prodi: 'S1 Teknik Informatika',
    tanggalLulus: '2027-02-15',
    courses: [
      { kode: 'IF101', nama: 'Algoritma dan Pemrograman', sks: 3, nilai: 'A', semester: 1 },
      { kode: 'IF102', nama: 'Struktur Data', sks: 3, nilai: 'B', semester: 2 },
      { kode: 'IF103', nama: 'Basis Data', sks: 4, nilai: 'AB', semester: 3 },
    ],
    ...overrides,
  };
}

export function makeCredential(transcript: Transcript = sampleTranscript(), seed = 42): Credential {
  const { credentials } = issueBatch(
    {
      transcripts: [transcript],
      grading: GRADING,
      batchId: '2027-1',
      issuer: ISSUER,
      chainId: CHAIN_ID,
      registry: REGISTRY,
    },
    { rng: seededRng(seed) },
  );
  return credentials[0]!;
}

export function makePresentation(keys?: string[], seed = 42): Presentation {
  const cred = makeCredential(sampleTranscript(), seed);
  const selected = keys ?? cred.leaves.map((l) => l.key);
  return createPresentation(cred, selected);
}

export function clone<T>(v: T): T {
  return structuredClone(v);
}
