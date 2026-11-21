// Kode galat verifikasi (lihat docs/PRD.md bagian 7). Berhenti pada galat pertama.

export const VERIFY_ERROR_CODES = [
  'E_SCHEMA', // struktur JSON tidak sesuai skema tpres/1
  'E_EMPTY', // presentasi tidak memuat daun
  'E_DUPLICATE_KEY', // ada kunci daun duplikat
  'E_CHAIN_MISMATCH', // chainId tidak sesuai harapan pemeriksa
  'E_LEAF_PROOF', // bukti daun tidak membawa ke transcript.root
  'E_TRANSCRIPT_PROOF', // bukti transkrip tidak membawa ke batch.root
  'E_ROOT_NOT_ANCHORED', // akar batch tidak tercatat / penerbit tidak lagi sah (daring, F4)
  'E_ISSUER_MISMATCH', // issuer pencatat ≠ issuer pada presentasi (daring, F4)
  'E_RPC', // kegagalan jaringan/RPC, bukan berarti tidak sah (daring, F4)
] as const;

export type VerifyErrorCode = (typeof VERIFY_ERROR_CODES)[number];

// Kode galat verifikasi mode resmi (F8a, verifyOfficial). Memakai beberapa kode di atas plus:
export const OFFICIAL_ERROR_CODES = [
  'E_SCHEMA',
  'E_CHAIN_MISMATCH',
  'E_TREE_MISMATCH', // akar hasil bangun-ulang pohon ≠ transcript.root (lebih ketat dari per-daun)
  'E_NUMBER_MISMATCH', // attr:nomor ≠ nomor pada URL (kredensial bukan milik nomor itu)
  'E_TRANSCRIPT_PROOF',
  'E_ROOT_NOT_ANCHORED',
  'E_ISSUER_MISMATCH',
  'E_RPC',
] as const;

export type OfficialErrorCode = (typeof OFFICIAL_ERROR_CODES)[number];

// Peringatan (tidak menggagalkan verifikasi): ringkasan IPK/SKS tidak konsisten dengan daun MK.
export const OFFICIAL_WARNING_CODES = ['W_SUMMARY_INCONSISTENT'] as const;
export type OfficialWarningCode = (typeof OFFICIAL_WARNING_CODES)[number];
