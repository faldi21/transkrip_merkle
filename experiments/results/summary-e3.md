# E3 — Waktu verifikasi

Seed: 42. Data sintetis. Mesin: AMD Ryzen 7 5800H with Radeon Graphics, 13.5 GB RAM, Node v22.21.1, linux/x64.

## Waktu off-chain (verifikasi bukti Merkle), 100× per kombinasi

| Batch | Baris | n | median (ms) | p95 (ms) | min (ms) | maks (ms) |
|---|---|---|---|---|---|---|
| 10 | 1 | 100 | 0.622 | 1.133 | 0.587 | 1.915 |
| 10 | 10 | 100 | 4.008 | 5.712 | 3.788 | 6.881 |
| 10 | semua | 100 | 22.040 | 23.931 | 20.893 | 24.399 |
| 100 | 1 | 100 | 0.685 | 0.772 | 0.663 | 1.013 |
| 100 | 10 | 100 | 3.799 | 5.037 | 3.388 | 6.121 |
| 100 | semua | 100 | 12.976 | 17.407 | 10.276 | 20.595 |
| 1000 | 1 | 100 | 0.396 | 0.558 | 0.361 | 1.767 |
| 1000 | 10 | 100 | 2.144 | 3.359 | 2.032 | 3.660 |
| 1000 | semua | 100 | 11.986 | 13.830 | 10.973 | 17.157 |

Waktu off-chain tumbuh dengan jumlah baris diungkap (lebih banyak bukti daun) dan sedikit dengan
ukuran batch (panjang bukti batch ~ log n). Semua di orde **milidetik**.

## Waktu RPC (eth_call isValidRoot + getBatch ke Base Sepolia)

RPC host: `base-sepolia.infura.io`. 30× lawan batch tercatat (independen ukuran batch).

| n | median (ms) | p95 (ms) | min (ms) | maks (ms) |
|---|---|---|---|---|
| 30 | 590.9 | 712.9 | 559.9 | 744.8 |

Waktu total verifikasi ≈ waktu off-chain + waktu RPC. RPC mendominasi (jaringan), tetapi tetap
di bawah satu-dua detik — berbanding dengan proses manual di bagian akademik yang memakan **hari**.

Catatan: RPC publik `sepolia.base.org` dapat membatasi laju; pakai `RPC_URL` privat untuk hasil stabil.
Pengukuran dari peramban tersedia lewat tombol tersembunyi di `/verify?bench=1` (F5).
