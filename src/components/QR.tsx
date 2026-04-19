import { useEffect, useRef } from 'react';
import QRCode from 'qrcode';

export function QR({ value, size = 224 }: { value: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    QRCode.toCanvas(ref.current, value, {
      width: size,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    }).catch(() => {
      /* ignore */
    });
  }, [value, size]);
  return <canvas ref={ref} style={{ width: size, height: size, borderRadius: 8 }} />;
}
