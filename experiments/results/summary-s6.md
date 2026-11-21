# E1 — S6: pencabutan peran penerbit (on-chain)

Dijalankan pada Base Sepolia (chain 84532). Registry: `0x2987C009917AF9014C808ab2776348145A54556c`.
Penerbit (deployer): `0x62dc14Fe819A241e176ee6A813f51045d04A0cda`. Batch S6: root `0xabec5d78a7072b71512a3f4c0de817f5959f7e4da1659c1b6bc17ddabb5d7ddd` (dicatat pada run ini).

## Urutan & hasil

| Langkah | Transaksi | Hasil verifikasi presentasi S6 |
|---|---|---|
| 1. Akar S6 dicatat | [`0x9cab6036f2a28ece…`](https://sepolia.basescan.org/tx/0x9cab6036f2a28ece7b8de9685510abb674a5712f4ccec9b5a5b588fcb84acaa2) | — |
| 2. Baseline (peran aktif) | — | SAH |
| 3. **ISSUER_ROLE dicabut** | [`0x38e88b27abcb460a…`](https://sepolia.basescan.org/tx/0x38e88b27abcb460a231bd34ca1dbec83e8a791f40b0c85dfd2e7237695269b41) | **E_ROOT_NOT_ANCHORED** |
| 4. Peran dikembalikan | [`0x3d79c775d31edbd6…`](https://sepolia.basescan.org/tx/0x3d79c775d31edbd68c15b05a5bc80bbb88d90d16c5798c4cd62b53f09a0a5b13) | SAH (dipulihkan: ya) |

Batch utama (batch-2027-1) setelah pemulihan: SAH ✅.

**Target S6 (verifikasi → E_ROOT_NOT_ANCHORED saat penerbit tak lagi berperan): ✅ tercapai.**

Ini menunjukkan properti kunci kontrak: `isValidRoot` mengembalikan `true` hanya jika akar
tercatat **dan** pencatatnya masih memegang `ISSUER_ROLE`. Pencabutan peran penerbit otomatis
membuat akar-akarnya tidak sah, tanpa menghapus data on-chain.
