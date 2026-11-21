# E1 — Kebenaran verifikasi

Seed: 42. Batch 10/100/1000, sampel ≤50 transkrip per batch. Data sintetis.

## Hasil off-chain (verifyPresentationOffline)

Mencakup S0–S5, S8, S9. Setiap sel: uji / diterima / ditolak / kode benar.

| Skenario | Batch | Uji | Diterima | Ditolak | Kode benar | Lolos |
|---|---|---|---|---|---|---|
| S0 | 10 | 30 | 30 | 0 | 30 | YA |
| S0 | 100 | 150 | 150 | 0 | 150 | YA |
| S0 | 1000 | 150 | 150 | 0 | 150 | YA |
| S1 | 10 | 10 | 0 | 10 | 10 | YA |
| S1 | 100 | 50 | 0 | 50 | 50 | YA |
| S1 | 1000 | 50 | 0 | 50 | 50 | YA |
| S2 | 10 | 10 | 0 | 10 | 10 | YA |
| S2 | 100 | 50 | 0 | 50 | 50 | YA |
| S2 | 1000 | 50 | 0 | 50 | 50 | YA |
| S3 | 10 | 10 | 0 | 10 | 10 | YA |
| S3 | 100 | 50 | 0 | 50 | 50 | YA |
| S3 | 1000 | 50 | 0 | 50 | 50 | YA |
| S4 | 10 | 10 | 0 | 10 | 10 | YA |
| S4 | 100 | 50 | 0 | 50 | 50 | YA |
| S4 | 1000 | 50 | 0 | 50 | 50 | YA |
| S5 | 10 | 10 | 0 | 10 | 10 | YA |
| S5 | 100 | 50 | 0 | 50 | 50 | YA |
| S5 | 1000 | 50 | 0 | 50 | 50 | YA |
| S8 | 10 | 10 | 0 | 10 | 10 | YA |
| S8 | 100 | 50 | 0 | 50 | 50 | YA |
| S8 | 1000 | 50 | 0 | 50 | 50 | YA |
| S9 | 10 | 20 | 0 | 20 | 20 | YA |
| S9 | 100 | 100 | 0 | 100 | 100 | YA |
| S9 | 1000 | 100 | 0 | 100 | 100 | YA |

Keterangan skenario: S0 presentasi asli (diterima); S1 nilai diubah; S2 salt diubah; S3 daun
transkrip lain disisipkan; S4 keanggotaan batch salah; S5 batch.root tak tercatat; S8 chainId
salah; S9 kunci duplikat / skema rusak.

**Target off-chain (100% S0 diterima, S1–S5/S8/S9 ditolak kode benar): ✅ tercapai.**

## Hasil daring (verifyPresentation, lawan batch tercatat F4)

Registry: `0x2987C009917AF9014C808ab2776348145A54556c`.

| Skenario | Harapan | Lolos |
|---|---|---|
| S0 (presentasi asli) | SAH | 5/5 |
| S7 (issuer.address dipalsukan) | E_ISSUER_MISMATCH | 5/5 |

**Target daring: ✅ tercapai.**

## S6 — akar dicatat lalu peran penerbit dicabut (on-chain) ✅ TERCAPAI

Dieksekusi di Base Sepolia lewat `experiments/s6-revoke.ts` (anchor → cabut `ISSUER_ROLE` →
verifikasi → kembalikan peran). Setelah peran dicabut, verifikasi presentasi batch S6 menghasilkan
**E_ROOT_NOT_ANCHORED**; setelah peran dikembalikan, kembali **SAH** (batch utama juga pulih).
Rincian transaksi dan tautan Basescan ada di [`summary-s6.md`](summary-s6.md).

| Langkah | Hasil |
|---|---|
| Baseline (peran aktif) | SAH |
| ISSUER_ROLE dicabut | **E_ROOT_NOT_ANCHORED** |
| Peran dikembalikan | SAH (dipulihkan) |

**Status keseluruhan E1: ✅ off-chain penuh + daring (S0/S7) + S6 on-chain — lengkap.**
