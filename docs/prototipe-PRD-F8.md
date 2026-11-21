# PRD Tambahan F8 — QR Transkrip Resmi dan Berbagi Selektif

| | |
|---|---|
| Melengkapi | `docs/PRD.md` v1.0 (F0–F7 sudah selesai) |
| Versi | 1.0 — 21 November 2026 |
| Fase | F8a (QR transkrip resmi), F8b (tautan dan QR berbagi selektif), F8c (desain ulang antarmuka) |

## 1. Latar belakang

Prototipe F0–F7 mengharuskan pemeriksa menerima file `.json`. Ini sulit bagi pemeriksa awam. F8 menambahkan dua jalur yang lebih mudah, tanpa menghilangkan inti riset:

| Mode | Dibuat oleh | Yang tampil | Kegunaan |
|---|---|---|---|
| **Mode resmi** (baru) | Otomatis oleh BAA saat transkrip diterbitkan | Seluruh isi transkrip | QR tercetak di transkrip kertas atau PDF |
| **Mode selektif** (sudah ada, dipermudah) | Mahasiswa | Hanya baris pilihan | Melamar kerja atau beasiswa yang butuh sebagian data |

Mode resmi tidak menambah kebocoran privasi, karena pemegang kertas transkrip memang sudah bisa membaca seluruh isinya. QR hanya membuktikan bahwa isi kertas itu asli. Kebaruan riset tetap ada di mode selektif.

## 2. Batas lingkup

**Masuk lingkup**

- Nomor transkrip dan kode verifikasi.
- Server API kecil untuk mengambil data transkrip.
- Generator PDF transkrip contoh dengan QR.
- Halaman verifikasi mode resmi.
- Tautan dan QR untuk mode selektif.
- Desain ulang seluruh antarmuka web.

**Di luar lingkup**

- NFT atau token apa pun.
- Pencabutan kredensial.
- Login atau dasbor admin. BAA tetap memakai CLI.
- Integrasi dengan SIAKAD kampus.
- Mainnet.

## 3. Perubahan model data

### 3.1 Nomor transkrip dan kode verifikasi

| Field | Format | Contoh | Dicetak di kertas | Ada di QR |
|---|---|---|---|---|
| `nomor` | `UMKT-<tahun>-<batch>-<6 digit urut>` | `UMKT-2027-1-000123` | Ya | Ya |
| `kode` | 16 karakter Crockford Base32 (80 bit, CSPRNG), ditampilkan per 4 karakter | `7KQ2-M9XD-4TRB-HC1W` | Ya, kecil di bawah QR | Ya |

- **Nomor ikut menjadi daun Merkle**, dengan kunci baru `attr:nomor`. Server jadi tidak bisa menampilkan transkrip lain di bawah nomor yang salah.
- **Kode tidak masuk pohon Merkle.** Kode hanya kunci akses ke server. Server menyimpan `sha256(kode)`, bukan kode aslinya.
- Kode ikut dicetak supaya pemeriksa bisa memasukkannya manual kalau QR rusak. Pemegang kertas memang sudah berhak melihat isinya.

### 3.2 Perubahan daun

Tambahkan `attr:nomor` ke `transcriptToLeaves`. Skema daun lain tidak berubah. Karena isi pohon berubah, **batch lama harus diterbitkan ulang** (testnet, tidak masalah). Jalankan ulang `pnpm cli fixtures && forge test`.

Opsional: `attr:predikat` (Cumlaude, Sangat Memuaskan, dan seterusnya), dihitung dari IPK memakai aturan di `config/grading.json`. Aturannya ditandai "sesuaikan dengan pedoman UMKT".

## 4. Server API (`apps/api`)

Teknologi: Node.js, **Hono**, **better-sqlite3**. Server ini akan dipasang di VPS yang sudah ada di RAB.

Tabel `transcripts`:

| Kolom | Tipe | Keterangan |
|---|---|---|
| `nomor` | TEXT PRIMARY KEY | |
| `kode_hash` | TEXT | `sha256(kode)` dalam heks |
| `credential` | TEXT | JSON kredensial lengkap `tcred/1` |
| `batch_root` | TEXT | Untuk pencarian dan audit |
| `created_at` | TEXT | ISO 8601 |

Endpoint:

| Metode | Path | Perilaku |
|---|---|---|
| `GET` | `/api/t/:nomor` dengan header `X-Kode` | 200 berisi kredensial jika nomor ada **dan** `sha256(kode)` cocok (bandingkan dengan `timingSafeEqual`). Jika tidak cocok atau nomor tidak ada, kembalikan **404 yang sama persis** supaya keberadaan nomor tidak bisa ditebak. |
| `GET` | `/api/health` | 200 `{ ok: true, registry, chainId }` |

Aturan:

- **Batas laju:** 30 permintaan per menit per IP. Lebih dari itu dibalas 429.
- **Log:** tanpa data pribadi. Catat hanya waktu, status, dan 4 karakter pertama nomor.
- **CORS:** hanya dari domain web.
- **Akses tulis:** tidak ada endpoint tulis. Data masuk lewat CLI `publish`, yang menulis langsung ke SQLite di server.

CLI baru:

| Perintah | Fungsi |
|---|---|
| `pnpm cli issue ...` | Diperluas: membuat `nomor` dan `kode`, menulis `codes.csv` (nomor, kode) untuk BAA. File ini **tidak di-commit**. |
| `pnpm cli publish --batch <dir> --db apps/api/data.sqlite` | Memasukkan kredensial dan hash kode ke basis data |
| `pnpm cli pdf --batch <dir> --out <dir>/pdf/` | Membuat PDF transkrip contoh dengan QR, satu per mahasiswa |

## 5. Verifikasi mode resmi

Fungsi baru di `packages/core`:

```ts
export async function verifyOfficial(
  cred: unknown,
  ctx: { nomor: string; client: PublicClient; expectedChainId: number }
): Promise<OfficialResult>;
```

Urutan pemeriksaan:

| Urutan | Pemeriksaan | Kode galat |
|---|---|---|
| 1 | Skema `tcred/1` valid | `E_SCHEMA` |
| 2 | `chainId` sesuai | `E_CHAIN_MISMATCH` |
| 3 | **Bangun ulang seluruh pohon** dari semua daun. Akarnya harus sama dengan `transcript.root`. Ini lebih ketat daripada cek per daun. | `E_TREE_MISMATCH` |
| 4 | Nilai `attr:nomor` sama dengan nomor di URL | `E_NUMBER_MISMATCH` |
| 5 | Bukti batch membawa ke `batch.root` | `E_TRANSCRIPT_PROOF` |
| 6 | `isValidRoot(batch.root)` di kontrak | `E_ROOT_NOT_ANCHORED` |
| 7 | Penerbit di kontrak sama dengan `issuer.address` | `E_ISSUER_MISMATCH` |
| 8 (peringatan) | IPK dan total SKS dihitung ulang dari daun mata kuliah dan dibandingkan dengan `attr:ipk` dan `attr:totalSks` | `W_SUMMARY_INCONSISTENT`, tidak menggagalkan |

Kalau verifikasi gagal di langkah 1–7, **data transkrip tidak ditampilkan sama sekali**, karena data itu tidak bisa dipercaya.

Galat jaringan (`E_RPC`, server mati) **tidak boleh** ditampilkan sebagai "palsu". Tampilkan sebagai "belum dapat dipastikan".

## 6. Berbagi selektif lewat tautan dan QR (F8b)

- Di halaman pemegang, setelah memilih baris, mahasiswa mendapat **tautan** dan **QR**:
  `https://<web>/p#<base64url(deflate(presentasi))>`
- Bagian setelah `#` **tidak pernah dikirim ke server**. Mode selektif tetap berjalan tanpa server.
- Kalau tautan lebih dari 2.000 karakter (biasanya lebih dari sekitar 8 baris), QR tidak dibuat. Tampilkan pesan "Terlalu banyak baris untuk QR, gunakan tautan atau unduh file", dan tautan serta file tetap tersedia.
- Kompresi: `fflate`.

## 7. Desain antarmuka (F8c)

### 7.1 Prinsip

1. **Pemeriksa adalah orang awam.** Misalnya staf HRD yang tidak tahu blockchain. Tidak ada istilah teknis di tampilan utama. Hash, akar, dan alamat kontrak hanya muncul di bagian "Detail teknis" yang tertutup secara bawaan.
2. **Jawaban dulu, rincian kemudian.** Hal pertama yang terlihat adalah status besar: ASLI, TIDAK SAH, atau BELUM DAPAT DIPASTIKAN.
3. **Mobile-first.** Kebanyakan pemindaian dari kamera ponsel. QR berisi URL biasa, jadi kamera bawaan ponsel langsung membuka halaman tanpa aplikasi tambahan.
4. **Status tidak hanya dibedakan dengan warna.** Setiap status punya ikon dan teks, supaya tetap jelas bagi pengguna buta warna.
5. **Bahasa Indonesia sehari-hari**, kalimat pendek.

### 7.2 Sistem visual

| Token | Nilai | Pemakaian |
|---|---|---|
| `--primary` | `#1F3864` (navy) | Header, tombol utama |
| `--success` | `#15803D` | Status ASLI |
| `--danger` | `#B91C1C` | Status TIDAK SAH |
| `--warning` | `#B45309` | Status BELUM DAPAT DIPASTIKAN, peringatan |
| `--surface` | `#FFFFFF` / `--bg` `#F5F7FB` | Kartu di atas latar abu sangat muda |
| Font | **Plus Jakarta Sans** (judul), **Inter** (isi), angka *tabular* | |
| Sudut | 16 px kartu, 10 px tombol | |
| Ikon | `lucide-react` | |

- **Teknologi tampilan:** Tailwind CSS. Komponen boleh memakai shadcn/ui.
- **Kontras:** semua kombinasi teks dan latar minimal **WCAG AA** (4,5:1).
- **Mode gelap:** opsional, kalau waktu cukup.

Nilai huruf ditampilkan sebagai **chip berwarna lembut** dengan teks tetap terbaca: A hijau, AB/B biru, BC/C kuning, D/E merah. Chip selalu memuat hurufnya, warna hanya pelengkap.

### 7.3 Halaman

**`/` Beranda.** Dua kartu besar:

```
┌──────────────────────────────────────────────┐
│  [logo]  Verifikasi Transkrip Digital        │
│  Prototipe penelitian — data sintetis        │
├──────────────────────────────────────────────┤
│  🔍 Saya ingin MEMERIKSA transkrip            │
│     Pindai QR atau masukkan nomor & kode     │
│     [ Pindai QR ]  [ Masukkan manual ]        │
├──────────────────────────────────────────────┤
│  🎓 Saya MAHASISWA                            │
│     Bagikan sebagian transkrip saja          │
│     [ Buka transkrip saya ]                   │
└──────────────────────────────────────────────┘
   Cara kerja (3 langkah bergambar) ▸
```

- "Pindai QR" membuka pemindai kamera di browser (`html5-qrcode`) untuk pemeriksa yang memakai laptop.
- "Masukkan manual" membuka formulir nomor dan kode. Kode boleh diketik dengan atau tanpa tanda strip, dan huruf besar atau kecil sama saja.

**`/t/:nomor` Verifikasi mode resmi**, dibuka langsung dari QR.

*Saat memuat*: tiga langkah dengan centang animasi. Setiap langkah berganti dari ⏳ ke ✓.

```
⏳ Mengambil data transkrip dari kampus
⏳ Memeriksa keutuhan data
⏳ Mencocokkan dengan catatan di blockchain
```

*Saat ASLI*:

```
┌──────────────────────────────────────────────┐
│ ✅  TRANSKRIP ASLI                            │  ← kartu hijau, ikon besar
│ Diterbitkan oleh Universitas Muhammadiyah    │
│ Kalimantan Timur · dicatat 20 Feb 2027       │
└──────────────────────────────────────────────┘
┌ Identitas ───────────────────────────────────┐
│ Nama            Nama Sintetis                │
│ NIM             2111102441001                │
│ Program studi   S1 Teknik Informatika        │
│ Tanggal lulus   15 Februari 2027             │
│ Nomor transkrip UMKT-2027-1-000123           │
└──────────────────────────────────────────────┘
┌────────┐┌────────┐┌────────┐┌──────────────┐
│ IPK    ││ SKS    ││ Mata   ││ Predikat     │
│ 3,62   ││ 144    ││ kuliah ││ Sangat       │
│        ││        ││ 52     ││ Memuaskan    │
└────────┘└────────┘└────────┘└──────────────┘
▾ Semester 1 (6 MK · 20 SKS)
   IF101  Algoritma dan Pemrograman   3   [A]
   ...
▸ Semester 2 ...
┌ 💡 Cara mencocokkan ──────────────────────────┐
│ 1. Bandingkan nama dan NIM dengan dokumen.   │
│ 2. Bandingkan IPK dan beberapa nilai.        │
│ 3. Ada yang berbeda? Dokumen telah diubah.   │
└──────────────────────────────────────────────┘
▸ Detail teknis (untuk ahli)
[ Cetak hasil verifikasi ]
```

- **Ringkasan angka:** empat kartu (IPK, total SKS, jumlah mata kuliah, predikat) dengan angka besar.
- **Tabel nilai:** akordeon per semester. Semester 1 terbuka secara bawaan. Ada tombol "Buka semua".
- **Detail teknis:** akar transkrip, akar batch, alamat kontrak, dan tautan transaksi Basescan. Tersedia tombol salin di sebelah setiap nilai.
- **Cetak:** stylesheet khusus cetak, hitam putih, dengan tanggal dan jam verifikasi.

*Saat TIDAK SAH*: kartu merah dengan ikon ✕, judul "Transkrip TIDAK SAH", satu kalimat alasan dalam bahasa awam (tabel 7.4), dan saran tindakan: "Jangan terima dokumen ini. Hubungi BAA kampus penerbit untuk konfirmasi." **Tidak ada data transkrip yang ditampilkan.**

*Saat nomor atau kode salah (404)*: kartu netral bertuliskan "Nomor atau kode verifikasi tidak ditemukan. Periksa kembali, atau pindai ulang QR." Disediakan formulir untuk mengetik ulang.

*Saat BELUM DAPAT DIPASTIKAN*: kartu kuning bertuliskan "Kami belum bisa menghubungi server kampus atau jaringan blockchain. Ini bukan berarti dokumen palsu. Coba lagi beberapa saat lagi." Disediakan tombol "Coba lagi".

**`/holder` Mahasiswa: bagikan sebagian**

```
Langkah 1  Unggah file transkrip digital Anda
Langkah 2  Pilih yang ingin dibagikan
           [ Hanya IPK ] [ Identitas + IPK ] [ Pilih sendiri ]
           ☐ Semester 1 (pilih semua)
             ☐ IF101 Algoritma dan Pemrograman   [A]
           ...
Langkah 3  Pratinjau — "Yang akan dilihat pemeriksa"
           (tampilan persis seperti halaman pemeriksa)
           7 baris dibagikan · 50 baris tetap tersembunyi 🔒
Langkah 4  Bagikan
           [ Salin tautan ] [ Tampilkan QR ] [ Unduh file ]
```

- **Indikator langkah** di bagian atas (1–4).
- **Templat cepat:** "Hanya IPK", "Identitas + IPK", "Nilai satu semester".
- **Pratinjau** memakai komponen yang sama dengan halaman pemeriksa, supaya mahasiswa melihat persis apa yang akan dilihat orang lain.
- **Penghitung** "x dibagikan / y tersembunyi" dengan ikon gembok untuk menegaskan privasi.

**`/p` Verifikasi mode selektif**, dibuka dari tautan atau QR mahasiswa. Tata letaknya sama dengan mode resmi, ditambah:

- Label biru di bawah status: "Mahasiswa memilih untuk membagikan **7 dari 57** baris transkrip. Baris lain tidak dikirimkan kepada Anda."
- Hanya baris yang dibagikan yang tampil. Kartu ringkasan yang tidak dibagikan ditampilkan dengan teks "Tidak dibagikan" berwarna abu, bukan dihilangkan.

### 7.4 Pesan galat untuk pemeriksa

| Kode | Pesan yang ditampilkan |
|---|---|
| `E_TREE_MISMATCH`, `E_LEAF_PROOF` | Isi transkrip tidak sama dengan yang dicatat kampus. Data kemungkinan telah diubah. |
| `E_NUMBER_MISMATCH` | Data yang diterima bukan milik nomor transkrip ini. |
| `E_TRANSCRIPT_PROOF`, `E_ROOT_NOT_ANCHORED` | Transkrip ini tidak tercatat sebagai terbitan resmi. |
| `E_ISSUER_MISMATCH` | Penerbit yang tercantum tidak sesuai dengan catatan resmi. |
| `E_CHAIN_MISMATCH` | Transkrip ini tercatat di jaringan yang berbeda dari jaringan resmi. |
| `E_SCHEMA`, `E_DUPLICATE_KEY`, `E_EMPTY` | Format data rusak atau tidak dikenali. |
| `E_RPC`, galat server | Belum dapat dipastikan. Coba lagi beberapa saat lagi. |
| `W_SUMMARY_INCONSISTENT` | (peringatan kuning, data tetap tampil) Ringkasan IPK atau SKS tidak sesuai dengan daftar nilai. Konfirmasikan ke kampus. |

### 7.5 PDF transkrip contoh (`pnpm cli pdf`)

- **Ukuran dan pustaka:** A4, dibuat dengan `pdf-lib`. QR dibuat dengan pustaka `qrcode`, tingkat koreksi galat **M**, ukuran minimal 3 × 3 cm, dengan zona tenang (margin putih) di sekelilingnya.
- **Tata letak:**
  - Kop: logo tempat (placeholder) dan nama institusi.
  - Identitas.
  - Tabel nilai per semester.
  - Ringkasan IPK, SKS, dan predikat.
  - Kotak QR di kanan bawah, dengan teks "Pindai untuk memverifikasi keaslian", nomor transkrip, dan kode verifikasi.
- **Wajib:** watermark diagonal **"CONTOH — DATA SINTETIS — BUKAN DOKUMEN RESMI"** di setiap halaman, ditambah label yang sama di footer. Ini mencegah PDF prototipe disalahgunakan sebagai transkrip asli.
- **Logo:** jangan memakai logo resmi kampus sampai ada izin. Pakai placeholder.

## 8. Tambahan evaluasi

Tambahkan ke E1:

| ID | Skenario | Harapan |
|---|---|---|
| S10 | Nomor di URL milik transkrip A, server mengembalikan kredensial B (keduanya sah) | `E_NUMBER_MISMATCH` |
| S11 | Satu nilai di kolom `credential` basis data diubah langsung (simulasi peretasan server) | `E_TREE_MISMATCH` |
| S12 | Kode verifikasi salah | 404, respons identik dengan nomor yang tidak ada |
| S13 | 100 permintaan per menit dari satu IP | 429 setelah permintaan ke-30 |

Tambahkan ke E3: ukur **waktu pindai sampai hasil tampil** di mode resmi (ambil data dari server + bangun ulang pohon + RPC), median dan p95, untuk batch 100 dan 1.000.

Opsional, untuk memperkuat artikel: **uji keterpahaman** dengan 5–10 responden non-teknis. Mereka diminta memindai satu transkrip asli dan satu palsu, lalu ditanya "Apakah dokumen ini asli?". Catat ketepatan jawaban dan waktunya. Uji ini butuh persetujuan responden. Data yang dikumpulkan hanya jawaban, tanpa identitas.

## 9. Kriteria selesai

| Sub-fase | Kriteria |
|---|---|
| **F8a** | `attr:nomor` masuk pohon; fixtures dan `forge test` hijau; API lolos uji S10–S13; PDF contoh terbit untuk batch 100 dengan watermark; memindai QR di PDF dengan kamera ponsel membuka `/t/:nomor` dan menampilkan ASLI. |
| **F8b** | Tautan dan QR selektif berfungsi untuk 1–8 baris; lebih dari batas menampilkan pesan dan cadangan file; tidak ada permintaan jaringan yang membawa isi presentasi (cek di DevTools). |
| **F8c** | Semua halaman mengikuti 7.2–7.4; skor Lighthouse Accessibility ≥ 95 dan Performance ≥ 85 di mobile; tampil baik di layar 360 px; tidak ada istilah teknis di luar "Detail teknis"; semua kode galat punya pesan dari tabel 7.4. |
