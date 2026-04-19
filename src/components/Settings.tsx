import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { useWallet } from '../hooks/useWallet';
import { useCopy } from '../hooks/useCopy';
import { useSw } from '../hooks/useSw';
import { SeedGrid } from './SeedGrid';
import { IconChev } from './icons';

interface SettingsProps {
  onOpenLearn?: () => void;
}

export function Settings({ onOpenLearn }: SettingsProps) {
  const { t, lang, setLang } = useI18n();
  const { mnemonic, deleteWallet } = useWallet();
  const [showSeed, setShowSeed] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const { copied, copy } = useCopy();
  const { checkForUpdate, updateServiceWorker } = useSw();
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'checking' | 'available' | 'latest'>('idle');

  const runCheck = async () => {
    setUpdateStatus('checking');
    setUpdateStatus(await checkForUpdate());
  };

  return (
    <div className="stack settings">
      <div className="list">
        <div className="list-row">
          <span>{t.lang}</span>
          <div className="seg" role="group">
            <button className={lang === 'cs' ? 'on' : ''} onClick={() => setLang('cs')}>CS</button>
            <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
          </div>
        </div>
        <button className="list-row list-btn" onClick={() => setShowSeed(!showSeed)}>
          <span>{t.showMnemonic}</span>
          <span className="list-chev">{showSeed ? '−' : '+'}</span>
        </button>
        {showSeed && mnemonic && (
          <div className="list-extra">
            <SeedGrid words={mnemonic.split(' ')} />
            <button className="btn btn-ghost" onClick={() => void copy(mnemonic)}>
              {copied ? t.copied : t.copySeed}
            </button>
          </div>
        )}
        {onOpenLearn && (
          <button className="list-row list-btn" onClick={onOpenLearn}>
            <span>{t.tabLearn}</span>
            <span className="list-chev"><IconChev size={16} /></span>
          </button>
        )}
      </div>

      <div className="list">
        <button className="list-row list-btn" onClick={() => void runCheck()} disabled={updateStatus === 'checking'}>
          <span>{t.checkUpdates}</span>
          <span className="small muted">
            {updateStatus === 'checking' && t.checking}
            {updateStatus === 'latest' && '✓ ' + t.upToDate}
            {updateStatus === 'available' && t.updateAvailable}
          </span>
        </button>
        {updateStatus === 'available' && (
          <div className="list-extra">
            <button className="btn btn-primary" onClick={() => void updateServiceWorker(true)}>
              {t.update}
            </button>
          </div>
        )}
      </div>

      <div className="list">
        {!confirmReset ? (
          <button className="list-row list-btn danger" onClick={() => setConfirmReset(true)}>
            {t.resetBtn}
          </button>
        ) : (
          <div className="list-extra row">
            <button className="btn btn-ghost" onClick={() => setConfirmReset(false)}>{t.back}</button>
            <button className="btn btn-danger grow" onClick={() => { deleteWallet(); setConfirmReset(false); }}>
              {t.resetConfirm}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
