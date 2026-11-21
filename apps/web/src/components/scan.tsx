import { useEffect, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

// Pemindai QR via kamera (PRD 7.3). QR berisi URL biasa; hasil diteruskan ke onResult.
export function QrScanner({ onResult }: { onResult: (text: string) => void }) {
  const [error, setError] = useState('');
  useEffect(() => {
    const id = 'qr-reader';
    const scanner = new Html5Qrcode(id);
    let started = false;
    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 220 },
        (text) => onResult(text),
        () => {},
      )
      .then(() => {
        started = true;
      })
      .catch(() => setError('Tidak bisa membuka kamera. Gunakan "Masukkan manual".'));
    return () => {
      if (started) scanner.stop().then(() => scanner.clear()).catch(() => {});
    };
  }, [onResult]);

  return (
    <div>
      <div id="qr-reader" className="w-full max-w-xs mx-auto rounded-[12px] overflow-hidden" />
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
