import { readFileSync } from 'node:fs';
import { verifyPresentation, verifyPresentationOffline, type VerifyResult } from 'core';
import { createPublicClient, http } from 'viem';
import { baseSepolia } from 'viem/chains';
import type { Flags } from './args';
import { requireString } from './args';
import { BASE_SEPOLIA_CHAIN_ID, getRpcUrl } from './env';

function printResult(res: VerifyResult): void {
  const t = res.timings;
  if (res.ok) {
    console.log('Status: SAH');
    console.log('Baris diungkap:');
    for (const d of res.disclosed) {
      console.log(`  - ${d.key}: ${JSON.stringify(d.value)}`);
    }
  } else {
    console.log('Status: TIDAK SAH');
    console.log(`Kode galat: ${res.code}`);
    console.log(`Penjelasan: ${res.detail}`);
  }
  console.log(
    `Waktu (ms): parse ${t.parse.toFixed(1)} | offchain ${t.offchain.toFixed(1)} | rpc ${t.rpc.toFixed(1)} | total ${t.total.toFixed(1)}`,
  );
}

export async function runVerify(flags: Flags): Promise<void> {
  const presPath = requireString(flags, 'pres');
  const offline = flags.offline === true;
  const pres: unknown = JSON.parse(readFileSync(presPath, 'utf8'));

  let res: VerifyResult;
  if (offline) {
    res = verifyPresentationOffline(pres, { expectedChainId: BASE_SEPOLIA_CHAIN_ID });
  } else {
    const client = createPublicClient({ chain: baseSepolia, transport: http(getRpcUrl()) });
    res = await verifyPresentation(pres, {
      client,
      expectedChainId: BASE_SEPOLIA_CHAIN_ID,
    });
  }

  printResult(res);
  if (!res.ok && res.code !== 'E_RPC') process.exitCode = 2;
  else if (!res.ok) process.exitCode = 3; // galat RPC: tidak bisa disimpulkan
}
