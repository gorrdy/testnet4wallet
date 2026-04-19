import { Address, Transaction } from '@scure/btc-signer';
import { hex } from '@scure/base';
import type { HDKey } from '@scure/bip32';
import { NETWORK, DUST_SATS } from './network';
import type { DerivedAddress, Utxo } from './types';
import { derivePrivateKey } from './wallet';

// Approx vbytes for a P2WPKH tx with N inputs and M outputs.
// Uses BIP 141/173 weights: non-witness 10 (header) + 41 per input (non-witness) + 31 per output + witness(1/4) ≈ 27 per input
// Result per input ≈ 68 vbytes, per output 31 vbytes, overhead 11. We round up.
export function estimateVbytes(inputs: number, outputs: number): number {
  return Math.ceil(10.5 + inputs * 68 + outputs * 31);
}

export interface BuildResult {
  hex: string;
  txid: string;
  feeSats: bigint;
  vbytes: number;
  changeSats: bigint;
  usedUtxos: Utxo[];
}

export interface BuildParams {
  master: HDKey;
  utxos: Utxo[];
  toAddress: string;
  amountSats: bigint;
  feeRate: number; // sat/vB
  changeAddress: DerivedAddress;
  sendMax?: boolean;
}

// Greedy coin selection by value descending.
function selectCoins(utxos: Utxo[], target: bigint, feeRate: number, outputCount: number): { selected: Utxo[]; fee: bigint } | null {
  const sorted = [...utxos].sort((a, b) => (b.value > a.value ? 1 : b.value < a.value ? -1 : 0));
  let total = 0n;
  const picked: Utxo[] = [];
  for (const u of sorted) {
    picked.push(u);
    total += u.value;
    const vb = estimateVbytes(picked.length, outputCount);
    const fee = BigInt(Math.ceil(vb * feeRate));
    if (total >= target + fee) return { selected: picked, fee };
  }
  return null;
}

export interface Plan {
  selected: Utxo[];
  feeSats: bigint;
  sendAmount: bigint;
  changeSats: bigint;
  vbytes: number;
}

// Pure plan: what UTXOs, what fee, what change — no signing, no master key.
// Used both by the real tx builder and by the review-stage preview so the
// numbers the user approves are exactly what gets signed.
export function planTransaction(params: {
  utxos: Utxo[];
  amountSats: bigint;
  feeRate: number;
  sendMax?: boolean;
}): Plan {
  const { utxos, amountSats, feeRate, sendMax } = params;
  if (utxos.length === 0) throw new Error('No UTXOs available');

  if (sendMax) {
    const selected = utxos;
    const vb = estimateVbytes(selected.length, 1);
    const fee = BigInt(Math.ceil(vb * feeRate));
    const total = selected.reduce((a, u) => a + u.value, 0n);
    if (total <= fee) throw new Error('Balance too low to cover fee');
    return { selected, feeSats: fee, sendAmount: total - fee, changeSats: 0n, vbytes: vb };
  }

  const sel = selectCoins(utxos, amountSats, feeRate, 2);
  if (!sel) throw new Error('Insufficient funds');
  const selected = sel.selected;
  let fee = sel.fee;
  const total = selected.reduce((a, u) => a + u.value, 0n);
  let changeSats = total - amountSats - fee;
  // Dust change → absorb into fee, rebuild without change output
  if (changeSats > 0n && changeSats < DUST_SATS) {
    const vb1 = estimateVbytes(selected.length, 1);
    const fee1 = BigInt(Math.ceil(vb1 * feeRate));
    if (total >= amountSats + fee1) {
      fee = total - amountSats;
      changeSats = 0n;
    }
  }
  const vbytes = estimateVbytes(selected.length, changeSats > 0n ? 2 : 1);
  return { selected, feeSats: fee, sendAmount: amountSats, changeSats, vbytes };
}

export function buildTransaction(params: BuildParams): BuildResult {
  const { master, toAddress, changeAddress } = params;
  const plan = planTransaction(params);
  const { selected, feeSats, sendAmount, changeSats, vbytes } = plan;

  const tx = new Transaction();
  for (const u of selected) {
    tx.addInput({
      txid: u.txid,
      index: u.vout,
      witnessUtxo: {
        script: hex.decode(u.scriptHex),
        amount: u.value,
      },
    });
  }
  tx.addOutputAddress(toAddress, sendAmount, NETWORK);
  if (changeSats > 0n) {
    tx.addOutputAddress(changeAddress.address, changeSats, NETWORK);
  }
  for (let i = 0; i < selected.length; i++) {
    const u = selected[i];
    const priv = derivePrivateKey(master, u.chain, u.index);
    tx.signIdx(priv, i);
  }
  tx.finalize();

  return {
    hex: hex.encode(tx.extract()),
    txid: tx.id,
    feeSats,
    vbytes,
    changeSats,
    usedUtxos: selected,
  };
}

// Proper validation: bech32/base58 checksum + network (rejects mainnet addresses).
export function isValidAddress(addr: string): boolean {
  const a = addr.trim();
  if (!a) return false;
  try {
    Address(NETWORK).decode(a);
    return true;
  } catch {
    return false;
  }
}
