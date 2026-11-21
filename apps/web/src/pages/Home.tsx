import { useCallback, useState } from 'react';
import { GraduationCap, ScanLine, Search, ShieldCheck } from 'lucide-react';
import { useRouter } from '../router';
import { ManualForm, QrScanner } from '../components/scan';

export function Home() {
  const { navigate } = useRouter();
  const [mode, setMode] = useState<'none' | 'scan' | 'manual'>('none');

  // Hasil pindai QR = URL biasa (mis. .../t/<nomor>#<kode> atau .../p#<data>).
  // Buka path + fragment-nya pada origin ini.
  const onScan = useCallback(
    (text: string) => {
      try {
        const u = new URL(text, window.location.origin);
        navigate(u.pathname + u.search + u.hash);
      } catch {
        /* abaikan hasil non-URL */
      }
    },
    [navigate],
  );

  const goOfficial = (nomor: string, kode: string) =>
    navigate(`/t/${encodeURIComponent(nomor)}${kode ? `#${kode}` : ''}`);

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <header className="text-center pt-2">
        <div className="inline-flex items-center gap-2 text-primary font-display font-extrabold text-2xl">
          <ShieldCheck size={28} aria-hidden /> Verifikasi Transkrip Digital
        </div>
        <p className="text-muted text-sm mt-1">Prototipe penelitian — data sintetis</p>
      </header>

      {/* Kartu pemeriksa */}
      <section className="rounded-[16px] bg-surface shadow-sm p-5">
        <div className="flex items-center gap-2 mb-1">
          <Search className="text-primary" size={22} aria-hidden />
          <h2 className="text-lg font-bold">Saya ingin memeriksa transkrip</h2>
        </div>
        <p className="text-muted text-sm mb-3">Pindai QR atau masukkan nomor &amp; kode.</p>
        <div className="flex gap-2">
          <button
            type="button"
            className="flex-1 inline-flex items-center justify-center gap-2 rounded-[10px] bg-primary text-white font-semibold py-2.5"
            onClick={() => setMode(mode === 'scan' ? 'none' : 'scan')}
          >
            <ScanLine size={18} aria-hidden /> Pindai QR
          </button>
          <button
            type="button"
            className="flex-1 rounded-[10px] border border-black/15 font-semibold py-2.5 hover:border-primary"
            onClick={() => setMode(mode === 'manual' ? 'none' : 'manual')}
          >
            Masukkan manual
          </button>
        </div>
        {mode === 'scan' && (
          <div className="mt-3">
            <QrScanner onResult={onScan} />
          </div>
        )}
        {mode === 'manual' && <ManualForm onSubmit={goOfficial} />}
      </section>

      {/* Kartu mahasiswa */}
      <section className="rounded-[16px] bg-surface shadow-sm p-5">
        <div className="flex items-center gap-2 mb-1">
          <GraduationCap className="text-primary" size={22} aria-hidden />
          <h2 className="text-lg font-bold">Saya mahasiswa</h2>
        </div>
        <p className="text-muted text-sm mb-3">Bagikan sebagian transkrip saja.</p>
        <button
          type="button"
          className="w-full rounded-[10px] border border-black/15 font-semibold py-2.5 hover:border-primary"
          onClick={() => navigate('/holder')}
        >
          Buka transkrip saya
        </button>
      </section>

      <details className="rounded-[12px] bg-surface shadow-sm p-4 text-sm">
        <summary className="cursor-pointer text-muted font-medium">Cara kerja (3 langkah)</summary>
        <ol className="list-decimal ml-5 mt-2 space-y-1 text-ink/80">
          <li>Kampus menerbitkan transkrip dengan QR dan mencatat sidik digitalnya di blockchain.</li>
          <li>Anda memindai QR atau membuka tautan dari mahasiswa.</li>
          <li>Aplikasi mencocokkan isinya dengan catatan resmi — tanpa menghubungi kampus.</li>
        </ol>
      </details>

      <p className="text-center text-xs text-muted">
        Prototipe penelitian RisetMu · Base Sepolia (jaringan uji) · data sintetis
      </p>
    </div>
  );
}
