import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { computeIpk, createPresentation, verifyPresentationOffline, type Issuer } from 'core';
import type { Hex } from 'viem';
import { afterAll, describe, expect, it } from 'vitest';
import { loadGrading, loadPrograms } from '../src/config';
import { generateTranscripts } from '../src/generate';
import { buildBatch, readTranscripts, writeIssueOutput } from '../src/issue';

const GRADING = loadGrading();
const PROGRAMS = loadPrograms();
const ISSUER: Issuer = { address: `0x${'1'.repeat(40)}` as Hex, name: 'UMKT (data sintetis)' };
const REGISTRY = `0x${'2'.repeat(40)}` as Hex;

function issue(count: number, seed = 42) {
  const transcripts = generateTranscripts({ count, seed, programs: PROGRAMS });
  const { batchRoot, credentials } = buildBatch({
    transcripts,
    batchId: '2027-1',
    issuer: ISSUER,
    chainId: 84532,
    registry: REGISTRY,
    grading: GRADING,
  });
  return { transcripts, batchRoot, credentials };
}

const tmpDirs: string[] = [];
function tmp(): string {
  const d = mkdtempSync(join(tmpdir(), 'tm-issue-'));
  tmpDirs.push(d);
  return d;
}
afterAll(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});

describe('buildBatch', () => {
  it('kredensial yang diterbitkan lolos verifikasi offline (semua daun)', () => {
    const { credentials } = issue(3);
    for (const c of credentials) {
      const pres = createPresentation(
        c,
        c.leaves.map((l) => l.key),
      );
      expect(verifyPresentationOffline(pres).ok).toBe(true);
    }
  });

  it('IPK dan total SKS dihitung benar dari grading', () => {
    const { transcripts, credentials } = issue(3);
    for (let i = 0; i < credentials.length; i++) {
      const c = credentials[i]!;
      const expectedIpk = computeIpk(transcripts[i]!.courses, GRADING);
      expect(c.leaves.find((l) => l.key === 'attr:ipk')!.value).toBe(JSON.stringify(expectedIpk));
      expect(c.leaves.find((l) => l.key === 'attr:totalSks')!.value).toBe('144');
    }
  });

  it('salt dari CSPRNG: dua penerbitan beda salt, tapi nilai daun identik', () => {
    const transcripts = generateTranscripts({ count: 1, seed: 42, programs: PROGRAMS });
    const common = {
      transcripts,
      batchId: '2027-1',
      issuer: ISSUER,
      chainId: 84532,
      registry: REGISTRY,
      grading: GRADING,
    };
    const a = buildBatch(common).credentials[0]!;
    const b = buildBatch(common).credentials[0]!;

    const valuesA = a.leaves.map((l) => `${l.key}=${l.value}`);
    const valuesB = b.leaves.map((l) => `${l.key}=${l.value}`);
    expect(valuesA).toEqual(valuesB); // isi sama

    const saltsA = a.leaves.map((l) => l.salt);
    const saltsB = b.leaves.map((l) => l.salt);
    expect(saltsA).not.toEqual(saltsB); // salt berbeda (acak)
    expect(a.transcript.root).not.toBe(b.transcript.root); // root ikut berbeda
  });
});

describe('writeIssueOutput + readTranscripts', () => {
  it('menulis batch.json dan credentials/<nim>.json', () => {
    const { transcripts, batchRoot, credentials } = issue(4);
    const out = tmp();
    writeIssueOutput({
      outDir: out,
      batchId: '2027-1',
      batchRoot,
      chainId: 84532,
      registry: REGISTRY,
      issuer: ISSUER,
      transcripts,
      credentials,
    });

    const batch: { count: number; root: string; batchId: string } = JSON.parse(
      readFileSync(join(out, 'batch.json'), 'utf8'),
    );
    expect(batch.count).toBe(4);
    expect(batch.root).toBe(batchRoot);
    expect(batch.batchId).toBe('2027-1');

    const files = readdirSync(join(out, 'credentials')).sort();
    expect(files).toEqual(transcripts.map((t) => `${t.nim}.json`).sort());
  });

  it('membaca file wrapper {transcripts} maupun array polos', () => {
    const transcripts = generateTranscripts({ count: 2, seed: 9, programs: PROGRAMS });
    const dir = tmp();
    const wrapPath = join(dir, 'wrap.json');
    const arrPath = join(dir, 'arr.json');
    writeFileSync(wrapPath, JSON.stringify({ _note: 'data sintetis', transcripts }));
    writeFileSync(arrPath, JSON.stringify(transcripts));
    expect(readTranscripts(wrapPath)).toEqual(transcripts);
    expect(readTranscripts(arrPath)).toEqual(transcripts);
  });
});

describe('kinerja', () => {
  it('menerbitkan 1.000 transkrip dalam < 30 detik', { timeout: 60_000 }, () => {
    const start = performance.now();
    const transcripts = generateTranscripts({ count: 1000, seed: 42, programs: PROGRAMS });
    const { batchRoot, credentials } = buildBatch({
      transcripts,
      batchId: '2027-1',
      issuer: ISSUER,
      chainId: 84532,
      registry: REGISTRY,
      grading: GRADING,
    });
    const out = tmp();
    writeIssueOutput({
      outDir: out,
      batchId: '2027-1',
      batchRoot,
      chainId: 84532,
      registry: REGISTRY,
      issuer: ISSUER,
      transcripts,
      credentials,
    });
    const ms = performance.now() - start;
    console.log(`[kinerja] generate+issue+tulis 1.000 transkrip: ${ms.toFixed(0)} ms`);
    expect(credentials).toHaveLength(1000);
    expect(ms).toBeLessThan(30_000);
  });
});
