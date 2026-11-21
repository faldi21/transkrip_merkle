# transkrip-merkle

Prototipe penelitian **verifikasi transkrip akademik dengan pengungkapan selektif** berbasis pohon
Merkle ber-salt, dengan akar batch dicatat di **Base Sepolia** (jaringan uji Ethereum Layer-2).

> Gagasan penelitian: **kredensial akademik bisa diverifikasi tanpa membuka seluruh transkrip.**

Kampus menerbitkan transkrip digital. Setiap baris nilai dan atribut (IPK, SKS, prodi, tanggal
lulus) menjadi **daun pohon Merkle ber-salt**. Akar tiap transkrip digabung ke **pohon batch** per
periode kelulusan, dan hanya **akar batch** yang dicatat ke smart contract. Mahasiswa menyimpan
file kredensial lengkap; saat diminta, ia membuat **presentasi** yang hanya memuat baris terpilih.
Pemeriksa memverifikasinya di peramban — menghitung ulang bukti Merkle lalu mengecek akar ke
blockchain — tanpa melihat baris lain dan tanpa menghubungi kampus.

- Sumber: Proposal RisetMu, skema Penelitian Fundamental Dosen Pemula. Target TKT 3 (bukti konsep di jaringan uji).
- Spesifikasi lengkap: [`docs/PRD.md`](docs/PRD.md). Semua data **sintetis** — bukan data pribadi asli.
- Lisensi: [MIT](LICENSE).

## Arsitektur

```mermaid
flowchart TD
    subgraph Penerbit["Penerbit (CLI issuer)"]
        G[generate: transkrip sintetis] --> I[issue: bangun pohon + kredensial]
        I --> A[anchor: catat akar batch]
    end
    subgraph Core["packages/core (dipakai CLI, web, eksperimen)"]
        LEAF[daun ber-salt] --> TT[pohon transkrip]
        TT --> BT[pohon batch]
    end
    subgraph Chain["Base Sepolia (chain 84532)"]
        REG[TranscriptRegistry.sol<br/>menyimpan akar batch saja]
    end
    subgraph Pemegang["Pemegang (web /holder)"]
        CRED[(kredensial tcred/1<br/>transkrip lengkap)] --> PRES[presentasi tpres/1<br/>hanya baris terpilih]
    end
    subgraph Pemeriksa["Pemeriksa (web /verify)"]
        V[verifikasi: hitung ulang bukti<br/>+ cek akar on-chain] --> R{SAH / TIDAK SAH}
    end

    I -->|pohon via core| Core
    A -->|anchorBatch root| REG
    I --> CRED
    PRES --> V
    V -->|eth_call isValidRoot / getBatch| REG
```

Dua tingkat pohon mengikat setiap daun ke transkripnya (`transcriptId` disematkan ke tiap daun)
dan setiap transkrip ke batch-nya. Salt per daun dari CSPRNG mencegah penebakan nilai huruf dari
hash daun saudara (dibuktikan eksperimen E2).

## Prasyarat

- **Node.js ≥ 20** dan **pnpm** (`npm i -g pnpm`).
- Untuk smart contract: **Foundry** (`forge`) — lihat <https://getfoundry.sh>.
- Untuk alur daring (anchor / verifikasi on-chain): koneksi internet; opsional akun RPC privat.

## Mulai cepat (tanpa jaringan, < 15 menit)

```bash
pnpm install

# 1. Bangkitkan 100 transkrip sintetis deterministik (seed tetap)
pnpm cli generate --count 100 --seed 42 --out data/batch-2027-1/transcripts.json

# 2. Terbitkan kredensial: bangun pohon + kredensial per mahasiswa (belum tercatat on-chain)
pnpm cli issue --in data/batch-2027-1/transcripts.json --batch-id 2027-1 --out data/batch-2027-1/

# 3. Buat presentasi: ungkap HANYA IPK + satu mata kuliah
pnpm cli present \
  --cred data/batch-2027-1/credentials/2111102440001.json \
  --keys attr:ipk,course:IF101 --out pres.json

# 4. Verifikasi off-chain (tanpa blockchain)
pnpm cli verify --pres pres.json --offline

# 5. Jalankan aplikasi web (halaman /holder dan /verify)
pnpm -F web dev        # buka http://localhost:5173

# 6. Jalankan eksperimen (E2 sepenuhnya offline; E1/E3 bagian daring butuh internet)
pnpm exp:e2
```

Semua data di `data/` bersifat sintetis dan **tidak di-commit**.

## Alur daring (Base Sepolia)

Salin `.env.example` → `.env` dan isi (akun **testnet khusus penelitian**, bukan dompet pribadi).
`.env` **tidak pernah di-commit**. CLI menolak berjalan bila `CHAIN_ID` ≠ 84532.

```bash
cp .env.example .env     # lalu isi RPC_URL, PRIVATE_KEY, REGISTRY_ADDRESS

pnpm cli anchor --batch data/batch-2027-1/batch.json   # catat akar batch ke Base Sepolia
pnpm cli verify --pres pres.json                        # verifikasi daring (off-chain + cek akar)
```

Kontrak sudah ter-deploy; alamat ada di [`deployments/base-sepolia.json`](deployments/base-sepolia.json).

## Perintah

| Perintah | Fungsi |
|---|---|
| `pnpm install` | Pasang dependensi monorepo |
| `pnpm test` | Semua uji Vitest (core + cli) |
| `pnpm cli <perintah>` | `generate` · `issue` · `anchor` · `present` · `verify` · `fixtures` |
| `pnpm -F web dev` | Aplikasi web lokal (`/holder`, `/verify`) |
| `pnpm exp:e1 \| exp:e2 \| exp:e3` | Eksperimen E1/E2/E3 → `experiments/results/` |
| `cd contracts && forge build && forge test -vvv` | Bangun & uji smart contract |

## Struktur repositori

```
transkrip-merkle/
├── packages/core/     pustaka inti: kanonis, salt, daun, pohon, kredensial, presentasi, verifikasi
├── packages/cli/      CLI penerbit & pemegang
├── contracts/         Foundry: TranscriptRegistry.sol + uji + skrip deploy
├── apps/web/          Vite + React: halaman Pemegang & Pemeriksa (verifikasi di browser)
├── experiments/       E1 kebenaran · E2 privasi · E3 waktu → results/ (CSV + ringkasan)
├── config/            grading.json (skala nilai) · programs.json (prodi + kurikulum sintetis)
├── data/              transkrip & kredensial sintetis (gitignored)
├── deployments/       base-sepolia.json (alamat kontrak)
└── docs/PRD.md        spesifikasi lengkap
```

## Smart contract

`TranscriptRegistry.sol` (Solidity 0.8.24, OpenZeppelin `AccessControl` + `MerkleProof`) menyimpan
**hanya akar batch** — tidak ada data pribadi on-chain. `anchorBatch` dibatasi peran `ISSUER_ROLE`;
`isValidRoot` mengembalikan `true` hanya jika akar tercatat **dan** pencatatnya masih berperan
penerbit. Klien blockchain memakai **viem** (bukan ethers.js).

- Jaringan: Base Sepolia, chain ID `84532`.
- Explorer: <https://sepolia.basescan.org>.

## Eksperimen (hasil di `experiments/results/`)

| | Fokus | Hasil ringkas |
|---|---|---|
| **E1** | Kebenaran verifikasi | 100% presentasi asli diterima; 9 skenario pemalsuan ditolak dengan kode galat yang benar |
| **E2** | Privasi | Baris terbaca tepat k; tebak nilai **tanpa salt 100%** vs **dengan salt 0%** → alasan salt wajib |
| **E3** | Waktu verifikasi | Verifikasi bukti off-chain orde milidetik; cek RPC di bawah ~1 detik |

CSV mentah + `summary-*.md` siap dipakai di artikel.

## Keamanan dan etika

- **Tidak ada data pribadi asli.** Semua transkrip dari generator sintetis (`@faker-js/faker`, label "data sintetis").
- **Salt dan `transcriptId` selalu dari CSPRNG** (`crypto.getRandomValues`), tidak pernah `Math.random`.
- `.env`, `data/`, dan `broadcast/` Foundry dikecualikan dari git. Kunci privat hanya akun testnet khusus penelitian.
- CLI menolak berjalan bila `CHAIN_ID` ≠ 84532.

## Di luar lingkup (lihat PRD §2.2)

Pencabutan kredensial, bukti tanpa pengetahuan (ZKP) / pembuktian ambang, mainnet, dompet pengguna
akhir, login, basis data server, dan proteksi replay presentasi — **tidak** dikerjakan di prototipe ini.

## Lisensi

[MIT](LICENSE) © 2026 Tim Peneliti transkrip-merkle (RisetMu, Universitas Muhammadiyah Kalimantan Timur).
