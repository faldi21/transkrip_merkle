# CLAUDE.md — transkrip-merkle

Prototipe penelitian RisetMu: verifikasi transkrip akademik dengan pengungkapan selektif berbasis pohon Merkle ber-salt, akar batch dicatat di Base Sepolia. Spesifikasi lengkap ada di `docs/PRD.md`. **Baca PRD sebelum menulis kode**, dan kerjakan hanya fase yang diminta.

## Perintah

```bash
pnpm install
pnpm test                 # Vitest semua paket
pnpm -F core test         # hanya pustaka inti
pnpm cli <perintah>       # generate | issue | anchor | present | verify | fixtures
pnpm -F web dev           # aplikasi web lokal
cd contracts && forge build && forge test -vvv
pnpm exp:e1 | exp:e2 | exp:e3
```

## Aturan wajib

- Bahasa: TypeScript strict, Solidity 0.8.24. Klien blockchain **viem**, bukan ethers.js.
- Pohon Merkle: `@openzeppelin/merkle-tree` `StandardMerkleTree`. Tipe daun transkrip `["bytes32","string","string","bytes32"]`, daun batch `["bytes32","bytes32"]`. Jangan mengubah skema tanpa memperbarui PRD, fixtures, dan kontrak sekaligus.
- Semua nilai daun lewat `canonicalJson` di `packages/core`. Jangan membuat serializer kedua.
- Salt dan `transcriptId` selalu dari CSPRNG. `Math.random` dilarang untuk keduanya.
- Tidak ada data pribadi asli. Data hanya dari generator sintetis, dan file di `data/` tidak di-commit.
- `.env` tidak pernah di-commit atau ditampilkan isinya. CLI wajib menolak jalan bila `CHAIN_ID` ≠ 84532.
- Setiap fungsi publik di `core` punya uji. Setiap kode galat verifikasi punya minimal satu uji yang memicunya.
- Perubahan pada hash daun atau kontrak harus diikuti `pnpm cli fixtures && forge test`.
- Jangan menambah fitur di luar lingkup PRD bagian 2.2 (pencabutan kredensial, ZKP, mainnet, backend).

## Alur kerja per fase

1. Baca bagian PRD untuk fase itu dan kriteria selesainya (PRD bagian 12).
2. Tulis rencana singkat (file yang dibuat/diubah, uji yang ditambahkan), lalu kerjakan.
3. Jalankan semua uji yang relevan. Fase belum selesai kalau ada uji merah.
4. Tutup dengan ringkasan: apa yang dibuat, hasil uji, kriteria mana yang sudah dan belum terpenuhi.

## Konstanta

- Base Sepolia: chain ID `84532`, RPC bawaan `https://sepolia.base.org`, explorer `https://sepolia.basescan.org`.
- Alamat kontrak tersimpan di `deployments/base-sepolia.json`.
