export type Chain = 0 | 1;

export interface DerivedAddress {
  chain: Chain;
  index: number;
  address: string;
  scriptHex: string;
  pubkeyHex: string;
}

export interface Utxo {
  txid: string;
  vout: number;
  value: bigint;
  address: string;
  scriptHex: string;
  pubkeyHex: string;
  chain: Chain;
  index: number;
  confirmed: boolean;
  blockHeight?: number;
}

export interface AddressState extends DerivedAddress {
  chainBalance: bigint;
  mempoolBalance: bigint;
  txCount: number;
}

export interface TxHistoryEntry {
  txid: string;
  blockHeight?: number;
  blockTime?: number;
  confirmed: boolean;
  // Signed sats: positive = incoming, negative = outgoing (sum to/from our addresses)
  netSats: bigint;
  feeSats: bigint;
}

export interface FeeRates {
  fastestFee: number;
  halfHourFee: number;
  hourFee: number;
  economyFee: number;
  minimumFee: number;
}
