import type { Issuer } from 'core';
import { type Hex, getAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';

export const BASE_SEPOLIA_CHAIN_ID = 84532;

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000' as Hex;
const DEFAULT_ISSUER_NAME = 'Universitas Muhammadiyah Kalimantan Timur (data sintetis)';

// CLI wajib menolak jalan bila CHAIN_ID ≠ 84532 (CLAUDE.md & PRD bagian 11).
// CHAIN_ID yang tidak diset dianggap Base Sepolia (default aman).
export function assertChainId(env: NodeJS.ProcessEnv = process.env): void {
  const raw = env.CHAIN_ID;
  if (raw !== undefined && raw !== String(BASE_SEPOLIA_CHAIN_ID)) {
    throw new Error(
      `CHAIN_ID=${raw} ditolak. Prototipe ini hanya untuk Base Sepolia (${BASE_SEPOLIA_CHAIN_ID}).`,
    );
  }
}

export interface IssueContext {
  chainId: number;
  registry: Hex;
  issuer: Issuer;
}

// Rakit konteks penerbitan dari environment. Pada F2 (belum ada deploy) registry &
// issuer boleh placeholder; keduanya tidak menyentuh blockchain saat issue (offline).
export function resolveIssueContext(env: NodeJS.ProcessEnv = process.env): IssueContext {
  assertChainId(env);
  const chainId = env.CHAIN_ID ? Number(env.CHAIN_ID) : BASE_SEPOLIA_CHAIN_ID;

  let registry = ZERO_ADDRESS;
  if (env.REGISTRY_ADDRESS) {
    registry = getAddress(env.REGISTRY_ADDRESS);
  } else {
    console.warn('REGISTRY_ADDRESS belum diset — memakai alamat placeholder (diisi saat F4).');
  }

  let issuerAddress = ZERO_ADDRESS;
  if (env.ISSUER_ADDRESS) {
    issuerAddress = getAddress(env.ISSUER_ADDRESS);
  } else if (env.PRIVATE_KEY) {
    issuerAddress = privateKeyToAccount(env.PRIVATE_KEY as Hex).address;
  } else {
    console.warn('ISSUER_ADDRESS/PRIVATE_KEY belum diset — memakai alamat penerbit placeholder.');
  }

  return {
    chainId,
    registry,
    issuer: { address: issuerAddress, name: env.ISSUER_NAME ?? DEFAULT_ISSUER_NAME },
  };
}
