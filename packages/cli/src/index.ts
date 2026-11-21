#!/usr/bin/env tsx
// CLI transkrip-merkle. Dispatcher perintah.
// Kerangka F0: perintah belum diimplementasikan (lihat docs/PRD.md bagian 8).

const COMMANDS = ['generate', 'issue', 'anchor', 'present', 'verify', 'fixtures'] as const;

function usage(): void {
  console.log('Penggunaan: pnpm cli <perintah> [opsi]');
  console.log(`Perintah: ${COMMANDS.join(' | ')}`);
}

function main(): void {
  const command = process.argv[2];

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

  console.error(`Perintah "${command}" belum diimplementasikan (kerangka F0).`);
  process.exitCode = 1;
}

main();
