import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createPresentation, credentialSchema, type Presentation } from 'core';
import type { Flags } from './args';
import { requireString } from './args';

// Baca kredensial (tcred/1), buat presentasi hanya untuk kunci terpilih.
export function buildPresentation(credPath: string, keys: string[]): Presentation {
  const raw: unknown = JSON.parse(readFileSync(credPath, 'utf8'));
  const cred = credentialSchema.parse(raw);
  return createPresentation(cred, keys);
}

export function runPresent(flags: Flags): void {
  const credPath = requireString(flags, 'cred');
  const keysRaw = requireString(flags, 'keys');
  const out = requireString(flags, 'out');

  const keys = keysRaw
    .split(',')
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
  if (keys.length === 0) {
    throw new Error('--keys tidak boleh kosong (mis. course:IF101,attr:ipk)');
  }

  const pres = buildPresentation(credPath, keys);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(pres, null, 2)}\n`);
  console.log(`present: ${keys.length} baris diungkap -> ${out}`);
}
