import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  Printer,
  XCircle,
} from 'lucide-react';
import { asCourse, formatTanggal, gradeChipClass, scalarText, type CourseValue } from '../lib/display';

export type Verdict = 'asli' | 'tidaksah' | 'takpasti' | 'notfound';

interface Disclosed {
  key: string;
  value: unknown;
}

export function parseDisclosed(disclosed: Disclosed[]): {
  attrs: Record<string, unknown>;
  courses: CourseValue[];
} {
  const attrs: Record<string, unknown> = {};
  const courses: CourseValue[] = [];
  for (const d of disclosed) {
    const c = asCourse(d.value);
    if (c) courses.push(c);
    else attrs[d.key] = d.value;
  }
  courses.sort((a, b) => a.semester - b.semester || a.kode.localeCompare(b.kode));
  return { attrs, courses };
}

// --- Banner status besar (PRD 7.2/7.3): ikon + teks + warna (aman buta warna) ---
export function StatusBanner({
  verdict,
  issuer,
  anchoredAt,
}: {
  verdict: Verdict;
  issuer?: string;
  anchoredAt?: string | null;
}) {
  if (verdict === 'asli') {
    return (
      <div className="print-plain rounded-[16px] bg-success-bg p-5 flex items-start gap-3">
        <CheckCircle2 className="text-success shrink-0" size={40} aria-hidden />
        <div>
          <h2 className="text-success text-2xl font-extrabold">TRANSKRIP ASLI</h2>
          {issuer && (
            <p className="text-ink/80 text-sm mt-1">
              Diterbitkan oleh {issuer}
              {anchoredAt ? ` · dicatat ${formatTanggal(anchoredAt)}` : ''}
            </p>
          )}
        </div>
      </div>
    );
  }
  if (verdict === 'takpasti') {
    return (
      <div className="rounded-[16px] bg-warning-bg p-5 flex items-start gap-3">
        <HelpCircle className="text-warning shrink-0" size={40} aria-hidden />
        <div>
          <h2 className="text-warning text-2xl font-extrabold">BELUM DAPAT DIPASTIKAN</h2>
          <p className="text-ink/80 text-sm mt-1">
            Kami belum bisa menghubungi server kampus atau jaringan blockchain. Ini bukan berarti
            dokumen palsu. Coba lagi beberapa saat lagi.
          </p>
        </div>
      </div>
    );
  }
  if (verdict === 'notfound') {
    return (
      <div className="rounded-[16px] bg-surface border border-black/10 p-5 flex items-start gap-3">
        <HelpCircle className="text-muted shrink-0" size={40} aria-hidden />
        <div>
          <h2 className="text-ink text-xl font-bold">Tidak ditemukan</h2>
          <p className="text-muted text-sm mt-1">
            Nomor atau kode verifikasi tidak ditemukan. Periksa kembali, atau pindai ulang QR.
          </p>
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-[16px] bg-danger-bg p-5 flex items-start gap-3">
      <XCircle className="text-danger shrink-0" size={40} aria-hidden />
      <div>
        <h2 className="text-danger text-2xl font-extrabold">TRANSKRIP TIDAK SAH</h2>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 border-b border-black/5 last:border-0">
      <span className="text-muted text-sm">{label}</span>
      <span className="text-ink text-sm font-medium text-right">{value}</span>
    </div>
  );
}

export function IdentityCard({ attrs }: { attrs: Record<string, unknown> }) {
  const g = (k: string) => (attrs[k] !== undefined ? scalarText(attrs[k]) : '—');
  return (
    <section className="print-plain rounded-[16px] bg-surface p-5 shadow-sm">
      <h3 className="text-sm font-bold text-muted uppercase tracking-wide mb-2">Identitas</h3>
      <Field label="Nama" value={g('attr:nama')} />
      <Field label="NIM" value={g('attr:nim')} />
      <Field label="Program studi" value={g('attr:prodi')} />
      <Field label="Tanggal lulus" value={formatTanggal(scalarText(attrs['attr:tanggalLulus']))} />
      <Field label="Nomor transkrip" value={g('attr:nomor')} />
    </section>
  );
}

function SummaryCard({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="print-plain rounded-[16px] bg-surface p-4 shadow-sm text-center">
      <div className={`text-2xl font-extrabold font-display ${muted ? 'text-muted' : 'text-primary'}`}>
        {value}
      </div>
      <div className="text-xs text-muted mt-1">{label}</div>
    </div>
  );
}

export function SummaryCards({
  attrs,
  courseCount,
}: {
  attrs: Record<string, unknown>;
  courseCount: number;
}) {
  const has = (k: string) => attrs[k] !== undefined;
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <SummaryCard label="IPK" value={has('attr:ipk') ? scalarText(attrs['attr:ipk']) : 'Tidak dibagikan'} muted={!has('attr:ipk')} />
      <SummaryCard label="Total SKS" value={has('attr:totalSks') ? scalarText(attrs['attr:totalSks']) : 'Tidak dibagikan'} muted={!has('attr:totalSks')} />
      <SummaryCard label="Mata kuliah" value={courseCount > 0 ? String(courseCount) : 'Tidak dibagikan'} muted={courseCount === 0} />
      <SummaryCard label="Predikat" value={has('attr:predikat') ? scalarText(attrs['attr:predikat']) : 'Tidak dibagikan'} muted={!has('attr:predikat')} />
    </div>
  );
}

export function SemesterAccordion({ courses }: { courses: CourseValue[] }) {
  const semesters = [...new Set(courses.map((c) => c.semester))].sort((a, b) => a - b);
  const [open, setOpen] = useState<Set<number>>(new Set(semesters.slice(0, 1)));
  const [allOpen, setAllOpen] = useState(false);

  const isOpen = (s: number) => allOpen || open.has(s);
  const toggle = (s: number) =>
    setOpen((p) => {
      const n = new Set(p);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      return n;
    });

  if (courses.length === 0) return null;
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-bold text-muted uppercase tracking-wide">Daftar nilai</h3>
        <button
          type="button"
          className="no-print text-sm text-primary font-medium"
          onClick={() => setAllOpen((v) => !v)}
        >
          {allOpen ? 'Tutup semua' : 'Buka semua'}
        </button>
      </div>
      {semesters.map((s) => {
        const list = courses.filter((c) => c.semester === s);
        const sks = list.reduce((a, c) => a + c.sks, 0);
        return (
          <div key={s} className="rounded-[12px] bg-surface shadow-sm mb-2 overflow-hidden print-plain">
            <button
              type="button"
              className="w-full flex items-center justify-between p-3 text-left"
              onClick={() => toggle(s)}
              aria-expanded={isOpen(s)}
            >
              <span className="font-semibold text-ink">
                Semester {s} <span className="text-muted font-normal text-sm">· {list.length} MK · {sks} SKS</span>
              </span>
              <ChevronDown size={18} className={`text-muted transition-transform ${isOpen(s) ? 'rotate-180' : ''}`} aria-hidden />
            </button>
            {isOpen(s) && (
              <div className="px-3 pb-3">
                {list.map((c) => (
                  <div key={c.kode} className="flex items-center gap-3 py-1.5 border-t border-black/5 text-sm">
                    <span className="text-muted w-14 shrink-0">{c.kode}</span>
                    <span className="flex-1 text-ink">{c.nama}</span>
                    <span className="text-muted w-10 text-right">{c.sks} sks</span>
                    <span className={gradeChipClass(c.nilai)}>{c.nilai}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

// Detail teknis — tertutup bawaan, hanya untuk ahli (PRD 7.1/7.3).
export function TechnicalDetails({
  transcriptRoot,
  batchRoot,
  registry,
  txHash,
}: {
  transcriptRoot?: string;
  batchRoot?: string;
  registry?: string;
  txHash?: string | null;
}) {
  return (
    <details className="no-print rounded-[12px] bg-surface shadow-sm p-4 text-sm">
      <summary className="cursor-pointer text-muted font-medium">Detail teknis (untuk ahli)</summary>
      <dl className="mt-3 space-y-2 font-mono text-xs break-all">
        <div><dt className="text-muted">Akar transkrip</dt><dd>{transcriptRoot ?? '-'}</dd></div>
        <div><dt className="text-muted">Akar batch</dt><dd>{batchRoot ?? '-'}</dd></div>
        <div><dt className="text-muted">Alamat kontrak</dt><dd>{registry ?? '-'}</dd></div>
        {txHash && (
          <div>
            <dt className="text-muted">Transaksi</dt>
            <dd>
              <a className="text-primary underline" href={`https://sepolia.basescan.org/tx/${txHash}`} target="_blank" rel="noreferrer">
                Lihat di Basescan ↗
              </a>
            </dd>
          </div>
        )}
      </dl>
    </details>
  );
}

export function PrintButton() {
  return (
    <button
      type="button"
      className="no-print inline-flex items-center gap-2 rounded-[10px] border border-black/10 px-4 py-2 text-sm font-medium text-ink hover:border-primary"
      onClick={() => window.print()}
    >
      <Printer size={16} aria-hidden /> Cetak hasil verifikasi
    </button>
  );
}
