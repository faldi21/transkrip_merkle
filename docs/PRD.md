# PRD — Prototipe Verifikasi Transkrip dengan Pengungkapan Selektif (Merkle + Base Sepolia)

| | |
|---|---|
| Nama kode proyek | `transkrip-merkle` |
| Sumber | Proposal RisetMu Batch X, skema Penelitian Fundamental Dosen Pemula |
| Judul penelitian | Verifikasi Transkrip Akademik dengan Pengungkapan Selektif Berbasis Merkle Proof pada Blockchain Layer-2 |
| Target TKT | 3 (bukti konsep di jaringan uji) |
| Jaringan | Base Sepolia (chain ID 84532) |
| Versi dokumen | 1.0 — 19 November 2026 |
| Cara eksekusi | Claude Code (CLI), fase demi fase, mengikuti `PROMPTS.md` |

Dokumen ini adalah spesifikasi lengkap yang dibaca Claude Code sebelum menulis kode. Setiap fase punya kriteria selesai (acceptance criteria) yang harus lolos sebelum fase berikutnya dimulai.

---

## 1. Ringkasan

Kampus menerbitkan transkrip digital. Setiap baris nilai mata kuliah dan beberapa atribut (IPK, total SKS, program studi, tanggal lulus) dijadikan **daun pohon Merkle yang diberi salt**. Akar pohon tiap transkrip digabung lagi menjadi **pohon batch** untuk satu periode kelulusan, dan hanya **akar batch** yang dicatat ke smart contract di Base Sepolia dalam satu transaksi.

Mahasiswa (pemegang) menyimpan file kredensial berisi semua daun, salt, dan bukti Merkle. Saat diminta, mahasiswa membuat **presentasi** yang hanya memuat baris yang ingin dibuka. Pemeriksa (misalnya perusahaan) memverifikasi presentasi di aplikasi web: menghitung ulang akar dari bukti, lalu mengecek ke blockchain bahwa akar batch itu benar dicatat oleh kampus yang sah. Baris lain tidak pernah terlihat, dan pemeriksa tidak perlu menghubungi kampus.

Rumusan gagasan penelitian: **kredensial akademik bisa diverifikasi tanpa membuka seluruh transkrip.**

## 2. Tujuan dan batas lingkup

### 2.1 Tujuan (wajib ada di prototipe)

1. Pustaka inti (TypeScript) untuk menyusun daun, membangun pohon dua tingkat, membuat kredensial, membuat presentasi, dan memverifikasi.
2. Smart contract registri akar batch dengan kontrol akses penerbit.
3. CLI penerbit: membangkitkan transkrip sintetis, menerbitkan kredensial, mencatat akar batch ke Base Sepolia.
4. Aplikasi web dengan dua halaman: **Pemegang** (pilih baris lalu unduh presentasi) dan **Pemeriksa** (unggah presentasi lalu verifikasi).
5. Skrip eksperimen untuk tiga ukuran evaluasi: kebenaran verifikasi, privasi, waktu verifikasi.
6. Artefak hasil (CSV, ringkasan Markdown) yang siap dipakai di artikel JPIT.

### 2.2 Di luar lingkup (jangan dikerjakan)

- Mekanisme pencabutan kredensial (tahap 3 peta jalan).
- Bukti tanpa pengetahuan (ZKP), pembuktian ambang batas seperti "IPK ≥ 3,00" tanpa membuka angka.
- Data mahasiswa asli. Semua data **sintetis**.
- Mainnet, dompet pengguna akhir, login, basis data server.
- Pengukuran biaya gas dan ukuran bukti sebagai hasil penelitian. Nilai `gasUsed` boleh tercatat di log transaksi, tetapi tidak dianalisis.
- Perlindungan replay presentasi (nonce dari pemeriksa). Dicatat sebagai keterbatasan.

## 3. Pengguna dan alur

| Aktor | Peran | Antarmuka |
|---|---|---|
| Penerbit (bagian akademik kampus) | Membangkitkan/menerima data transkrip, menerbitkan kredensial, mencatat akar batch | CLI `issuer` |
| Pemegang (mahasiswa/lulusan) | Menyimpan file kredensial, memilih baris yang dibuka, membuat presentasi | Web, halaman `/holder` |
| Pemeriksa (perusahaan, pemberi beasiswa) | Memverifikasi presentasi | Web, halaman `/verify` |
| Admin kontrak | Memberi dan mencabut peran penerbit | Skrip Foundry |

Alur utama:

```
[Penerbit]  data transkrip ──► bangun pohon per transkrip ──► bangun pohon batch
                                   │                              │
                                   ▼                              ▼
                       file kredensial per mahasiswa      anchorBatch(root) ──► Base Sepolia
                                   │
[Pemegang]                         ▼
                       pilih baris ──► presentasi.json
                                   │
[Pemeriksa]                        ▼
                       verifikasi bukti (off-chain) + cek akar (eth_call) ──► SAH / TIDAK SAH + alasan
```

## 4. Arsitektur dan teknologi

| Lapisan | Pilihan | Catatan |
|---|---|---|
| Monorepo | pnpm workspaces, Node.js ≥ 20 | |
| Smart contract | Solidity 0.8.24, Foundry, OpenZeppelin Contracts v5 | `AccessControl`, `MerkleProof` |
| Pohon Merkle | `@openzeppelin/merkle-tree` (`StandardMerkleTree`) | Kompatibel dengan `MerkleProof.sol` (hash ganda, pasangan terurut) |
| Klien blockchain | viem v2 | Jangan pakai ethers.js |
| Web | Vite + React + TypeScript | Semua verifikasi berjalan di browser |
| Uji | `forge test`, Vitest | |
| Data sintetis | `@faker-js/faker` locale `id_ID`, generator berbasis seed | Hasil harus deterministik untuk seed yang sama |

Struktur repositori:

```
transkrip-merkle/
├── CLAUDE.md
├── docs/
│   ├── PRD.md                 (dokumen ini)
│   └── PROMPTS.md
├── config/
│   ├── grading.json           skala nilai
│   └── programs.json          daftar prodi + kurikulum sintetis
├── packages/
│   ├── core/                  pustaka inti (dipakai CLI, web, eksperimen)
│   │   └── src/{schema,canonical,salt,leaf,tree,credential,presentation,verify,errors}.ts
│   └── cli/                   CLI penerbit dan pemegang
│       └── src/{generate,issue,anchor,present,verify,fixtures}.ts
├── contracts/                 proyek Foundry
│   ├── src/TranscriptRegistry.sol
│   ├── test/TranscriptRegistry.t.sol
│   ├── test/fixtures/         dihasilkan oleh `pnpm fixtures`
│   └── script/{Deploy,GrantIssuer}.s.sol
├── apps/web/                  Vite + React
├── experiments/
│   ├── e1-correctness.ts
│   ├── e2-privacy.ts
│   ├── e3-latency.ts
│   └── results/               CSV + ringkasan
├── data/                      transkrip sintetis, kredensial (gitignored)
└── deployments/base-sepolia.json
```

## 5. Model data

### 5.1 Transkrip sintetis (masukan penerbit)

```json
{
  "nim": "2111102441001",
  "nama": "Nama Sintetis",
  "prodi": "S1 Teknik Informatika",
  "tanggalLulus": "2027-02-15",
  "courses": [
    { "kode": "IF101", "nama": "Algoritma dan Pemrograman", "sks": 3, "nilai": "A", "semester": 1 }
  ]
}
```

IPK dan total SKS **dihitung** dari `courses` memakai `config/grading.json`, bukan diisi manual.

`config/grading.json` (bawaan, **sesuaikan dengan pedoman akademik UMKT**):

```json
{ "A": 4.0, "AB": 3.5, "B": 3.0, "BC": 2.5, "C": 2.0, "D": 1.0, "E": 0.0 }
```

`config/programs.json` memuat 2–3 prodi sintetis, masing-masing 45–60 mata kuliah dengan SKS 2–4 dan total sekitar 144 SKS. Kode dan nama mata kuliah boleh rekaan, tetapi strukturnya meniru transkrip S1.

### 5.2 Daun pohon transkrip

Semua daun memakai skema yang sama supaya satu fungsi hash berlaku untuk semuanya:

| Field | Tipe ABI | Isi |
|---|---|---|
| `transcriptId` | `bytes32` | ID acak 32 byte per transkrip (CSPRNG) |
| `key` | `string` | Kunci baris, lihat tabel di bawah |
| `value` | `string` | Nilai dalam JSON kanonis |
| `salt` | `bytes32` | Acak 32 byte per daun (CSPRNG) |

Tipe ABI untuk `StandardMerkleTree`: `["bytes32", "string", "string", "bytes32"]`.

Kunci yang dipakai:

| Kunci | Contoh `value` (JSON kanonis) |
|---|---|
| `course:<kode>` | `{"kode":"IF101","nama":"Algoritma dan Pemrograman","nilai":"A","semester":1,"sks":3}` |
| `attr:ipk` | `"3.62"` (string dua desimal) |
| `attr:totalSks` | `144` |
| `attr:prodi` | `"S1 Teknik Informatika"` |
| `attr:tanggalLulus` | `"2027-02-15"` |
| `attr:nama` | `"Nama Sintetis"` |
| `attr:nim` | `"2111102441001"` |

Aturan:

- **JSON kanonis**: kunci objek diurutkan menurut abjad, tanpa spasi, angka tanpa nol di belakang yang tidak perlu. Implementasikan sendiri di `canonical.ts` dan uji.
- **`transcriptId` ikut di setiap daun** supaya daun dari satu transkrip tidak bisa ditempelkan ke transkrip lain. Ini mengikat setiap daun ke transkripnya.
- **Salt wajib unik per daun.** Tanpa salt, nilai huruf (hanya 7 kemungkinan) bisa ditebak dari hash daun saudara. Eksperimen E2 membuktikan hal ini.
- Kunci tidak boleh duplikat dalam satu transkrip.

### 5.3 Daun pohon batch

| Field | Tipe ABI | Isi |
|---|---|---|
| `transcriptId` | `bytes32` | Sama dengan di atas |
| `transcriptRoot` | `bytes32` | Akar pohon transkrip |

Tipe ABI: `["bytes32", "bytes32"]`.

Akar pohon batch (`batchRoot`) adalah satu-satunya nilai yang dicatat ke blockchain.

### 5.4 File kredensial (milik pemegang)

```json
{
  "version": "tcred/1",
  "chainId": 84532,
  "registry": "0xRegistry...",
  "issuer": { "address": "0xIssuer...", "name": "Universitas Muhammadiyah Kalimantan Timur (data sintetis)" },
  "batch": { "batchId": "2027-1", "root": "0x...", "txHash": "0x...", "anchoredAt": "2027-02-20T03:12:00Z" },
  "transcript": {
    "transcriptId": "0x...",
    "root": "0x...",
    "batchProof": ["0x...", "0x..."]
  },
  "leaves": [
    { "key": "course:IF101", "value": "{...}", "salt": "0x...", "proof": ["0x...", "0x..."] }
  ]
}
```

### 5.5 File presentasi (dikirim ke pemeriksa)

Sama dengan kredensial, dengan dua perbedaan:

- `"version": "tpres/1"`
- `leaves` hanya berisi baris yang dipilih pemegang. Daun lain, beserta salt-nya, **tidak boleh** ikut.

Tambahkan `"createdAt"` (ISO 8601). Presentasi minimal berisi satu daun.

## 6. Smart contract: `TranscriptRegistry.sol`

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

contract TranscriptRegistry is AccessControl {
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");

    struct Batch {
        address issuer;
        uint64 anchoredAt;
        uint32 count;      // jumlah transkrip dalam batch
        string batchId;    // mis. "2027-1"
    }

    mapping(bytes32 => Batch) private _batches;

    event BatchAnchored(bytes32 indexed root, address indexed issuer, string batchId, uint32 count);

    error ZeroRoot();
    error AlreadyAnchored(bytes32 root);
    error EmptyBatch();

    constructor(address admin) { _grantRole(DEFAULT_ADMIN_ROLE, admin); }

    function anchorBatch(bytes32 root, string calldata batchId, uint32 count) external onlyRole(ISSUER_ROLE);
    function getBatch(bytes32 root) external view returns (Batch memory);
    function isValidRoot(bytes32 root) public view returns (bool);   // tercatat DAN penerbitnya masih ISSUER_ROLE

    // Verifikasi lengkap on-chain lewat eth_call (tanpa gas), cadangan untuk verifikasi off-chain
    function verifyDisclosure(
        bytes32 batchRoot,
        bytes32 transcriptId,
        bytes32 transcriptRoot,
        bytes32[] calldata batchProof,
        bytes32 leafHash,
        bytes32[] calldata leafProof
    ) external view returns (bool);
}
```

Perilaku:

- `anchorBatch` gagal jika `root == 0` (`ZeroRoot`), jika `count == 0` (`EmptyBatch`), atau jika akar sudah pernah dicatat (`AlreadyAnchored`). Akar yang sudah dicatat tidak bisa ditimpa.
- `isValidRoot` mengembalikan `true` hanya jika akar tercatat **dan** pencatatnya masih memegang `ISSUER_ROLE`. Kalau peran penerbit dicabut, akarnya otomatis tidak sah.
- `verifyDisclosure` menghitung daun batch `keccak256(bytes.concat(keccak256(abi.encode(transcriptId, transcriptRoot))))`, lalu memeriksa:
  1. `leafProof` membawa `leafHash` ke `transcriptRoot`;
  2. `batchProof` membawa daun batch ke `batchRoot`;
  3. `isValidRoot(batchRoot)`.

  `leafHash` dihitung di klien dengan rumus hash `StandardMerkleTree`, jadi kontrak tidak perlu meng-encode string.
- Tidak ada fungsi untuk menyimpan data pribadi. Kontrak hanya menyimpan akar.

Skrip Foundry:

- `script/Deploy.s.sol`: deploy dengan admin = alamat dari `PRIVATE_KEY`, sekaligus beri `ISSUER_ROLE` ke alamat yang sama. Tulis alamat kontrak ke `deployments/base-sepolia.json`.
- `script/GrantIssuer.s.sol`: beri atau cabut `ISSUER_ROLE` ke alamat dari variabel lingkungan.

## 7. Pustaka inti (`packages/core`)

API publik yang wajib ada:

```ts
// canonical.ts
export function canonicalJson(v: unknown): string;

// salt.ts
export function randomBytes32(): `0x${string}`;            // crypto.getRandomValues, bukan Math.random

// leaf.ts
export const LEAF_TYPES = ["bytes32", "string", "string", "bytes32"] as const;
export const BATCH_TYPES = ["bytes32", "bytes32"] as const;
export function transcriptToLeaves(t: Transcript, grading: Grading, opts?: { rng?: Rng }): LeafInput[];
export function leafHash(l: LeafInput): `0x${string}`;     // sama persis dengan StandardMerkleTree.leafHash

// tree.ts
export function buildTranscriptTree(leaves: LeafInput[]): { root; proofs: Map<string, Hex[]>; tree };
export function buildBatchTree(items: { transcriptId; transcriptRoot }[]): { root; proofs: Map<Hex, Hex[]> };

// credential.ts
export function issueBatch(input: { transcripts: Transcript[]; grading; batchId; issuer; chainId; registry }): {
  batchRoot: Hex; credentials: Credential[];
};
export function attachAnchor(c: Credential, a: { txHash; anchoredAt }): Credential;

// presentation.ts
export function createPresentation(c: Credential, keys: string[]): Presentation;

// verify.ts
export type VerifyResult =
  | { ok: true; disclosed: { key: string; value: unknown }[]; timings: Timings }
  | { ok: false; code: VerifyErrorCode; detail: string; timings: Timings };
export async function verifyPresentation(p: unknown, deps: { client: PublicClient; expectedChainId: number }): Promise<VerifyResult>;
export function verifyPresentationOffline(p: Presentation): VerifyResult;   // tanpa cek blockchain, untuk eksperimen
```

Urutan verifikasi dan kode galat (berhenti pada galat pertama):

| Urutan | Pemeriksaan | Kode galat |
|---|---|---|
| 1 | Struktur JSON sesuai skema `tpres/1` (validasi dengan zod) | `E_SCHEMA` |
| 2 | Tidak ada kunci duplikat; minimal satu daun | `E_DUPLICATE_KEY` / `E_EMPTY` |
| 3 | `chainId` sama dengan yang diharapkan pemeriksa | `E_CHAIN_MISMATCH` |
| 4 | Setiap daun: hitung `leafHash`, bukti membawa ke `transcript.root` | `E_LEAF_PROOF` |
| 5 | Daun batch dari (`transcriptId`, `transcript.root`), bukti membawa ke `batch.root` | `E_TRANSCRIPT_PROOF` |
| 6 | `eth_call` `isValidRoot(batch.root)` di `registry` | `E_ROOT_NOT_ANCHORED` |
| 7 | `getBatch(root).issuer` sama dengan `issuer.address` di presentasi | `E_ISSUER_MISMATCH` |
| — | Gagal jaringan/RPC | `E_RPC` (bukan berarti tidak sah) |

`Timings` mencatat milidetik untuk: parsing, verifikasi bukti off-chain, panggilan RPC, dan total.

Tampilan hasil hanya boleh menampilkan nilai dari daun yang diungkap.

## 8. CLI (`packages/cli`)

Semua perintah dijalankan lewat `pnpm cli <perintah>`.

| Perintah | Fungsi | Keluaran |
|---|---|---|
| `generate --count 100 --seed 42 --out data/batch-2027-1/transcripts.json` | Bangkitkan transkrip sintetis deterministik | JSON transkrip |
| `issue --in <transcripts.json> --batch-id 2027-1 --out data/batch-2027-1/` | Bangun pohon, buat kredensial per mahasiswa (belum tercatat) | `batch.json` (akar, jumlah), `credentials/<nim>.json` |
| `anchor --batch data/batch-2027-1/batch.json` | Kirim `anchorBatch` ke Base Sepolia, tunggu receipt, isi `txHash` dan `anchoredAt` ke semua kredensial | Kredensial diperbarui, `anchor-receipt.json` |
| `present --cred <file> --keys course:IF101,attr:ipk --out pres.json` | Buat presentasi dari kredensial | `pres.json` |
| `verify --pres pres.json [--offline]` | Verifikasi dari terminal | Hasil + timing |
| `fixtures` | Tulis vektor uji untuk Foundry | `contracts/test/fixtures/*.json` |

Variabel lingkungan (`.env`, **jangan di-commit**; sediakan `.env.example`):

```
RPC_URL=https://sepolia.base.org
PRIVATE_KEY=0x...            # akun testnet khusus penelitian, bukan dompet pribadi
REGISTRY_ADDRESS=0x...
CHAIN_ID=84532
```

## 9. Aplikasi web (`apps/web`)

Dua halaman, tanpa backend. Bahasa antarmuka: Indonesia.

### `/holder` — Buat presentasi

1. Unggah file kredensial (`tcred/1`), dibaca di browser saja, tidak dikirim ke mana pun.
2. Tampilkan tabel transkrip: atribut di atas, mata kuliah di bawah, masing-masing dengan kotak centang.
3. Tombol pintas: "Pilih IPK saja", "Pilih semua mata kuliah semester X".
4. Pratinjau jumlah baris yang dibuka dan yang tetap tersembunyi.
5. Tombol "Unduh presentasi" menghasilkan `presentasi-<waktu>.json`.

### `/verify` — Verifikasi

1. Unggah atau tempel JSON presentasi.
2. Tombol "Verifikasi". Tampilkan status besar: **SAH** (hijau) atau **TIDAK SAH** (merah) beserta kode galat dan penjelasan dalam bahasa Indonesia.
3. Kalau sah: tampilkan penerbit, batch, tautan transaksi di `https://sepolia.basescan.org/tx/<hash>`, dan tabel **hanya** baris yang diungkap.
4. Tampilkan rincian waktu verifikasi (ms).
5. Kalimat penjelas tetap: "Baris lain pada transkrip tidak dikirimkan kepada Anda dan tidak dapat dilihat."

Kriteria antarmuka: berjalan di peramban desktop dan ponsel, tanpa menyimpan data ke server.

## 10. Rencana evaluasi (skrip `experiments/`)

Semua eksperimen memakai seed tetap dan menulis CSV mentah ke `experiments/results/` serta ringkasan `summary-<eksperimen>.md` yang siap disalin ke artikel.

### E1 — Kebenaran verifikasi

Dataset: 3 batch dengan ukuran 10, 100, dan 1.000 transkrip. Untuk setiap batch, ambil 50 transkrip acak (atau semua jika kurang) dan jalankan skenario berikut:

| ID | Skenario | Harapan |
|---|---|---|
| S0 | Presentasi asli (1 baris, 5 baris, semua baris) | Diterima |
| S1 | Nilai pada daun diubah (mis. B jadi A) | `E_LEAF_PROOF` |
| S2 | Salt diubah | `E_LEAF_PROOF` |
| S3 | Daun dari transkrip lain disisipkan | `E_LEAF_PROOF` |
| S4 | `transcript.root` diganti akar transkrip lain | `E_TRANSCRIPT_PROOF` |
| S5 | `batch.root` diganti akar yang tidak tercatat | `E_TRANSCRIPT_PROOF` atau `E_ROOT_NOT_ANCHORED` |
| S6 | Akar dicatat oleh alamat tanpa `ISSUER_ROLE` (atau perannya dicabut) | `E_ROOT_NOT_ANCHORED` |
| S7 | `issuer.address` di presentasi dipalsukan | `E_ISSUER_MISMATCH` |
| S8 | `chainId` salah | `E_CHAIN_MISMATCH` |
| S9 | Kunci duplikat / JSON rusak | `E_DUPLICATE_KEY` / `E_SCHEMA` |

Keluaran: tabel jumlah uji per skenario, jumlah diterima, jumlah ditolak, dan kecocokan kode galat. **Target: 100% S0 diterima, 100% S1–S9 ditolak dengan kode yang benar.**

Skenario S0–S5 dan S7–S9 dijalankan off-chain plus satu cek RPC. S6 butuh satu batch tambahan yang dicatat lalu peran penerbitnya dicabut di testnet. Kerjakan S6 di akhir dan dokumentasikan transaksinya.

### E2 — Privasi

1. Untuk setiap presentasi dengan k baris diungkap dari n total baris, hitung baris yang **bisa dibaca** dari file presentasi. **Target: tepat k.** Laporkan untuk k ∈ {1, 5, 10, n}.
2. Uji tebak nilai. Ambil daun tersembunyi yang hash-nya terlihat sebagai saudara dalam bukti. Coba semua kombinasi nilai yang mungkin (7 nilai huruf × data mata kuliah yang diketahui publik) untuk mencocokkan hash:
   - **Varian tanpa salt** (salt diganti `0x00…00`, khusus eksperimen): laporkan tingkat keberhasilan tebakan. Harapannya mendekati 100%.
   - **Varian dengan salt** (desain sebenarnya): laporkan tingkat keberhasilan. Harapannya 0%.

Hasil ini menjadi argumen mengapa salt wajib.

### E3 — Waktu verifikasi

- Ukur `verifyPresentation` 100 kali per kombinasi: ukuran batch {10, 100, 1.000} × jumlah baris diungkap {1, 10, semua}.
- Pisahkan waktu off-chain (bukti) dan waktu RPC (`eth_call` ke Base Sepolia).
- Laporkan median, p95, minimum, maksimum dalam milidetik.
- Jalankan dari Node (skrip) **dan** dari browser (tombol "Uji waktu" tersembunyi di `/verify?bench=1`), catat spesifikasi mesin dan RPC yang dipakai.
- Pembanding naratif: proses manual di bagian akademik yang memakan waktu hari.

Catatan RPC publik: `https://sepolia.base.org` bisa membatasi laju. Beri jeda antarpanggilan atau pakai RPC Alchemy/Infura via `RPC_URL`.

## 11. Keamanan dan etika

- Kunci privat hanya di `.env`, akun khusus testnet, dan `.env` masuk `.gitignore`. Tambahkan pemeriksaan agar CLI menolak berjalan jika `CHAIN_ID` bukan 84532.
- Salt dari CSPRNG (`crypto.getRandomValues` / `node:crypto`), tidak pernah `Math.random`. Generator data sintetis boleh memakai PRNG ber-seed, tetapi **salt dan transcriptId selalu CSPRNG**, kecuali dalam mode eksperimen E2 tanpa salt yang ditandai eksplisit.
- Tidak ada data pribadi asli di repositori, di blockchain, maupun di contoh. Semua nama dari faker dan diberi label "data sintetis".
- Repositori publik (luaran tambahan): pastikan `data/`, `.env`, dan `broadcast/` Foundry yang berisi alamat sensitif sudah dikecualikan.

## 12. Fase pengerjaan dan kriteria selesai

Fase mengikuti jadwal proposal (Des 2026 – Apr 2027). Pembagian: **Mhs 1** = kontrak dan pustaka inti, **Mhs 2** = data sintetis dan web, didampingi ketua dan anggota.

| Fase | Isi | Kriteria selesai | Bulan | PJ |
|---|---|---|---|---|
| F0 | Kerangka monorepo, lint, CI lokal, `CLAUDE.md` | `pnpm install && pnpm test && forge build` lolos di repo kosong | Des | Ketua |
| F1 | `packages/core`: kanonis, salt, daun, pohon, kredensial, presentasi, verifikasi offline | Vitest ≥ 90% coverage untuk `core`; uji kanonis, uji determinisme, uji semua kode galat offline | Des–Jan | Mhs 1 |
| F2 | Data sintetis + CLI `generate` dan `issue` | 1.000 transkrip dalam < 30 detik; seed sama → isi sama (kecuali salt); IPK dan total SKS dihitung benar | Jan | Mhs 2 |
| F3 | `TranscriptRegistry.sol` + uji Foundry + fixtures lintas bahasa | `forge test` lolos; `verifyDisclosure` cocok dengan vektor dari TS untuk ≥ 20 kasus valid dan ≥ 20 kasus tidak valid; fuzz test pada `anchorBatch` | Jan–Feb | Mhs 1 |
| F4 | Deploy Base Sepolia + CLI `anchor`, `present`, `verify` | Kontrak terverifikasi di Basescan; satu batch 100 transkrip tercatat; `verify` daring lolos | Feb–Mar | Mhs 1 |
| F5 | Web `/holder` dan `/verify` | Alur lengkap di browser lolos untuk presentasi asli dan menolak 3 contoh palsu; responsif di ponsel | Feb–Mar | Mhs 2 |
| F6 | Eksperimen E1, E2, E3 | CSV dan `summary-*.md` terisi; target E1 dan E2 tercapai; E3 punya median dan p95 | Mar–Apr | Tim |
| F7 | Rapikan untuk publikasi: README, diagram arsitektur, lisensi MIT, tag rilis | Repo publik bisa dijalankan orang lain dari README dalam < 15 menit | Apr | Ketua |

## 13. Definisi selesai (keseluruhan)

- Semua kriteria F0–F7 terpenuhi.
- `pnpm test` dan `forge test` hijau.
- Alamat kontrak, hash transaksi pencatatan, dan versi kode (commit) tercatat di `deployments/base-sepolia.json` dan di ringkasan eksperimen.
- Hasil E1–E3 cukup untuk mengisi bagian Hasil artikel JPIT tanpa eksperimen tambahan.

## 14. Risiko teknis

| Risiko | Mitigasi |
|---|---|
| Hash daun di TS dan Solidity tidak cocok | Fixtures lintas bahasa di F3 wajib lolos sebelum F4 |
| JSON kanonis tidak konsisten antar-mesin | Satu implementasi di `core`, dipakai CLI dan web; uji dengan kunci acak urutan |
| RPC publik membatasi laju saat E3 | Jeda, retry eksponensial, atau RPC privat |
| Faucet ETH Base Sepolia kosong | Siapkan saldo di awal Desember; pencatatan batch hanya butuh sedikit transaksi |
| Mahasiswa belum mahir Foundry | Ketua menulis kerangka kontrak dan uji pertama di F3 |
