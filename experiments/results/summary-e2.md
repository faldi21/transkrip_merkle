# E2 — Privasi

Seed: 42. Semua offline, data sintetis.

## 1. Jumlah baris terbaca dari presentasi

Untuk presentasi dengan k baris diungkap dari n total, baris yang bisa dibaca harus **tepat k**
(daun lain beserta salt-nya tidak ikut).

| k diminta | n total | baris terbaca | bocor ekstra | tepat k? |
|---|---|---|---|---|
| 1 | 56 | 1 | 0 | YA |
| 5 | 56 | 5 | 0 | YA |
| 10 | 56 | 10 | 0 | YA |
| 56 | 56 | 56 | 0 | YA |

**Target (tepat k untuk setiap k): ✅ tercapai.**

## 2. Uji tebak nilai pada daun tersembunyi

Penyerang mengetahui katalog mata kuliah publik (kode, nama, sks, semester) dan transcriptId,
lalu mencoba seluruh 7 nilai huruf untuk mencocokkan hash daun tersembunyi yang
terlihat sebagai saudara dalam bukti. Agregat atas 20 transkrip.

| Varian | Daun tersembunyi terekspos | Berhasil ditebak | Tingkat keberhasilan |
|---|---|---|---|
| Tanpa salt (eksperimen) | 251 | 251 | 100.00% |
| Dengan salt (desain sebenarnya) | 246 | 0 | 0.00% |

**Target (tanpa salt ≈ 100%, dengan salt = 0%): ✅ tercapai.**

Kesimpulan: tanpa salt, nilai huruf (hanya 7 kemungkinan dengan metadata mata
kuliah publik) dapat ditebak dari hash daun saudara. Salt per daun dari CSPRNG menutup kebocoran
ini sepenuhnya — inilah alasan salt wajib (PRD 5.2).
