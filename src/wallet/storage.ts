import * as bip39 from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';

const KEY = 'inev-wallet-v1';

export interface StoredWallet {
  mnemonic: string;
}

export function loadStored(): StoredWallet | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed.mnemonic !== 'string') return null;
    // Defense in depth: reject anything that isn't a valid BIP39 phrase so
    // a tampered localStorage can't silently run the wallet on a bad seed.
    if (!bip39.validateMnemonic(parsed.mnemonic.trim().split(/\s+/).join(' '), wordlist)) {
      localStorage.removeItem(KEY);
      return null;
    }
    return parsed as StoredWallet;
  } catch {
    return null;
  }
}

export function saveStored(w: StoredWallet): void {
  localStorage.setItem(KEY, JSON.stringify(w));
}

export function clearStored(): void {
  localStorage.removeItem(KEY);
}

const LANG_KEY = 'inev-wallet-lang';
export type Lang = 'cs' | 'en';
export function loadLang(): Lang {
  const v = localStorage.getItem(LANG_KEY);
  return v === 'en' ? 'en' : 'cs';
}
export function saveLang(l: Lang): void {
  localStorage.setItem(LANG_KEY, l);
}
