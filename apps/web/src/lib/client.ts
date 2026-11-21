import { createPublicClient, http, type PublicClient, type Transport } from 'viem';
import { baseSepolia } from 'viem/chains';
import { DEFAULT_CHAIN_ID } from 'core';

// RPC Base Sepolia. Bawaan publik; boleh ditimpa lewat VITE_RPC_URL saat build/dev
// (mis. RPC Alchemy/Infura untuk menghindari pembatasan laju pada E3).
const RPC_URL = import.meta.env.VITE_RPC_URL ?? 'https://sepolia.base.org';

export const EXPECTED_CHAIN_ID = DEFAULT_CHAIN_ID;

// Tipe dibiarkan ter-infer (klien terspesialisasi untuk baseSepolia). createPublicClient
// tidak melakukan panggilan jaringan, jadi aman dibuat sekali di muat modul. verifyPresentation
// di core hanya butuh Pick<PublicClient,'readContract'>, sehingga klien ini cocok.
type AppClient = PublicClient<Transport, typeof baseSepolia>;

const publicClient: AppClient = createPublicClient({ chain: baseSepolia, transport: http(RPC_URL) });

export function getPublicClient(): AppClient {
  return publicClient;
}
