// Uji end-to-end F8a: verifikasi mode resmi atas kredensial yang diambil dari server API.
// Pemakaian: tsx experiments/f8a-verify.ts <path-kredensial.json> <nomor>
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifyOfficial } from 'core';
import { createPublicClient, http } from 'viem';
import { baseSepolia } from 'viem/chains';
import { REPO_ROOT, getRpcUrl, loadEnvFile } from './lib';

loadEnvFile();

const [credPath, nomor] = process.argv.slice(2);
if (!credPath || !nomor) {
  console.error('Pemakaian: tsx experiments/f8a-verify.ts <kredensial.json> <nomor>');
  process.exit(1);
}

const cred: unknown = JSON.parse(readFileSync(credPath, 'utf8'));
const grading = JSON.parse(readFileSync(join(REPO_ROOT, 'config', 'grading.json'), 'utf8'));
const client = createPublicClient({ chain: baseSepolia, transport: http(getRpcUrl()) });

const res = await verifyOfficial(cred, { nomor, client, expectedChainId: 84532, grading });
if (res.ok) {
  const nama = res.disclosed.find((d) => d.key === 'attr:nama')?.value;
  const ipk = res.disclosed.find((d) => d.key === 'attr:ipk')?.value;
  const predikat = res.disclosed.find((d) => d.key === 'attr:predikat')?.value;
  console.log(`ASLI — ${nama} · IPK ${ipk} · ${predikat} · warnings ${JSON.stringify(res.warnings)}`);
} else {
  console.log(`TIDAK SAH (${res.code}) — ${res.detail}`);
}
