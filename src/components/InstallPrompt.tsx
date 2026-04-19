import { useEffect, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { IconPlus } from './icons';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'inev-install-dismissed';

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia('(display-mode: standalone)').matches) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const iOS = /iPad|iPhone|iPod/.test(ua);
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
  return iOS && safari;
}

export function InstallPrompt() {
  const { t } = useI18n();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; }
  });

  useEffect(() => {
    if (dismissed || isStandalone()) return;
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    if (isIosSafari()) setIosHint(true);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, [dismissed]);

  const close = () => {
    try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* private mode — just in-memory */ }
    setDismissed(true);
  };

  if (dismissed || isStandalone()) return null;

  if (deferred) {
    return (
      <div className="install-banner" role="dialog">
        <div className="install-text">
          <IconPlus size={16} />
          <span>{t.installTitle}</span>
        </div>
        <div className="install-actions">
          <button
            className="btn btn-primary sm"
            onClick={async () => {
              try {
                await deferred.prompt();
                await deferred.userChoice;
              } finally {
                setDeferred(null);
                close();
              }
            }}
          >
            {t.installBtn}
          </button>
          <button className="btn-close" onClick={close} aria-label={t.dismiss}>×</button>
        </div>
      </div>
    );
  }

  if (iosHint) {
    return (
      <div className="install-banner" role="dialog">
        <div className="install-text ios">
          <IconPlus size={16} />
          <span>{t.installIos}</span>
        </div>
        <button className="btn-close" onClick={close} aria-label={t.dismiss}>×</button>
      </div>
    );
  }

  return null;
}
