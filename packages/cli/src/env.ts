import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Issuer } from 'core';
import { type Hex, getAddress, isAddress } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { REPO_ROOT } from './paths';

export const BASE_SEPOLIA_CHAIN_ID = 84532;
export const DEFAULT_RPC_URL = 'https://sepolia.base.org';

const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000' as Hex;
const DEFAULT_ISSUER_NAME = 'Universitas Muhammadiyah Kalimantan Timur (data sintetis)';

// Alamat registry: prioritas env REGISTRY_ADDRESS (non-nol), lalu deployments/base-sepolia.json.
// Mengembalikan null bila belum ada (mis. sebelum deploy di F4).
export const DEPLOYMENTS_PATH = join(REPO_ROOT, 'deployments', 'base-sepolia.json');

export function resolveRegistry(
  env: NodeJS.ProcessEnv = process.env,
  deploymentsPath: string = DEPLOYMENTS_PATH,
): Hex | null {
  const fromEnv = env.REGISTRY_ADDRESS;
  if (fromEnv && isAddress(fromEnv) && getAddress(fromEnv) !== ZERO_ADDRESS) {
    return getAddress(fromEnv);
  }
  try {
    const raw = JSON.parse(readFileSync(deploymentsPath, 'utf8')) as { registry?: string | null };
    if (raw.registry && isAddress(raw.registry) && getAddress(raw.registry) !== ZERO_ADDRESS) {
      return getAddress(raw.registry);
    }
  } catch {
    // file belum ada / belum terisi
  }
  return null;
}

// Registry wajib ada (anchor/verify daring). Lempar galat ramah bila belum di-deploy.
export function requireRegistry(
  env: NodeJS.ProcessEnv = process.env,
  deploymentsPath: string = DEPLOYMENTS_PATH,
): Hex {
  const registry = resolveRegistry(env, deploymentsPath);
  if (!registry) {
    throw new Error(
      'REGISTRY_ADDRESS belum diset dan deployments/base-sepolia.json belum terisi. Deploy kontrak dulu (F4).',
    );
  }
  return registry;
}

export function getRpcUrl(env: NodeJS.ProcessEnv = process.env): string {
  return env.RPC_URL ?? DEFAULT_RPC_URL;
}

// Private key penerbit (untuk anchor). Hanya dibaca saat dibutuhkan, tidak pernah dicetak.
export function requirePrivateKey(env: NodeJS.ProcessEnv = process.env): Hex {
  const pk = env.PRIVATE_KEY;
  if (!pk || !/^0x[0-9a-fA-F]{64}$/.test(pk)) {
    throw new Error('PRIVATE_KEY tidak valid atau belum diset di .env (butuh 0x + 64 hex).');
  }
  return pk as Hex;
}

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
export function resolveIssueContext(
  env: NodeJS.ProcessEnv = process.env,
  deploymentsPath: string = DEPLOYMENTS_PATH,
): IssueContext {
  assertChainId(env);
  const chainId = env.CHAIN_ID ? Number(env.CHAIN_ID) : BASE_SEPOLIA_CHAIN_ID;

  const registry = resolveRegistry(env, deploymentsPath) ?? ZERO_ADDRESS;
  if (registry === ZERO_ADDRESS) {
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
