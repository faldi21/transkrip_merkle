import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { credentialSchema, type Credential } from 'core';
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import QRCode from 'qrcode';
import type { Flags } from './args';
import { requireString } from './args';
import { readCodes } from './publish';
import { normalizeKode } from './kode';

const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 50;
const WATERMARK = 'CONTOH — DATA SINTETIS — BUKAN DOKUMEN RESMI';
const INSTITUSI = 'Universitas Muhammadiyah Kalimantan Timur (data sintetis)';

interface Attrs {
  nama?: string;
  nim?: string;
  prodi?: string;
  tanggalLulus?: string;
  nomor?: string;
  ipk?: string;
  totalSks?: number;
  predikat?: string;
}
interface CourseRow {
  kode: string;
  nama: string;
  nilai: string;
  semester: number;
  sks: number;
}

function parseCredential(cred: Credential): { attrs: Attrs; courses: CourseRow[] } {
  const attrs: Attrs = {};
  const courses: CourseRow[] = [];
  for (const l of cred.leaves) {
    const v = JSON.parse(l.value) as unknown;
    switch (l.key) {
      case 'attr:nama': attrs.nama = v as string; break;
      case 'attr:nim': attrs.nim = v as string; break;
      case 'attr:prodi': attrs.prodi = v as string; break;
      case 'attr:tanggalLulus': attrs.tanggalLulus = v as string; break;
      case 'attr:nomor': attrs.nomor = v as string; break;
      case 'attr:ipk': attrs.ipk = v as string; break;
      case 'attr:totalSks': attrs.totalSks = v as number; break;
      case 'attr:predikat': attrs.predikat = v as string; break;
      default:
        if (l.key.startsWith('course:')) courses.push(v as CourseRow);
    }
  }
  courses.sort((a, b) => a.semester - b.semester || a.kode.localeCompare(b.kode));
  return { attrs, courses };
}

// Watermark diagonal + label footer di setiap halaman (wajib, PRD 7.5).
function decorate(page: PDFPage, font: PDFFont): void {
  page.drawText(WATERMARK, {
    x: 70,
    y: 300,
    size: 24,
    font,
    color: rgb(0.85, 0.85, 0.85),
    rotate: degrees(45),
  });
  page.drawText(WATERMARK, {
    x: MARGIN,
    y: 24,
    size: 8,
    font,
    color: rgb(0.5, 0.5, 0.5),
  });
}

export async function makePdf(cred: Credential, kode: string, webBase: string): Promise<Uint8Array> {
  const { attrs, courses } = parseCredential(cred);
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let page = doc.addPage([A4.w, A4.h]);
  decorate(page, font);
  let y = A4.h - MARGIN;

  const line = (text: string, opts: { size?: number; bold?: boolean; gap?: number } = {}): void => {
    const size = opts.size ?? 10;
    if (y < MARGIN + 40) {
      page = doc.addPage([A4.w, A4.h]);
      decorate(page, font);
      y = A4.h - MARGIN;
    }
    page.drawText(text, { x: MARGIN, y, size, font: opts.bold ? bold : font, color: rgb(0.1, 0.1, 0.1) });
    y -= size + (opts.gap ?? 4);
  };

  // Kop
  line(INSTITUSI, { size: 13, bold: true, gap: 2 });
  line('Transkrip Akademik (contoh prototipe)', { size: 10, gap: 10 });

  // Identitas
  line('IDENTITAS', { size: 9, bold: true, gap: 6 });
  line(`Nama            : ${attrs.nama ?? '-'}`);
  line(`NIM             : ${attrs.nim ?? '-'}`);
  line(`Program Studi   : ${attrs.prodi ?? '-'}`);
  line(`Tanggal Lulus   : ${attrs.tanggalLulus ?? '-'}`);
  line(`Nomor Transkrip : ${attrs.nomor ?? '-'}`, { gap: 10 });

  // Ringkasan
  line(
    `IPK: ${attrs.ipk ?? '-'}   Total SKS: ${attrs.totalSks ?? '-'}   Mata kuliah: ${courses.length}   Predikat: ${attrs.predikat ?? '-'}`,
    { size: 10, bold: true, gap: 10 },
  );

  // Nilai per semester
  line('DAFTAR NILAI', { size: 9, bold: true, gap: 6 });
  let lastSem = -1;
  for (const c of courses) {
    if (c.semester !== lastSem) {
      lastSem = c.semester;
      line(`Semester ${c.semester}`, { size: 9, bold: true, gap: 3 });
    }
    line(`  ${c.kode}  ${c.nama}`.slice(0, 72).padEnd(74) + `${c.sks} SKS   ${c.nilai}`, { size: 9, gap: 2 });
  }

  // QR kanan bawah (URL mode resmi: /t/<nomor>#<kode>; fragment tak terkirim ke server)
  const url = `${webBase.replace(/\/$/, '')}/t/${attrs.nomor}#${normalizeKode(kode)}`;
  const qrDataUrl = await QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 2, width: 300 });
  const qrPng = await doc.embedPng(qrDataUrl);
  const qrSize = 90; // ~3,2 cm
  const qx = A4.w - MARGIN - qrSize;
  const qy = MARGIN + 36;
  // latar putih (zona tenang) di sekeliling QR
  page.drawRectangle({ x: qx - 6, y: qy - 6, width: qrSize + 12, height: qrSize + 12, color: rgb(1, 1, 1) });
  page.drawImage(qrPng, { x: qx, y: qy, width: qrSize, height: qrSize });
  page.drawText('Pindai untuk memverifikasi keaslian', { x: qx - 4, y: qy - 14, size: 7, font, color: rgb(0.1, 0.1, 0.1) });
  page.drawText(`${attrs.nomor ?? ''}`, { x: qx - 4, y: qy - 24, size: 7, font: bold, color: rgb(0.1, 0.1, 0.1) });
  page.drawText(`Kode: ${kode}`, { x: qx - 4, y: qy - 34, size: 7, font, color: rgb(0.1, 0.1, 0.1) });

  return doc.save();
}

export async function runPdf(flags: Flags): Promise<void> {
  const batchDir = requireString(flags, 'batch');
  const outDir = requireString(flags, 'out');
  const webBase =
    (typeof flags.web === 'string' ? flags.web : undefined) ??
    process.env.WEB_BASE_URL ??
    'http://localhost:5173';

  const codes = readCodes(batchDir);
  const credDir = join(batchDir, 'credentials');
  const files = readdirSync(credDir).filter((f) => f.endsWith('.json'));
  mkdirSync(outDir, { recursive: true });

  let n = 0;
  for (const f of files) {
    const cred = credentialSchema.parse(JSON.parse(readFileSync(join(credDir, f), 'utf8')));
    const nomorLeaf = cred.leaves.find((l) => l.key === 'attr:nomor');
    if (!nomorLeaf) throw new Error(`kredensial ${f} tidak memuat attr:nomor (terbitkan ulang dengan F8a).`);
    const nomor = JSON.parse(nomorLeaf.value) as string;
    const kode = codes.get(nomor);
    if (!kode) throw new Error(`kode untuk nomor ${nomor} tidak ada di codes.csv.`);
    const bytes = await makePdf(cred, kode, webBase);
    writeFileSync(join(outDir, `${f.replace(/\.json$/, '')}.pdf`), bytes);
    n++;
  }
  console.log(`pdf: ${n} transkrip contoh (QR -> ${webBase}/t/<nomor>) -> ${outDir}`);
}
