import type { FeeRates, Utxo } from '../wallet/types';
import type { DerivedAddress } from '../wallet/types';

// Same-origin proxy to mempool.space/testnet4/api (nginx handles TLS upstream).
// In dev (vite), same path hits the vite proxy.
export const API_BASE = '/api';
export const EXPLORER_TX = (txid: string) => `https://mempool.space/testnet4/tx/${txid}`;
export const EXPLORER_ADDR = (a: string) => `https://mempool.space/testnet4/address/${a}`;

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`API ${path} failed: ${res.status} ${text.slice(0, 200)}`);
  }
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) return res.json() as Promise<T>;
  return res.text() as unknown as Promise<T>;
}

export interface AddressApi {
  address: string;
  chain_stats: {
    funded_txo_sum: number;
    spent_txo_sum: number;
    tx_count: number;
  };
  mempool_stats: {
    funded_txo_sum: number;
    spent_txo_sum: number;
    tx_count: number;
  };
}

export async function getAddressInfo(addr: string): Promise<AddressApi> {
  return get<AddressApi>(`/address/${addr}`);
}

export interface UtxoApi {
  txid: string;
  vout: number;
  status: { confirmed: boolean; block_height?: number; block_time?: number };
  value: number;
}

export async function getAddressUtxos(addr: string): Promise<UtxoApi[]> {
  return get<UtxoApi[]>(`/address/${addr}/utxo`);
}

export async function getUtxosFor(derived: DerivedAddress): Promise<Utxo[]> {
  const raws = await getAddressUtxos(derived.address);
  return raws.map((u) => ({
    txid: u.txid,
    vout: u.vout,
    value: BigInt(u.value),
    address: derived.address,
    scriptHex: derived.scriptHex,
    pubkeyHex: derived.pubkeyHex,
    chain: derived.chain,
    index: derived.index,
    confirmed: u.status.confirmed,
    blockHeight: u.status.block_height,
  }));
}

export interface TxApiVout {
  scriptpubkey_address?: string;
  value: number;
}
export interface TxApiVin {
  prevout?: TxApiVout;
}
export interface TxApi {
  txid: string;
  fee: number;
  status: { confirmed: boolean; block_height?: number; block_time?: number };
  vin: TxApiVin[];
  vout: TxApiVout[];
}

export async function getAddressTxs(addr: string): Promise<TxApi[]> {
  return get<TxApi[]>(`/address/${addr}/txs`);
}

// Fill missing fields defensively — some mempool deployments return partial objects.
export function normalizeFees(raw: Partial<FeeRates> | Record<string, unknown>): FeeRates {
  const n = (v: unknown, fallback: number) => (typeof v === 'number' && v > 0 ? v : fallback);
  const fastest = n((raw as Partial<FeeRates>).fastestFee, 1);
  const half = n((raw as Partial<FeeRates>).halfHourFee, fastest);
  const hour = n((raw as Partial<FeeRates>).hourFee, half);
  return {
    fastestFee: fastest,
    halfHourFee: half,
    hourFee: hour,
    economyFee: n((raw as Partial<FeeRates>).economyFee, hour),
    minimumFee: n((raw as Partial<FeeRates>).minimumFee, 1),
  };
}

export async function getFeeRates(): Promise<FeeRates> {
  return normalizeFees(await get<Partial<FeeRates>>('/v1/fees/recommended'));
}

export async function broadcastTx(rawHex: string): Promise<string> {
  const res = await fetch(`${API_BASE}/tx`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: rawHex,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Broadcast failed: ${res.status} ${text}`);
  return text.trim(); // returns txid
}

export async function getTipHeight(): Promise<number> {
  return get<number>('/blocks/tip/height');
}
