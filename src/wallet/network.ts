import { TEST_NETWORK } from '@scure/btc-signer';

// Testnet (testnet3/testnet4 share the same address format — tb1 bech32, 0x6f p2pkh)
export const NETWORK = TEST_NETWORK;

// BIP84 derivation for native segwit, testnet coin type = 1
// m / 84' / 1' / 0' / change / index
export const PURPOSE = 84;
export const COIN_TYPE = 1;
export const ACCOUNT = 0;

export const CHAIN_EXTERNAL = 0;
export const CHAIN_INTERNAL = 1;

export const derivationPath = (chain: number, index: number) =>
  `m/${PURPOSE}'/${COIN_TYPE}'/${ACCOUNT}'/${chain}/${index}`;

// Initial number of addresses to derive per chain on wallet load. Small, to keep
// first-paint quick — we grow the window as addresses get used.
export const INITIAL_SCAN_EXTERNAL = 3;
export const INITIAL_SCAN_CHANGE = 1;

// BIP44 gap limit: once the highest-used index grows past (length - GAP_LIMIT),
// derive more addresses so there's always room ahead of any used address.
export const GAP_LIMIT = 5;

export const SATS_PER_BTC = 100_000_000n;

// Dust threshold for P2WPKH (BIP 173 / core default)
export const DUST_SATS = 294n;
