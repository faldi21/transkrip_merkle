# PROMPTS.md — Urutan perintah untuk Claude Code

Cara pakai: buat folder `transkrip-merkle`, salin `CLAUDE.md` ke akar folder dan `PRD.md` serta file ini ke `docs/`. Jalankan `claude` di folder itu, lalu tempelkan prompt fase demi fase. Mulai sesi baru (`/clear`) di awal setiap fase supaya konteks tetap bersih. Commit setelah setiap fase lolos.

Sebelum F4, siapkan: akun testnet baru, saldo ETH Base Sepolia dari faucet, dan `.env` berisi `RPC_URL`, `PRIVATE_KEY`, `CHAIN_ID=84532`.

---

## F0 — Kerangka proyek

```
Baca CLAUDE.md dan docs/PRD.md bagian 4. Buat kerangka monorepo pnpm sesuai struktur di PRD:
packages/core, packages/cli, apps/web (Vite + React + TS), contracts (Foundry, install
OpenZeppelin Contracts v5 lewat forge install), experiments, config, deployments, data.
Siapkan TypeScript strict, Vitest, ESLint, Prettier, .gitignore (data/, .env, broadcast/,
cache/, out/, node_modules), .env.example, dan script pnpm: test, cli, exp:e1, exp:e2, exp:e3.
Isi config/grading.json sesuai PRD 5.1. Belum ada logika bisnis. Kriteria selesai F0 di PRD
bagian 12 harus lolos.
```

## F1 — Pustaka inti

```
Kerjakan Fase F1 dari docs/PRD.md (bagian 5 dan 7). Implementasikan packages/core:
canonical.ts, salt.ts, leaf.ts, tree.ts, credential.ts, presentation.ts, verify.ts (versi
offline dulu: verifyPresentationOffline), errors.ts, dan skema zod untuk tcred/1 dan tpres/1.
Pakai @openzeppelin/merkle-tree StandardMerkleTree dengan tipe daun persis seperti PRD.
Wajib ada uji untuk: kanonisasi (urutan kunci acak menghasilkan string sama), salt unik,
transcriptId terikat di setiap daun, IPK/total SKS dihitung dari grading, presentasi hanya
memuat daun terpilih, dan setiap kode galat offline (E_SCHEMA, E_EMPTY, E_DUPLICATE_KEY,
E_CHAIN_MISMATCH, E_LEAF_PROOF, E_TRANSCRIPT_PROOF). Target coverage core ≥ 90%.
```

## F2 — Data sintetis dan CLI penerbit

```
Kerjakan Fase F2 dari docs/PRD.md (bagian 5.1 dan 8). Buat config/programs.json berisi 2-3
prodi S1 sintetis (45-60 mata kuliah, SKS 2-4, total sekitar 144). Implementasikan
`pnpm cli generate` (faker id_ID, PRNG ber-seed, label "data sintetis") dan `pnpm cli issue`
yang memanggil packages/core dan menulis batch.json serta credentials/<nim>.json.
Ingat: salt dan transcriptId tetap CSPRNG walau generator ber-seed. Uji: seed sama
menghasilkan transkrip sama; 1.000 transkrip terbit dalam < 30 detik (laporkan waktunya).
```

## F3 — Smart contract dan fixtures lintas bahasa

```
Kerjakan Fase F3 dari docs/PRD.md (bagian 6). Tulis contracts/src/TranscriptRegistry.sol
persis sesuai antarmuka dan perilaku di PRD. Implementasikan `pnpm cli fixtures` yang
menulis contracts/test/fixtures/valid.json dan invalid.json (≥ 20 kasus masing-masing:
batchRoot, transcriptId, transcriptRoot, batchProof, leafHash, leafProof, expected).
Tulis test/TranscriptRegistry.t.sol yang: menguji peran (grant/revoke), ZeroRoot,
EmptyBatch, AlreadyAnchored, event BatchAnchored, isValidRoot setelah peran dicabut,
membaca fixtures dengan vm.readFile + vm.parseJson dan memastikan verifyDisclosure cocok
untuk semua kasus, serta fuzz test anchorBatch. Tulis script/Deploy.s.sol dan
script/GrantIssuer.s.sol. `forge test -vvv` harus hijau.
```

## F4 — Deploy ke Base Sepolia dan CLI daring

```
Kerjakan Fase F4 dari docs/PRD.md. Jangan tampilkan isi .env. Deploy TranscriptRegistry ke
Base Sepolia dengan script/Deploy.s.sol (--broadcast --verify jika BASESCAN_API_KEY ada),
simpan alamat ke deployments/base-sepolia.json. Implementasikan verifyPresentation (versi
daring, viem PublicClient: isValidRoot + getBatch, kode E_ROOT_NOT_ANCHORED,
E_ISSUER_MISMATCH, E_RPC) dan CLI `anchor`, `present`, `verify`. Lalu jalankan alur penuh:
generate 100 → issue → anchor → present (course pertama + attr:ipk) → verify.
Laporkan hash transaksi dan hasil verifikasi.
```

## F5 — Aplikasi web

```
Kerjakan Fase F5 dari docs/PRD.md (bagian 9). Bangun apps/web dengan halaman /holder dan
/verify memakai packages/core, viem, dan alamat dari deployments/base-sepolia.json.
Antarmuka bahasa Indonesia, responsif, tanpa backend dan tanpa mengirim file ke mana pun.
Pesan galat untuk setiap kode verifikasi ditulis dalam bahasa Indonesia yang mudah
dipahami pemeriksa non-teknis. Tambahkan mode /verify?bench=1 untuk E3. Uji manual: satu
presentasi asli lolos, tiga presentasi palsu (nilai diubah, akar diganti, chainId salah)
ditolak dengan pesan yang benar. Sertakan langkah uji di README apps/web.
```

## F6 — Eksperimen

```
Kerjakan Fase F6 dari docs/PRD.md (bagian 10). Implementasikan experiments/e1-correctness.ts,
e2-privacy.ts, dan e3-latency.ts dengan seed tetap. Tulis CSV mentah ke experiments/results/
dan ringkasan summary-e1.md, summary-e2.md, summary-e3.md berisi tabel siap salin ke artikel
(dalam bahasa Indonesia), spesifikasi mesin, RPC yang dipakai, alamat kontrak, hash
transaksi, dan commit git. Batch 10/100/1.000 dicatat sekali saja di testnet dan dipakai
ulang. Untuk S6, buat batch dari akun penerbit kedua lalu cabut perannya; dokumentasikan
transaksinya. Laporkan apakah target E1 (100%) dan E2 (k baris; tebakan 0% dengan salt)
tercapai.
```

## F7 — Siap publikasi

```
Kerjakan Fase F7 dari docs/PRD.md. Tulis README.md utama (bahasa Indonesia dan ringkasan
Inggris): tujuan, diagram arsitektur (Mermaid), cara instal, cara menjalankan alur penuh,
cara mengulang eksperimen, keterbatasan (tanpa pencabutan, tanpa ZKP, tanpa perlindungan
replay, data sintetis). Tambahkan LICENSE (MIT) dan CITATION.cff. Pastikan tidak ada .env,
data/, atau broadcast/ yang ikut. Buat tag rilis v1.0.0.
```

---

## Prompt bantu

Saat ada uji merah atau hasil aneh:

```
Uji <nama uji> gagal. Jangan ubah ujinya. Cari penyebabnya di kode, jelaskan dalam 3
kalimat, lalu perbaiki. Jalankan ulang semua uji paket itu.
```

Saat meninjau pekerjaan mahasiswa:

```
Tinjau perubahan sejak commit <hash> terhadap docs/PRD.md dan CLAUDE.md. Daftar
penyimpangan dari spesifikasi, celah keamanan (salt, kunci privat, data pribadi), dan uji
yang belum ada. Jangan mengubah kode.
```
