import { SATS_PER_BTC } from '../wallet/network';

export function formatBtc(sats: bigint, decimals = 8): string {
  const neg = sats < 0n;
  const abs = neg ? -sats : sats;
  const whole = abs / SATS_PER_BTC;
  const frac = abs % SATS_PER_BTC;
  const fracStr = frac.toString().padStart(8, '0').slice(0, decimals);
  const trimmed = fracStr.replace(/0+$/, '') || '0';
  return `${neg ? '-' : ''}${whole.toString()}.${trimmed}`;
}

export function formatSats(sats: bigint): string {
  const neg = sats < 0n;
  const abs = neg ? -sats : sats;
  // group digits by 3
  const s = abs.toString();
  const parts: string[] = [];
  for (let i = s.length; i > 0; i -= 3) {
    parts.unshift(s.slice(Math.max(0, i - 3), i));
  }
  return `${neg ? '-' : ''}${parts.join(' ')}`;
}

export function parseBtcToSats(input: string): bigint | null {
  const s = input.trim().replace(',', '.');
  if (!s) return null;
  if (!/^\d+(\.\d{1,8})?$/.test(s)) return null;
  const [whole, frac = ''] = s.split('.');
  const fracPadded = (frac + '00000000').slice(0, 8);
  try {
    return BigInt(whole) * SATS_PER_BTC + BigInt(fracPadded);
  } catch {
    return null;
  }
}

export function shortenAddr(a: string, head = 8, tail = 6): string {
  if (a.length <= head + tail + 1) return a;
  return `${a.slice(0, head)}…${a.slice(-tail)}`;
}

export function formatTime(unix: number | undefined, lang: string): string {
  if (!unix) return '';
  const d = new Date(unix * 1000);
  return d.toLocaleString(lang === 'cs' ? 'cs-CZ' : 'en-GB');
}

// Strip invisible/bidi control chars that could be used to spoof addresses visually
// (e.g. RTL override, zero-width space). Bech32/base58 alphabets are pure ASCII, so
// this is safe — anything else is not a legitimate address character.
const INVISIBLE_CHARS = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

// Parse a scanned string into a Bitcoin recipient. Accepts:
//   - raw address (tb1q…, m/n…, 2…)
//   - BIP21 URI: bitcoin:<addr>?amount=<btc>&label=...&message=...
// Returns null when neither form matches.
export function parseScanPayload(raw: string): { address: string; amountSats?: bigint } | null {
  const s = raw.trim().replace(INVISIBLE_CHARS, '');
  if (!s) return null;
  const uriMatch = /^bitcoin:(?:\/\/)?([^?#\s]+)(?:\?([^#]*))?/i.exec(s);
  if (uriMatch) {
    const addr = uriMatch[1].replace(INVISIBLE_CHARS, '');
    const params = new URLSearchParams(uriMatch[2] ?? '');
    const amount = params.get('amount');
    const sats = amount ? parseBtcToSats(amount) : null;
    return { address: addr, amountSats: sats ?? undefined };
  }
  return { address: s };
}
