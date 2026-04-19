import { useI18n } from '../i18n/I18nContext';
import { useWallet } from '../hooks/useWallet';
import { useCopy } from '../hooks/useCopy';
import { QR } from './QR';
import { IconCopy } from './icons';

export function Receive() {
  const { t } = useI18n();
  const { currentReceive } = useWallet();
  const { copied, copy } = useCopy();
  if (!currentReceive) return null;

  return (
    <div className="stack">
      <div className="receive-card" onClick={() => void copy(currentReceive.address)}>
        <QR value={currentReceive.address} size={240} />
        <div className="addr-display mono">{currentReceive.address}</div>
        <div className="copy-hint">
          <IconCopy size={14} />
          <span>{copied ? t.copied : t.copyAddress}</span>
        </div>
      </div>

      <a
        className="faucet-btn"
        href={`https://mempool.space/testnet4/faucet`}
        target="_blank"
        rel="noreferrer"
      >
        {t.getFree}
      </a>
    </div>
  );
}
