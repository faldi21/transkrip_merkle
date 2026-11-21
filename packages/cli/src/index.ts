#!/usr/bin/env tsx
// CLI transkrip-merkle. Dispatcher perintah (lihat docs/PRD.md bagian 8).

import { join } from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { parseFlags } from './args';
import { assertChainId } from './env';
import { runFixtures } from './fixtures';
import { runGenerate } from './generate';
import { runIssue } from './issue';
import { REPO_ROOT } from './paths';

loadDotenv({ path: join(REPO_ROOT, '.env') });

const COMMANDS = ['generate', 'issue', 'anchor', 'present', 'verify', 'fixtures'] as const;

function usage(): void {
  console.log('Penggunaan: pnpm cli <perintah> [opsi]');
  console.log(`Perintah: ${COMMANDS.join(' | ')}`);
}

function main(): void {
  const [command, ...rest] = process.argv.slice(2);

  if (!command || command === '--help' || command === '-h') {
    usage();
    return;
  }
  if (!(COMMANDS as readonly string[]).includes(command)) {
    console.error(`Perintah tidak dikenal: ${command}`);
    usage();
    process.exitCode = 1;
    return;
  }

  // Tolak jalan bila CHAIN_ID ≠ 84532 (berlaku untuk semua perintah).
  assertChainId();

  const flags = parseFlags(rest);
  switch (command) {
    case 'generate':
      runGenerate(flags);
      break;
    case 'issue':
      runIssue(flags);
      break;
    case 'fixtures':
      runFixtures();
      break;
    default:
      console.error(`Perintah "${command}" belum diimplementasikan (menyusul di fase berikutnya).`);
      process.exitCode = 1;
  }
}

try {
  main();
} catch (err) {
  console.error(`Galat: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
