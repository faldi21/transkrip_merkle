import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

// QR dari teks (URL). Tingkat koreksi galat M (PRD 7.5). Dibuat di browser.
export function Qr({ text, size = 220 }: { text: string; size?: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let alive = true;
    void QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: size })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(''));
    return () => {
      alive = false;
    };
  }, [text, size]);
  return src ? (
    <img src={src} alt="Kode QR presentasi" width={size} height={size} style={{ borderRadius: 8 }} />
  ) : null;
}
