import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n/I18nContext';
import { useWallet } from '../hooks/useWallet';
import { BtcAmount } from './BtcAmount';
import { formatBtc, parseBtcToSats } from '../util/format';
import { isValidAddress, planTransaction } from '../wallet/send';
import { EXPLORER_TX } from '../api/mempool';
import { IconScan } from './icons';

export interface SendPrefill {
  address?: string;
  amountSats?: bigint;
}

type Stage = 'form' | 'review' | 'broadcasting' | 'done' | 'error';

interface Props {
  prefill?: SendPrefill | null;
  onClearPrefill?: () => void;
  onOpenScanner?: () => void;
}

export function Send({ prefill, onClearPrefill, onOpenScanner }: Props) {
  const { t } = useI18n();
  const { send, feeRates, utxos, confirmedBalance } = useWallet();
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [useMax, setUseMax] = useState(false);
  const [feePreset, setFeePreset] = useState<'fast' | 'medium' | 'slow'>('medium');
  const [stage, setStage] = useState<Stage>('form');
  const [resultTxid, setResultTxid] = useState<string | null>(null);
  const [resultFee, setResultFee] = useState<bigint | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!prefill) return;
    if (prefill.address) setTo(prefill.address);
    if (prefill.amountSats && prefill.amountSats > 0n) setAmount(formatBtc(prefill.amountSats));
    onClearPrefill?.();
  }, [prefill, onClearPrefill]);

  const feeRate = useMemo(() => {
    if (!feeRates) return 1;
    if (feePreset === 'fast') return Math.max(1, feeRates.fastestFee);
    if (feePreset === 'medium') return Math.max(1, feeRates.halfHourFee);
    return Math.max(1, feeRates.hourFee);
  }, [feePreset, feeRates]);

  const amountSats = useMemo(() => parseBtcToSats(amount), [amount]);

  // Live plan for the form stage — drives the "Remaining" preview.
  const livePlan = useMemo(() => {
    if (utxos.length === 0) return null;
    const target = useMax ? 0n : amountSats ?? 0n;
    if (!useMax && (amountSats === null || amountSats <= 0n)) return null;
    try {
      return planTransaction({ utxos, amountSats: target, feeRate, sendMax: useMax });
    } catch { return null; }
  }, [utxos, amountSats, feeRate, useMax]);

  // How much stays behind in the wallet after the tx is sent.
  const remaining = livePlan
    ? confirmedBalance - livePlan.sendAmount - livePlan.feeSats
    : null;

  const validationError = useMemo(() => {
    if (!to.trim()) return null;
    if (!isValidAddress(to)) return t.errInvalidAddr;
    if (utxos.length === 0) return t.errNoUtxos;
    if (useMax) return null;
    if (amount === '') return null;
    if (amountSats === null) return t.errInvalidAmount;
    if (amountSats <= 0n) return t.errAmountZero;
    return null;
  }, [to, amount, amountSats, useMax, t, utxos.length]);

  const reset = () => {
    setTo('');
    setAmount('');
    setUseMax(false);
    setStage('form');
    setResultTxid(null);
    setResultFee(null);
    setErrMsg(null);
  };

  const onReview = () => {
    if (validationError) return;
    if (!to.trim() || (!useMax && (amountSats === null || amountSats <= 0n))) return;
    setStage('review');
  };

  const onConfirm = async () => {
    setStage('broadcasting');
    setErrMsg(null);
    try {
      const r = await send({ toAddress: to, amountSats: amountSats ?? 0n, feeRate, sendMax: useMax });
      setResultTxid(r.txid);
      setResultFee(r.feeSats);
      setStage('done');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('Insufficient')) setErrMsg(t.errInsufficient);
      else if (msg.includes('NO_UTXOS')) setErrMsg(t.errNoUtxos);
      else setErrMsg(msg);
      setStage('error');
    }
  };

  if (stage === 'done' && resultTxid) {
    return (
      <div className="stack center send-result">
        <div className="result-tick">✓</div>
        <h2>{t.sentOk}</h2>
        {resultFee !== null && <div className="muted small">{t.fee} <BtcAmount sats={resultFee} /></div>}
        <a className="btn btn-primary" href={EXPLORER_TX(resultTxid)} target="_blank" rel="noreferrer">
          {t.viewOnExplorer}
        </a>
        <button className="btn btn-link" onClick={reset}>{t.sendAnother}</button>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div className="stack center send-result">
        <div className="result-cross">!</div>
        <div className="err">{errMsg}</div>
        <button className="btn btn-ghost" onClick={() => setStage('form')}>{t.back}</button>
      </div>
    );
  }

  if (stage === 'review' || stage === 'broadcasting') {
    // Validation guarantees we have UTXOs and an amount, so the planner will succeed.
    // It returns the exact fee & amount the builder will sign and broadcast.
    const plan = planTransaction({ utxos, amountSats: amountSats ?? 0n, feeRate, sendMax: useMax });
    const previewFee = plan.feeSats;
    const previewAmount = plan.sendAmount;
    return (
      <div className="stack">
        <div className="review-amount">
          <BtcAmount sats={previewAmount} highlight />
        </div>
        <div className="kv">
          <div className="muted">{t.recipient}</div>
          <div className="mono small review-addr">{to}</div>
          <div className="muted">{t.fee}</div>
          <div><BtcAmount sats={previewFee} /> <span className="small muted">· {feeRate} sat/vB</span></div>
          <div className="muted">{t.remaining}</div>
          <div><BtcAmount sats={confirmedBalance - plan.sendAmount - plan.feeSats} /></div>
        </div>
        <div className="row">
          <button className="btn btn-ghost" onClick={() => setStage('form')} disabled={stage === 'broadcasting'}>
            {t.back}
          </button>
          <button className="btn btn-primary grow" onClick={onConfirm} disabled={stage === 'broadcasting'}>
            {stage === 'broadcasting' ? t.broadcasting : t.confirmSend}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="field">
        <div className="input-with-btn">
          <input
            className="input mono"
            placeholder={t.recipientPh}
            value={to}
            onChange={(e) => setTo(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
          />
          {onOpenScanner && (
            <button type="button" className="btn-icon inline-icon" onClick={onOpenScanner} aria-label={t.actionScan}>
              <IconScan size={18} />
            </button>
          )}
        </div>
      </div>

      <div className="amount-label">
        <span className="muted small">{t.available}</span>
        <button
          type="button"
          className="btn-link amount-available"
          onClick={() => setUseMax(true)}
        >
          {formatBtc(confirmedBalance)} BTC
        </button>
      </div>

      <div className="field amount-field">
        <input
          className="input mono amount-input"
          placeholder="0"
          value={useMax ? t.useMax : amount}
          disabled={useMax}
          onChange={(e) => setAmount(e.target.value)}
          inputMode="decimal"
        />
        <button
          type="button"
          className={`chip max-chip ${useMax ? 'chip-on' : ''}`}
          onClick={() => setUseMax(!useMax)}
        >
          {t.useMax}
        </button>
      </div>

      {remaining !== null && (
        <div className="remaining-row small">
          <span className="muted">{t.remaining}</span>
          <span className={remaining < 0n ? 'err' : 'mono'}>
            {formatBtc(remaining < 0n ? 0n : remaining)} BTC
          </span>
        </div>
      )}

      <div className="fee-row">
        <FeeChip label={t.feeFast} active={feePreset === 'fast'} onClick={() => setFeePreset('fast')} rate={feeRates?.fastestFee} />
        <FeeChip label={t.feeMedium} active={feePreset === 'medium'} onClick={() => setFeePreset('medium')} rate={feeRates?.halfHourFee} />
        <FeeChip label={t.feeSlow} active={feePreset === 'slow'} onClick={() => setFeePreset('slow')} rate={feeRates?.hourFee} />
      </div>

      {validationError && <div className="err">{validationError}</div>}

      <button
        className="btn btn-primary"
        onClick={onReview}
        disabled={!!validationError || !to || (!useMax && (!amountSats || amountSats <= 0n))}
      >
        {t.reviewBtn}
      </button>
    </div>
  );
}

function FeeChip({ label, active, onClick, rate }: { label: string; active: boolean; onClick: () => void; rate?: number }) {
  return (
    <button className={`chip ${active ? 'chip-on' : ''}`} onClick={onClick} type="button">
      <span>{label}</span>
      {rate !== undefined && <span className="chip-sub">{rate} sat/vB</span>}
    </button>
  );
}
