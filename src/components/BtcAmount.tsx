import { formatBtc, formatSats } from '../util/format';

export function BtcAmount({ sats, highlight, signed }: { sats: bigint; highlight?: boolean; signed?: boolean }) {
  const sign = signed ? (sats > 0n ? '+' : sats < 0n ? '−' : '') : '';
  const abs = sats < 0n ? -sats : sats;
  return (
    <span className={highlight ? 'amt hl' : 'amt'}>
      <span className="amt-btc">
        {sign}
        {formatBtc(abs)} <span className="amt-unit">BTC</span>
      </span>
      <span className="amt-sats">
        {formatSats(abs)} <span className="amt-unit">sat</span>
      </span>
    </span>
  );
}
