import { useI18n } from '../i18n/I18nContext';
import { useWallet } from '../hooks/useWallet';
import { formatBtc, formatSats, formatTime } from '../util/format';
import { EXPLORER_TX } from '../api/mempool';
import { IconRefresh, IconArrowDownLeft, IconArrowUpRight } from './icons';

export function Home() {
  const { t, lang } = useI18n();
  const { confirmedBalance, unconfirmedBalance, history, refresh, refreshing, lastError } = useWallet();

  return (
    <div className="home">
      <section className="hero">
        <div className="hero-top">
          <span className="hero-badge">{t.testnetBadge}</span>
          <button
            className="btn-icon hero-refresh"
            onClick={() => void refresh()}
            disabled={refreshing}
            aria-label={t.refresh}
          >
            <IconRefresh className={refreshing ? 'spin' : undefined} />
          </button>
        </div>
        <div className="hero-balance">
          <span className="hero-btc">{formatBtc(confirmedBalance)}</span>
          <span className="hero-unit">BTC</span>
        </div>
        <div className="hero-sats">{formatSats(confirmedBalance)} sat</div>
        {unconfirmedBalance !== 0n && (
          <div className="hero-pending">+ {formatBtc(unconfirmedBalance)} · {t.unconfirmed}</div>
        )}
      </section>

      {lastError && <div className="alert">{lastError}</div>}

      {history.length === 0 ? null : (
        <div className="tx-list">
          {history.map((h) => {
            const incoming = h.netSats >= 0n;
            const abs = incoming ? h.netSats : -h.netSats;
            return (
              <a key={h.txid} href={EXPLORER_TX(h.txid)} target="_blank" rel="noreferrer" className="tx-item">
                <span className={`tx-ico ${incoming ? 'tx-in' : 'tx-out'}`}>
                  {incoming ? <IconArrowDownLeft /> : <IconArrowUpRight />}
                </span>
                <div className="tx-mid">
                  <div className="tx-title">{incoming ? t.incoming : t.outgoing}</div>
                  <div className="tx-sub">{h.confirmed ? formatTime(h.blockTime, lang) : t.pending}</div>
                </div>
                <div className="tx-right">
                  <div className={`tx-amt ${incoming ? 'up' : ''}`}>
                    {incoming ? '+' : '−'}{formatBtc(abs)}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

