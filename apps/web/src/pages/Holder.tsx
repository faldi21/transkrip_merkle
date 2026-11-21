import { useMemo, useState } from 'react';
import { createPresentation, credentialSchema, type Credential } from 'core';
import { Lock } from 'lucide-react';
import { asCourse, downloadJson, gradeChipClass, timestampSlug, type CourseValue } from '../lib/display';
import { QR_MAX_LEN, shareLink } from '../lib/share';
import { Qr } from '../components/Qr';
import { StepIndicator } from '../components/steps';
import {
  IdentityCard,
  parseDisclosed,
  SemesterAccordion,
  SummaryCards,
} from '../components/transcript';

const STEP_LABELS = ['Unggah', 'Pilih', 'Pratinjau', 'Bagikan'];

export function Holder() {
  const [cred, setCred] = useState<Credential | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);

  async function onFile(file: File) {
    setError(null);
    try {
      const parsed = credentialSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success) {
        setError('Berkas bukan kredensial (tcred/1) yang valid.');
        setCred(null);
        return;
      }
      setCred(parsed.data);
      setSelected(new Set());
    } catch {
      setError('Berkas tidak dapat dibaca sebagai JSON.');
      setCred(null);
    }
  }

  const { attrs, courses, semesters } = useMemo(() => {
    if (!cred) return { attrs: [], courses: [], semesters: [] as number[] };
    const attrs = cred.leaves.filter((l) => l.key.startsWith('attr:'));
    const courses = cred.leaves
      .filter((l) => l.key.startsWith('course:'))
      .map((l) => ({ key: l.key, c: asCourse(JSON.parse(l.value))! }))
      .sort((a, b) => a.c.semester - b.c.semester || a.key.localeCompare(b.key));
    const semesters = [...new Set(courses.map((x) => x.c.semester))].sort((a, b) => a - b);
    return { attrs, courses, semesters };
  }, [cred]);

  const toggle = (k: string) =>
    setSelected((p) => {
      const n = new Set(p);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const setKeys = (keys: string[]) => setSelected(new Set(keys));
  const addSemester = (sem: number) =>
    setSelected((p) => {
      const n = new Set(p);
      for (const x of courses) if (x.c.semester === sem) n.add(x.key);
      return n;
    });

  const has = (k: string) => cred?.leaves.some((l) => l.key === k) ?? false;
  const attrKeysExisting = (ks: string[]) => ks.filter(has);

  const share = useMemo(() => {
    if (!cred || selected.size === 0) return null;
    const pres = createPresentation(cred, [...selected]);
    return { pres, link: shareLink(window.location.origin, pres) };
  }, [cred, selected]);

  const disclosed = useMemo(() => {
    if (!cred) return [];
    return [...selected].map((k) => {
      const leaf = cred.leaves.find((l) => l.key === k)!;
      return { key: k, value: JSON.parse(leaf.value) as unknown };
    });
  }, [cred, selected]);

  const total = cred?.leaves.length ?? 0;
  const chosen = selected.size;
  const current = !cred ? 1 : chosen === 0 ? 2 : 3;

  async function copyLink() {
    if (!share) return;
    try {
      await navigator.clipboard.writeText(share.link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  const preview = cred ? parseDisclosed(disclosed) : { attrs: {}, courses: [] as CourseValue[] };

  return (
    <div className="max-w-2xl mx-auto">
      <StepIndicator current={current} labels={STEP_LABELS} />
      <h1 className="text-xl font-bold mb-3">Bagikan sebagian transkrip</h1>

      {/* Langkah 1 */}
      <section className="rounded-[16px] bg-surface shadow-sm p-5 mb-4">
        <h2 className="font-semibold mb-2">Langkah 1 · Unggah file transkrip digital Anda</h2>
        <p className="text-muted text-sm mb-3">Dibaca di peramban ini, tidak dikirim ke mana pun.</p>
        <label className="flex items-center gap-3 p-3 border border-dashed border-black/20 rounded-[10px] cursor-pointer">
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onFile(f);
            }}
          />
        </label>
        {error && <p className="text-danger text-sm mt-2">{error}</p>}
      </section>

      {cred && (
        <>
          {/* Langkah 2 */}
          <section className="rounded-[16px] bg-surface shadow-sm p-5 mb-4">
            <h2 className="font-semibold mb-3">Langkah 2 · Pilih yang ingin dibagikan</h2>
            <div className="flex flex-wrap gap-2 mb-4">
              <TemplateBtn label="Hanya IPK" onClick={() => setKeys(attrKeysExisting(['attr:ipk']))} />
              <TemplateBtn
                label="Identitas + IPK"
                onClick={() => setKeys(attrKeysExisting(['attr:nama', 'attr:nim', 'attr:prodi', 'attr:ipk']))}
              />
              {semesters.length > 0 && (
                <select
                  className="rounded-[10px] border border-black/15 px-2 py-1.5 text-sm"
                  defaultValue=""
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v) addSemester(v);
                    e.target.value = '';
                  }}
                >
                  <option value="" disabled>Nilai satu semester…</option>
                  {semesters.map((s) => (
                    <option key={s} value={s}>Semester {s}</option>
                  ))}
                </select>
              )}
              <TemplateBtn label="Kosongkan" onClick={() => setKeys([])} />
            </div>

            <h3 className="text-xs font-bold text-muted uppercase mb-1">Atribut</h3>
            <div className="grid sm:grid-cols-2 gap-1 mb-4">
              {attrs.map((l) => (
                <label key={l.key} className="flex items-center gap-2 text-sm py-1">
                  <input type="checkbox" checked={selected.has(l.key)} onChange={() => toggle(l.key)} />
                  <span>{labelFor(l.key)}</span>
                </label>
              ))}
            </div>

            {semesters.map((s) => (
              <div key={s} className="mb-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-muted uppercase">Semester {s}</h3>
                  <button type="button" className="text-xs text-primary" onClick={() => addSemester(s)}>
                    pilih semua
                  </button>
                </div>
                {courses.filter((x) => x.c.semester === s).map(({ key, c }) => (
                  <label key={key} className="flex items-center gap-2 text-sm py-1">
                    <input type="checkbox" checked={selected.has(key)} onChange={() => toggle(key)} />
                    <span className="text-muted w-14">{c.kode}</span>
                    <span className="flex-1">{c.nama}</span>
                    <span className={gradeChipClass(c.nilai)}>{c.nilai}</span>
                  </label>
                ))}
              </div>
            ))}

            <div className="flex items-center gap-2 text-sm mt-2">
              <Lock size={16} className="text-primary" aria-hidden />
              <span>
                <strong>{chosen}</strong> dibagikan · <strong>{total - chosen}</strong> tetap tersembunyi
              </span>
            </div>
          </section>

          {chosen > 0 && (
            <>
              {/* Langkah 3 */}
              <section className="rounded-[16px] bg-bg border border-black/5 p-4 mb-4">
                <h2 className="font-semibold mb-1">Langkah 3 · Pratinjau</h2>
                <p className="text-muted text-sm mb-3">Yang akan dilihat pemeriksa:</p>
                <div className="space-y-3">
                  <IdentityCard attrs={preview.attrs} />
                  <SummaryCards attrs={preview.attrs} courseCount={preview.courses.length} />
                  <SemesterAccordion courses={preview.courses} />
                </div>
              </section>

              {/* Langkah 4 */}
              <section className="rounded-[16px] bg-surface shadow-sm p-5 mb-8">
                <h2 className="font-semibold mb-3">Langkah 4 · Bagikan</h2>
                <div className="flex flex-wrap gap-2 mb-3">
                  <button type="button" className="rounded-[10px] bg-primary text-white font-semibold px-4 py-2 text-sm" onClick={copyLink}>
                    {copied ? 'Tersalin ✓' : 'Salin tautan'}
                  </button>
                  <button type="button" className="rounded-[10px] border border-black/15 font-semibold px-4 py-2 text-sm" onClick={() => setShowQr((v) => !v)}>
                    {showQr ? 'Sembunyikan QR' : 'Tampilkan QR'}
                  </button>
                  <button
                    type="button"
                    className="rounded-[10px] border border-black/15 font-semibold px-4 py-2 text-sm"
                    onClick={() => share && downloadJson(share.pres, `presentasi-${timestampSlug()}.json`)}
                  >
                    Unduh file
                  </button>
                </div>
                <input className="w-full rounded-[10px] border border-black/15 p-2.5 text-xs font-mono" readOnly value={share?.link ?? ''} />
                {showQr &&
                  (share && share.link.length <= QR_MAX_LEN ? (
                    <div className="mt-3 inline-flex flex-col items-center gap-2 bg-white p-4 rounded-[12px] border border-black/10">
                      <Qr text={share.link} />
                      <span className="text-muted text-xs">Pindai untuk membuka presentasi.</span>
                    </div>
                  ) : (
                    <p className="mt-3 rounded-[10px] bg-warning-bg text-warning p-3 text-sm">
                      Terlalu banyak baris untuk QR. Gunakan tautan atau unduh file.
                    </p>
                  ))}
              </section>
            </>
          )}
        </>
      )}
    </div>
  );
}

function TemplateBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="rounded-full border border-black/15 px-3 py-1.5 text-sm hover:border-primary" onClick={onClick}>
      {label}
    </button>
  );
}

function labelFor(key: string): string {
  const map: Record<string, string> = {
    'attr:nim': 'NIM',
    'attr:nama': 'Nama',
    'attr:prodi': 'Program Studi',
    'attr:ipk': 'IPK',
    'attr:totalSks': 'Total SKS',
    'attr:tanggalLulus': 'Tanggal Lulus',
    'attr:nomor': 'Nomor Transkrip',
    'attr:predikat': 'Predikat',
  };
  return map[key] ?? key;
}
