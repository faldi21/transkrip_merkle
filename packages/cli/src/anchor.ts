import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { REGISTRY_ABI, attachAnchor, credentialSchema } from 'core';
import { createPublicClient, createWalletClient, http, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { baseSepolia } from 'viem/chains';
import { z } from 'zod';
import type { Flags } from './args';
import { requireString } from './args';
import { getRpcUrl, requirePrivateKey, requireRegistry } from './env';

const batchFileSchema = z.object({
  batchId: z.string().min(1),
  root: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  count: z.number().int().positive(),
});

// Perbarui semua kredensial di <dir>/credentials/ dengan txHash + anchoredAt.
function updateCredentials(batchDir: string, anchor: { txHash: Hex; anchoredAt: string }): number {
  const credDir = join(batchDir, 'credentials');
  let files: string[];
  try {
    files = readdirSync(credDir).filter((f) => f.endsWith('.json'));
  } catch {
    console.warn(
      `folder credentials tidak ditemukan di ${credDir} — melewati pembaruan kredensial.`,
    );
    return 0;
  }
  for (const f of files) {
    const p = join(credDir, f);
    const cred = credentialSchema.parse(JSON.parse(readFileSync(p, 'utf8')));
    const updated = attachAnchor(cred, anchor);
    writeFileSync(p, `${JSON.stringify(updated, null, 2)}\n`);
  }
  return files.length;
}

export async function runAnchor(flags: Flags): Promise<void> {
  const batchPath = requireString(flags, 'batch');
  const batchDir = dirname(batchPath);
  const batch = batchFileSchema.parse(JSON.parse(readFileSync(batchPath, 'utf8')));
  const root = batch.root as Hex;

  const registry = requireRegistry();
  const account = privateKeyToAccount(requirePrivateKey());
  const rpc = getRpcUrl();

  const wallet = createWalletClient({ account, chain: baseSepolia, transport: http(rpc) });
  const pub = createPublicClient({ chain: baseSepolia, transport: http(rpc) });

  console.log(`anchor: mengirim anchorBatch ke ${registry}`);
  console.log(`  root=${root} batchId=${batch.batchId} count=${batch.count}`);

  const txHash = await wallet.writeContract({
    address: registry,
    abi: REGISTRY_ABI,
    functionName: 'anchorBatch',
    args: [root, batch.batchId, batch.count],
  });
  console.log(`  txHash=${txHash} — menunggu receipt...`);

  const receipt = await pub.waitForTransactionReceipt({ hash: txHash });
  if (receipt.status !== 'success') {
    throw new Error(`transaksi gagal (status=${receipt.status}), txHash=${txHash}`);
  }
  const block = await pub.getBlock({ blockNumber: receipt.blockNumber });
  const anchoredAt = new Date(Number(block.timestamp) * 1000).toISOString();

  const n = updateCredentials(batchDir, { txHash, anchoredAt });

  const receiptDoc = {
    root,
    batchId: batch.batchId,
    count: batch.count,
    registry,
    issuer: account.address,
    txHash,
    blockNumber: Number(receipt.blockNumber),
    anchoredAt,
    gasUsed: receipt.gasUsed.toString(),
    explorer: `https://sepolia.basescan.org/tx/${txHash}`,
  };
  writeFileSync(join(batchDir, 'anchor-receipt.json'), `${JSON.stringify(receiptDoc, null, 2)}\n`);

  console.log(`anchor: SUKSES pada blok ${receiptDoc.blockNumber}, ${n} kredensial diperbarui`);
  console.log(`  explorer: ${receiptDoc.explorer}`);
}
