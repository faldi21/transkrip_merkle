import { useMemo, useState } from 'react';
import { createPresentation, credentialSchema, type Credential } from 'core';
import {
  asCourse,
  downloadJson,
  isCourseKey,
  keyLabel,
  scalarText,
  timestampSlug,
} from '../lib/display';
import { QR_MAX_LEN, shareLink } from '../lib/share';
import { Qr } from '../components/Qr';

interface Loaded {
  cred: Credential;
  fileName: string;
}

export function Holder() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  async function onFile(file: File) {
    setError(null);
    try {
      const raw: unknown = JSON.parse(await file.text());
      const parsed = credentialSchema.safeParse(raw);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const where = issue?.path.length ? ` (${issue.path.join('.')})` : '';
        setError(`Berkas bukan kredensial tcred/1 yang valid: ${issue?.message ?? ''}${where}`);
        setLoaded(null);
        return;
      }
      setLoaded({ cred: parsed.data, fileName: file.name });
      setSelected(new Set());
    } catch {
      setError('Berkas tidak dapat dibaca sebagai JSON.');
      setLoaded(null);
    }
  }

  const cred = loaded?.cred ?? null;

  // Pisahkan atribut dan mata kuliah; mata kuliah diurutkan per semester lalu kode.
  const { attrs, courses, semesters } = useMemo(() => {
    if (!cred) return { attrs: [], courses: [], semesters: [] as number[] };
    const attrs = cred.leaves.filter((l) => !isCourseKey(l.key));
    const courses = cred.leaves
      .filter((l) => isCourseKey(l.key))
      .map((l) => ({ leaf: l, course: asCourse(JSON.parse(l.value)) }))
      .sort((a, b) => {
        const sa = a.course?.semester ?? 0;
        const sb = b.course?.semester ?? 0;
        return sa - sb || a.leaf.key.localeCompare(b.leaf.key);
      });
    const semesters = [...new Set(courses.map((c) => c.course?.semester ?? 0))].sort(
      (a, b) => a - b,
    );
    return { attrs, courses, semesters };
  }, [cred]);

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function setKeys(keys: string[]) {
    setSelected(new Set(keys));
  }

  function addSemester(sem: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const c of courses) {
        if (c.course?.semester === sem) next.add(c.leaf.key);
      }
      return next;
    });
  }

  // Presentasi + tautan berbagi (F8b). Fragment '#' tak pernah dikirim ke server.
  const share = useMemo(() => {
    if (!cred || selected.size === 0) return null;
    const pres = createPresentation(cred, [...selected]);
    const link = shareLink(window.location.origin, pres);
    return { pres, link };
  }, [cred, selected]);

  const [copied, setCopied] = useState(false);
  const [showQr, setShowQr] = useState(false);

  function download() {
    if (!share) return;
    downloadJson(share.pres, `presentasi-${timestampSlug()}.json`);
  }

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

  const total = cred?.leaves.length ?? 0;
  const chosen = selected.size;
  const hidden = total - chosen;

  return (
    <section className="page">
      <h2>Buat Presentasi</h2>
      <p className="lead">
        Unggah berkas kredensial Anda (tcred/1). Berkas dibaca sepenuhnya di peramban ini dan{' '}
        <strong>tidak dikirim ke mana pun</strong>. Pilih baris yang ingin dibuka, lalu unduh
        presentasi untuk diberikan kepada pemeriksa.
      </p>

      <label className="file-drop">
        <input
          type="file"
          accept="application/json,.json"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFile(f);
          }}
        />
        <span>{loaded ? `Berkas: ${loaded.fileName}` : 'Pilih berkas kredensial…'}</span>
      </label>

      {error && <p className="alert error">{error}</p>}

      {cred && (
        <>
          <div className="meta-card">
            <div>
              <span className="muted">Penerbit</span>
              <strong>{cred.issuer.name}</strong>
            </div>
            <div>
              <span className="muted">Batch</span>
              <strong>{cred.batch.batchId}</strong>
            </div>
            <div>
              <span className="muted">Baris total</span>
              <strong>{total}</strong>
            </div>
          </div>

          <div className="toolbar">
            <button type="button" onClick={() => setKeys(['attr:ipk'])}>
              Pilih IPK saja
            </button>
            <button type="button" onClick={() => setKeys(attrs.map((a) => a.key))}>
              Pilih semua atribut
            </button>
            <button type="button" onClick={() => setKeys(cred.leaves.map((l) => l.key))}>
              Pilih semua
            </button>
            <button type="button" onClick={() => setKeys([])}>
              Kosongkan
            </button>
            {semesters.length > 0 && (
              <label className="sem-select">
                Tambah semua MK semester
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v) addSemester(v);
                    e.target.value = '';
                  }}
                >
                  <option value="" disabled>
                    pilih…
                  </option>
                  {semesters.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="preview-bar" role="status">
            <span className="pill open">Dibuka: {chosen}</span>
            <span className="pill hidden">Tetap tersembunyi: {hidden}</span>
          </div>

          <h3>Atribut</h3>
          <table className="data-table">
            <thead>
              <tr>
                <th className="col-check">Buka</th>
                <th>Atribut</th>
                <th>Nilai</th>
              </tr>
            </thead>
            <tbody>
              {attrs.map((l) => (
                <tr key={l.key} className={selected.has(l.key) ? 'row-selected' : undefined}>
                  <td className="col-check">
                    <input
                      type="checkbox"
                      checked={selected.has(l.key)}
                      onChange={() => toggle(l.key)}
                      aria-label={`Buka ${keyLabel(l.key)}`}
                    />
                  </td>
                  <td>{keyLabel(l.key)}</td>
                  <td>{scalarText(JSON.parse(l.value))}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>Mata Kuliah</h3>
          <table className="data-table">
            <thead>
              <tr>
                <th className="col-check">Buka</th>
                <th>Kode</th>
                <th>Nama</th>
                <th className="num">SKS</th>
                <th className="num">Smt</th>
                <th>Nilai</th>
              </tr>
            </thead>
            <tbody>
              {courses.map(({ leaf, course }) => (
                <tr key={leaf.key} className={selected.has(leaf.key) ? 'row-selected' : undefined}>
                  <td className="col-check">
                    <input
                      type="checkbox"
                      checked={selected.has(leaf.key)}
                      onChange={() => toggle(leaf.key)}
                      aria-label={`Buka ${course?.kode ?? leaf.key}`}
                    />
                  </td>
                  <td>{course?.kode}</td>
                  <td>{course?.nama}</td>
                  <td className="num">{course?.sks}</td>
                  <td className="num">{course?.semester}</td>
                  <td>{course?.nilai}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3>Bagikan</h3>
          {chosen === 0 ? (
            <p className="muted">Pilih minimal satu baris untuk membuat tautan.</p>
          ) : (
            <div className="share">
              <div className="actions">
                <button type="button" className="primary" onClick={copyLink}>
                  {copied ? 'Tersalin ✓' : 'Salin tautan'}
                </button>
                <button type="button" onClick={() => setShowQr((v) => !v)}>
                  {showQr ? 'Sembunyikan QR' : 'Tampilkan QR'}
                </button>
                <button type="button" onClick={download}>
                  Unduh file ({chosen} baris)
                </button>
              </div>

              <input className="share-link" type="text" readOnly value={share?.link ?? ''} />

              {showQr &&
                (share && share.link.length <= QR_MAX_LEN ? (
                  <div className="qr-box">
                    <Qr text={share.link} />
                    <p className="muted small">Pindai untuk membuka presentasi.</p>
                  </div>
                ) : (
                  <p className="alert warn">
                    Terlalu banyak baris untuk QR. Gunakan tautan atau unduh file.
                  </p>
                ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
