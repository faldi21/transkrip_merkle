// E1 — Skenario S6 (langkah on-chain): akar dicatat lalu ISSUER_ROLE penerbitnya dicabut,
// sehingga isValidRoot berubah false dan verifikasi menghasilkan E_ROOT_NOT_ANCHORED.
// Lihat docs/PRD.md bagian 10 (E1, S6).
//
// PENTING: penerbit (deployer) juga mencatat batch utama (batch-2027-1), jadi mencabut
// perannya membuat SEMUA batch-nya invalid sementara. Skrip ini SELALU mengembalikan peran
// di blok finally, lalu memverifikasi pemulihan.
import {
  REGISTRY_ABI,
  createPresentation,
  verifyPresentation,
  type Credential,
} from 'core';
import {
  createPublicClient,
  createWalletClient,
  http,
  keccak256,
  toBytes,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { baseSepolia } from 'viem/chains';
import {
  buildBatch,
  getRpcUrl,
  loadAnchoredCredentials,
  loadDeployment,
  loadEnvFile,
  writeSummary,
} from './lib';

loadEnvFile();

const CHAIN_ID = 84532;
const ISSUER_ROLE = keccak256(toBytes('ISSUER_ROLE'));

// ABI AccessControl (grant/revoke/hasRole) — tidak ada di REGISTRY_ABI core.
const ACCESS_ABI = [
  { type: 'function', name: 'grantRole', stateMutability: 'nonpayable', inputs: [{ type: 'bytes32' }, { type: 'address' }], outputs: [] },
  { type: 'function', name: 'revokeRole', stateMutability: 'nonpayable', inputs: [{ type: 'bytes32' }, { type: 'address' }], outputs: [] },
  { type: 'function', name: 'hasRole', stateMutability: 'view', inputs: [{ type: 'bytes32' }, { type: 'address' }], outputs: [{ type: 'bool' }] },
] as const;

function requirePk(): Hex {
  const pk = process.env.PRIVATE_KEY;
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) {
    throw new Error('PRIVATE_KEY tidak valid/ belum diset di .env.');
  }
  return pk as Hex;
}

async function main(): Promise<void> {
  if (process.env.CHAIN_ID && process.env.CHAIN_ID !== String(CHAIN_ID)) {
    throw new Error(`CHAIN_ID=${process.env.CHAIN_ID} ditolak (hanya Base Sepolia ${CHAIN_ID}).`);
  }
  const dep = loadDeployment();
  const account = privateKeyToAccount(requirePk());
  const rpc = getRpcUrl();
  const wallet = createWalletClient({ account, chain: baseSepolia, transport: http(rpc) });
  const pub = createPublicClient({ chain: baseSepolia, transport: http(rpc) });
  const registry = dep.registry;

  if (account.address.toLowerCase() !== dep.deployer.toLowerCase()) {
    throw new Error(
      `Akun .env (${account.address}) bukan deployer/penerbit (${dep.deployer}); batalkan demi keamanan.`,
    );
  }

  // Batch kecil khusus S6 (seed berbeda → root baru).
  const { credentials, batchRoot } = buildBatch(3, 606);
  const cred: Credential = credentials[0]!;
  const pres = createPresentation(cred, ['attr:ipk']);

  const verify = async (label: string) => {
    const r = await verifyPresentation(pres, { client: pub, expectedChainId: CHAIN_ID });
    const status = r.ok ? 'SAH' : `TIDAK SAH (${r.code})`;
    console.log(`  [${label}] -> ${status}`);
    return r;
  };

  const tx: Record<string, string> = {};
  let anchorStatus = 'sudah tercatat sebelumnya';

  // 1. Pastikan akar S6 tercatat (lewati bila sudah).
  const batch = (await pub.readContract({
    address: registry,
    abi: REGISTRY_ABI,
    functionName: 'getBatch',
    args: [batchRoot],
  })) as { anchoredAt: bigint };
  if (batch.anchoredAt === 0n) {
    console.log(`[s6] mencatat batch S6 (root ${batchRoot})…`);
    const h = await wallet.writeContract({
      address: registry,
      abi: REGISTRY_ABI,
      functionName: 'anchorBatch',
      args: [batchRoot, 's6', 3],
    });
    await pub.waitForTransactionReceipt({ hash: h });
    tx.anchor = h;
    anchorStatus = 'dicatat pada run ini';
    console.log(`  anchor tx=${h}`);
  } else {
    console.log('[s6] batch S6 sudah tercatat — lewati anchor.');
  }

  let revokedCode = '';
  let restoredOk = false;
  let mainBatchOk = false;

  try {
    // 2. Baseline: peran masih aktif → SAH.
    console.log('[s6] baseline (peran aktif):');
    await verify('baseline');

    // 3. Cabut ISSUER_ROLE dari penerbit.
    console.log('[s6] mencabut ISSUER_ROLE dari penerbit…');
    const hRevoke = await wallet.writeContract({
      address: registry,
      abi: ACCESS_ABI,
      functionName: 'revokeRole',
      args: [ISSUER_ROLE, account.address],
    });
    await pub.waitForTransactionReceipt({ hash: hRevoke });
    tx.revoke = hRevoke;
    console.log(`  revoke tx=${hRevoke}`);

    // 4. Verifikasi setelah pencabutan → harus E_ROOT_NOT_ANCHORED (hasil S6).
    console.log('[s6] setelah pencabutan (harap E_ROOT_NOT_ANCHORED):');
    const rRevoked = await verify('dicabut');
    revokedCode = rRevoked.ok ? 'SAH(?!)' : rRevoked.code;
  } finally {
    // 5. SELALU kembalikan peran, apa pun yang terjadi.
    console.log('[s6] mengembalikan ISSUER_ROLE ke penerbit…');
    const hGrant = await wallet.writeContract({
      address: registry,
      abi: ACCESS_ABI,
      functionName: 'grantRole',
      args: [ISSUER_ROLE, account.address],
    });
    await pub.waitForTransactionReceipt({ hash: hGrant });
    tx.grant = hGrant;
    console.log(`  grant tx=${hGrant}`);
  }

  // 6. Verifikasi pemulihan: S6 kembali SAH, dan batch utama kembali SAH.
  console.log('[s6] setelah pemulihan peran:');
  restoredOk = (await verify('dipulihkan')).ok;

  const mainCred = loadAnchoredCredentials(1)[0];
  if (mainCred) {
    const mainPres = createPresentation(mainCred, ['attr:ipk']);
    const rMain = await verifyPresentation(mainPres, { client: pub, expectedChainId: CHAIN_ID });
    mainBatchOk = rMain.ok;
    console.log(`  [batch-2027-1] -> ${rMain.ok ? 'SAH' : `TIDAK SAH (${rMain.code})`}`);
  }

  const pass = revokedCode === 'E_ROOT_NOT_ANCHORED' && restoredOk && mainBatchOk;
  const explorer = 'https://sepolia.basescan.org/tx/';
  const md = `# E1 — S6: pencabutan peran penerbit (on-chain)

Dijalankan pada Base Sepolia (chain ${CHAIN_ID}). Registry: \`${registry}\`.
Penerbit (deployer): \`${account.address}\`. Batch S6: root \`${batchRoot}\` (${anchorStatus}).

## Urutan & hasil

| Langkah | Transaksi | Hasil verifikasi presentasi S6 |
|---|---|---|
| 1. Akar S6 dicatat | ${tx.anchor ? `[\`${tx.anchor.slice(0, 18)}…\`](${explorer}${tx.anchor})` : '(sudah tercatat)'} | — |
| 2. Baseline (peran aktif) | — | SAH |
| 3. **ISSUER_ROLE dicabut** | [\`${tx.revoke?.slice(0, 18)}…\`](${explorer}${tx.revoke}) | **${revokedCode}** |
| 4. Peran dikembalikan | [\`${tx.grant?.slice(0, 18)}…\`](${explorer}${tx.grant}) | SAH (dipulihkan: ${restoredOk ? 'ya' : 'tidak'}) |

Batch utama (batch-2027-1) setelah pemulihan: ${mainBatchOk ? 'SAH ✅' : 'TIDAK SAH ❌'}.

**Target S6 (verifikasi → E_ROOT_NOT_ANCHORED saat penerbit tak lagi berperan): ${pass ? '✅ tercapai' : '❌ periksa'}.**

Ini menunjukkan properti kunci kontrak: \`isValidRoot\` mengembalikan \`true\` hanya jika akar
tercatat **dan** pencatatnya masih memegang \`ISSUER_ROLE\`. Pencabutan peran penerbit otomatis
membuat akar-akarnya tidak sah, tanpa menghapus data on-chain.
`;
  writeSummary('summary-s6.md', md);
  console.log(`[s6] Target S6: ${pass ? '✅ tercapai' : '❌ periksa'} — summary-s6.md ditulis.`);
  if (!pass) process.exitCode = 1;
}

void main();
