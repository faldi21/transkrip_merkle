import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Grading, PredikatRule } from 'core';
import { z } from 'zod';
import { REPO_ROOT } from './paths';

const courseDefSchema = z.object({
  kode: z.string().min(1),
  nama: z.string().min(1),
  sks: z.number().int().min(2).max(4),
  semester: z.number().int().min(1).max(8),
});

const programSchema = z.object({
  prodi: z.string().min(1),
  kodePrefix: z.string().min(1),
  courses: z.array(courseDefSchema).min(1),
});

const programsFileSchema = z.object({
  _note: z.string().optional(),
  programs: z.array(programSchema).min(1),
});

const gradingFileSchema = z.record(z.string(), z.number());

export type CourseDef = z.infer<typeof courseDefSchema>;
export type Program = z.infer<typeof programSchema>;

export function loadPrograms(path = join(REPO_ROOT, 'config', 'programs.json')): Program[] {
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return programsFileSchema.parse(raw).programs;
}

export function loadGrading(path = join(REPO_ROOT, 'config', 'grading.json')): Grading {
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return gradingFileSchema.parse(raw);
}

const predikatFileSchema = z.object({
  _note: z.string().optional(),
  rules: z.array(z.object({ min: z.number(), label: z.string().min(1) })).min(1),
});

export function loadPredikat(path = join(REPO_ROOT, 'config', 'predikat.json')): PredikatRule[] {
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return predikatFileSchema.parse(raw).rules;
}
