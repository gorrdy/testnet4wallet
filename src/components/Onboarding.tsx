import { useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { useWallet } from '../hooks/useWallet';
import { useCopy } from '../hooks/useCopy';
import { generateMnemonic, validateMnemonic } from '../wallet/wallet';
import { SeedGrid } from './SeedGrid';

type Step = 'choose' | 'new' | 'import';

export function Onboarding() {
  const { t } = useI18n();
  const { createWallet } = useWallet();
  const [step, setStep] = useState<Step>('choose');

  return (
    <div className="screen onboarding">
      <div className="hero-onboard">
        <h1>{t.welcome}</h1>
        <p className="tagline">{t.welcomeBody}</p>
        <div className="badge badge-testnet">{t.testnetBadge}</div>
      </div>

      {step === 'choose' && (
        <div className="card stack">
          <button className="btn btn-primary" onClick={() => setStep('new')}>
            {t.createNew}
          </button>
          <button className="btn btn-ghost" onClick={() => setStep('import')}>
            {t.importExisting}
          </button>
          <p className="warn small">⚠ {t.warning}</p>
        </div>
      )}

      {step === 'new' && <NewWallet onDone={(m) => createWallet(m)} onBack={() => setStep('choose')} />}
      {step === 'import' && <ImportWallet onDone={(m) => createWallet(m)} onBack={() => setStep('choose')} />}
    </div>
  );
}

function NewWallet({ onDone, onBack }: { onDone: (m: string) => void; onBack: () => void }) {
  const { t } = useI18n();
  const [mnemonic] = useState(() => generateMnemonic());
  const [revealed, setRevealed] = useState(false);
  const { copied, copy } = useCopy();

  return (
    <div className="card stack">
      <h2>{t.saveSeedTitle}</h2>
      <p className="muted">{t.saveSeedBody}</p>
      <SeedGrid words={mnemonic.split(' ')} hidden={!revealed} />
      <div className="row">
        <button className="btn btn-ghost" onClick={() => setRevealed(!revealed)}>
          {revealed ? t.hideSeed : t.revealSeed}
        </button>
        <button className="btn btn-ghost" onClick={() => void copy(mnemonic)}>
          {copied ? t.copied : t.copySeed}
        </button>
      </div>
      <div className="row">
        <button className="btn btn-ghost" onClick={onBack}>
          {t.back}
        </button>
        <button className="btn btn-primary grow" onClick={() => onDone(mnemonic)}>
          {t.seedContinue}
        </button>
      </div>
    </div>
  );
}

function ImportWallet({ onDone, onBack }: { onDone: (m: string) => void; onBack: () => void }) {
  const { t } = useI18n();
  const [value, setValue] = useState('');
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="card stack">
      <h2>{t.importExisting}</h2>
      <label className="muted">{t.mnemonicImportLabel}</label>
      <textarea
        className="input mono"
        rows={4}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setErr(null);
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
      />
      {err && <div className="err">{err}</div>}
      <div className="row">
        <button className="btn btn-ghost" onClick={onBack}>
          {t.back}
        </button>
        <button
          className="btn btn-primary grow"
          onClick={() => {
            if (validateMnemonic(value)) {
              onDone(value.trim().split(/\s+/).join(' '));
            } else {
              setErr(t.invalidMnemonic);
            }
          }}
        >
          {t.importBtn}
        </button>
      </div>
    </div>
  );
}
