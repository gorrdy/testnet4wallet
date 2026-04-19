import { useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';
import { useI18n } from '../i18n/I18nContext';
import { parseScanPayload } from '../util/format';
import { isValidAddress } from '../wallet/send';

interface Props {
  onDetect: (payload: { address: string; amountSats?: bigint }) => void;
}

export function Scanner({ onDetect }: Props) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const scannerRef = useRef<QrScanner | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    QrScanner.hasCamera().then((has) => {
      if (!has) {
        setError(t.scanUnsupported);
        return;
      }
      const s = new QrScanner(
        video,
        (result) => {
          const parsed = parseScanPayload(result.data);
          if (!parsed || !isValidAddress(parsed.address)) {
            setHint(t.scanInvalid);
            return;
          }
          s.stop();
          onDetect(parsed);
        },
        {
          highlightScanRegion: true,
          highlightCodeOutline: true,
          preferredCamera: 'environment',
          maxScansPerSecond: 5,
        },
      );
      scannerRef.current = s;
      s.start().catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        if (/denied|NotAllowed/i.test(msg)) setError(t.scanPermDenied);
        else setError(msg);
      });
    });

    return () => {
      scannerRef.current?.stop();
      scannerRef.current?.destroy();
      scannerRef.current = null;
    };
  }, [t, onDetect]);

  if (error) return <div className="scan-error">{error}</div>;

  return (
    <div className="stack">
      <div className="scan-video-wrap">
        <video ref={videoRef} className="scan-video" muted playsInline />
        <div className="scan-frame" />
      </div>
      <p className="muted small center">{t.scanHint}</p>
      {hint && <p className="err small center">{hint}</p>}
    </div>
  );
}
