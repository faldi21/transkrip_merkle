import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  issueBatch,
  transcriptSchema,
  type Credential,
  type Grading,
  type Issuer,
  type Transcript,
} from 'core';
import { type Hex } from 'viem';
import { z } from 'zod';
import type { Flags } from './args';
import { requireString } from './args';
import { loadGrading } from './config';
import { resolveIssueContext } from './env';

// File masukan boleh berupa array transkrip polos atau objek {transcripts: [...]}.
const inputSchema = z.union([
  z.array(transcriptSchema),
  z.object({ transcripts: z.array(transcriptSchema) }).transform((o) => o.transcripts),
]);

export function readTranscripts(path: string): Transcript[] {
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return inputSchema.parse(raw);
}

export interface WriteBatchInput {
  outDir: string;
  batchId: string;
  batchRoot: Hex;
  chainId: number;
  registry: Hex;
  issuer: Issuer;
  transcripts: Transcript[];
  credentials: Credential[];
}

export function writeIssueOutput(input: WriteBatchInput): void {
  const { outDir, transcripts, credentials } = input;
  const credDir = join(outDir, 'credentials');
  mkdirSync(credDir, { recursive: true });

  for (let i = 0; i < credentials.length; i++) {
    const nim = transcripts[i]!.nim;
    writeFileSync(join(credDir, `${nim}.json`), `${JSON.stringify(credentials[i], null, 2)}\n`);
  }

  const batch = {
    version: 'tbatch/1',
    batchId: input.batchId,
    root: input.batchRoot,
    count: credentials.length,
    chainId: input.chainId,
    registry: input.registry,
    issuer: input.issuer,
    createdAt: new Date().toISOString(),
  };
  writeFileSync(join(outDir, 'batch.json'), `${JSON.stringify(batch, null, 2)}\n`);
}

export interface IssueParams {
  transcripts: Transcript[];
  batchId: string;
  issuer: Issuer;
  chainId: number;
  registry: Hex;
  grading: Grading;
}

export function buildBatch(params: IssueParams): { batchRoot: Hex; credentials: Credential[] } {
  return issueBatch({
    transcripts: params.transcripts,
    grading: params.grading,
    batchId: params.batchId,
    issuer: params.issuer,
    chainId: params.chainId,
    registry: params.registry,
  });
}

export function runIssue(flags: Flags): void {
  const inPath = requireString(flags, 'in');
  const batchId = requireString(flags, 'batch-id');
  const outDir = requireString(flags, 'out');

  const transcripts = readTranscripts(inPath);
  const grading = loadGrading();
  const { chainId, registry, issuer } = resolveIssueContext();

  const start = performance.now();
  const { batchRoot, credentials } = buildBatch({
    transcripts,
    batchId,
    issuer,
    chainId,
    registry,
    grading,
  });
  writeIssueOutput({
    outDir,
    batchId,
    batchRoot,
    chainId,
    registry,
    issuer,
    transcripts,
    credentials,
  });
  const ms = performance.now() - start;
  console.log(
    `issue: ${credentials.length} kredensial, batchRoot ${batchRoot} -> ${outDir} dalam ${ms.toFixed(0)} ms`,
  );
}
