import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { Faker, base, id_ID } from '@faker-js/faker';
import type { Transcript } from 'core';
import type { Flags } from './args';
import { numberFlag, requireString } from './args';
import { loadPrograms, type Program } from './config';

// Distribusi nilai sintetis (bobot). Menghasilkan IPK realistis ~3.x.
const GRADE_WEIGHTS = [
  { weight: 28, value: 'A' },
  { weight: 24, value: 'AB' },
  { weight: 22, value: 'B' },
  { weight: 12, value: 'BC' },
  { weight: 8, value: 'C' },
  { weight: 4, value: 'D' },
  { weight: 2, value: 'E' },
];

export interface GenerateOptions {
  count: number;
  seed: number;
  programs?: Program[];
}

function makeNim(index: number): string {
  // 9 digit prefix + 4 digit urut = 13 digit (mirip contoh PRD).
  return `211110244${String(index).padStart(4, '0')}`;
}

// Bangkitkan transkrip sintetis deterministik. Salt & transcriptId TIDAK dibuat di sini
// (itu urusan issue/core via CSPRNG) — transkrip bebas salt dan 100% reproducible per seed.
export function generateTranscripts(opts: GenerateOptions): Transcript[] {
  const programs = opts.programs ?? loadPrograms();
  const faker = new Faker({ locale: [id_ID, base] });
  faker.seed(opts.seed);

  const transcripts: Transcript[] = [];
  for (let i = 0; i < opts.count; i++) {
    const program = programs[i % programs.length]!;
    const nama = faker.person.fullName();
    const tanggalLulus = faker.date
      .between({ from: '2026-08-01', to: '2027-03-31' })
      .toISOString()
      .slice(0, 10);

    const courses = program.courses.map((c) => ({
      kode: c.kode,
      nama: c.nama,
      sks: c.sks,
      nilai: faker.helpers.weightedArrayElement(GRADE_WEIGHTS),
      semester: c.semester,
    }));

    transcripts.push({ nim: makeNim(i + 1), nama, prodi: program.prodi, tanggalLulus, courses });
  }
  return transcripts;
}

export function runGenerate(flags: Flags): void {
  const count = numberFlag(flags, 'count', 100);
  const seed = numberFlag(flags, 'seed', 42);
  const out = requireString(flags, 'out');

  const start = performance.now();
  const transcripts = generateTranscripts({ count, seed });
  const doc = {
    _note: 'data sintetis — bukan data pribadi asli',
    seed,
    count: transcripts.length,
    generatedAt: new Date().toISOString(),
    transcripts,
  };

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(doc, null, 2)}\n`);
  const ms = performance.now() - start;
  console.log(
    `generate: ${transcripts.length} transkrip (seed ${seed}) -> ${out} dalam ${ms.toFixed(0)} ms`,
  );
}
