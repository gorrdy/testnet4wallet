import { HDKey } from '@scure/bip32';
import * as bip39 from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english.js';
import { p2wpkh } from '@scure/btc-signer';
import { hex } from '@scure/base';
import { NETWORK, derivationPath, CHAIN_EXTERNAL, CHAIN_INTERNAL } from './network';
import type { Chain, DerivedAddress } from './types';

export function generateMnemonic(): string {
  return bip39.generateMnemonic(wordlist, 128); // 12 words
}

export function validateMnemonic(m: string): boolean {
  return bip39.validateMnemonic(m.trim().split(/\s+/).join(' '), wordlist);
}

function seedFromMnemonic(m: string): Uint8Array {
  return bip39.mnemonicToSeedSync(m.trim().split(/\s+/).join(' '));
}

export function masterKey(mnemonic: string): HDKey {
  return HDKey.fromMasterSeed(seedFromMnemonic(mnemonic));
}

export function deriveAddress(master: HDKey, chain: Chain, index: number): DerivedAddress {
  const child = master.derive(derivationPath(chain, index));
  if (!child.privateKey || !child.publicKey) throw new Error('derivation failed');
  const payment = p2wpkh(child.publicKey, NETWORK);
  if (!payment.address) throw new Error('address build failed');
  return {
    chain,
    index,
    address: payment.address,
    scriptHex: hex.encode(payment.script),
    pubkeyHex: hex.encode(child.publicKey),
  };
}

export function derivePrivateKey(master: HDKey, chain: Chain, index: number): Uint8Array {
  const child = master.derive(derivationPath(chain, index));
  if (!child.privateKey) throw new Error('derivation failed');
  return child.privateKey;
}

export function deriveMany(master: HDKey, chain: Chain, count: number, startIndex = 0): DerivedAddress[] {
  const out: DerivedAddress[] = [];
  for (let i = 0; i < count; i++) out.push(deriveAddress(master, chain, startIndex + i));
  return out;
}

export { CHAIN_EXTERNAL, CHAIN_INTERNAL };
