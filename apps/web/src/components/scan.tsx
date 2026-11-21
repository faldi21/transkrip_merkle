import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeScannerState } from 'html5-qrcode';

// Pemindai QR via kamera (PRD 7.3). QR berisi URL biasa; hasil diteruskan ke onResult.
//
// Catatan implementasi: React StrictMode (dev) menjalankan efek dua kali (pasang→bersihkan→
// pasang). Agar video tidak dobel, tiap efek membuat div anak TERPISAH (id acak) sebagai wadah
// html5-qrcode, lalu membereskan instance-nya sendiri — termasuk bila start() baru selesai
// setelah komponen dibersihkan.
export function QrScanner({ onResult }: { onResult: (text: string) => void }) {
  const [error, setError] = useState('');
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const inner = document.createElement('div');
    inner.id = `qr-${Math.random().toString(36).slice(2)}`;
    host.appendChild(inner);

    const scanner = new Html5Qrcode(inner.id);
    let cancelled = false;

    const stopAndRemove = () => {
      scanner
        .stop()
        .then(() => scanner.clear())
        .catch(() => {})
        .finally(() => inner.remove());
    };

    scanner
      .start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 }, (text) => onResult(text), () => {})
      .then(() => {
        // Sudah dibersihkan sebelum kamera siap -> hentikan instance ini.
        if (cancelled) stopAndRemove();
      })
      .catch(() => {
        setError('Tidak bisa membuka kamera. Gunakan "Masukkan manual".');
        inner.remove();
      });

    return () => {
      cancelled = true;
      // Jika sudah memindai, hentikan sekarang; jika belum, .then(cancelled) yang membereskan.
      try {
        if (scanner.getState() === Html5QrcodeScannerState.SCANNING) stopAndRemove();
      } catch {
        inner.remove();
      }
    };
  }, [onResult]);

  return (
    <div>
      <div ref={hostRef} className="w-full max-w-xs mx-auto rounded-[12px] overflow-hidden" />
      {error && <p className="text-danger text-sm mt-2">{error}</p>}
    </div>
  );
}

export function ManualForm({ onSubmit }: { onSubmit: (nomor: string, kode: string) => void }) {
  const [nomor, setNomor] = useState('');
  const [kode, setKode] = useState('');
  return (
    <form
      className="space-y-2 mt-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (nomor.trim()) onSubmit(nomor.trim(), kode.trim());
      }}
    >
      <input
        className="w-full rounded-[10px] border border-black/15 p-2.5 text-sm font-mono"
        placeholder="Nomor transkrip (UMKT-2027-1-000123)"
        value={nomor}
        onChange={(e) => setNomor(e.target.value)}
      />
      <input
        className="w-full rounded-[10px] border border-black/15 p-2.5 text-sm font-mono"
        placeholder="Kode verifikasi (7KQ2-M9XD-4TRB-HC1W)"
        value={kode}
        onChange={(e) => setKode(e.target.value)}
      />
      <button type="submit" className="w-full rounded-[10px] bg-primary text-white font-semibold py-2.5 text-sm">
        Verifikasi
      </button>
    </form>
  );
}
