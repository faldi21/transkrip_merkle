// Klien server API mode resmi (F8a/F8c). Base URL dari VITE_API_URL (default localhost:8787).
const API_BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8787';

export interface FetchOfficialResult {
  status: number; // 200 ok, 404 tak ditemukan/kode salah, 0 = gagal jaringan
  cred?: unknown;
}

export async function fetchOfficial(nomor: string, kode: string): Promise<FetchOfficialResult> {
  try {
    const res = await fetch(`${API_BASE}/api/t/${encodeURIComponent(nomor)}`, {
      headers: { 'X-Kode': kode },
    });
    if (res.status === 200) return { status: 200, cred: await res.json() };
    return { status: res.status };
  } catch {
    return { status: 0 }; // gagal jaringan / server mati -> BELUM DAPAT DIPASTIKAN
  }
}
