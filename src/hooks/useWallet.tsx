import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { HDKey } from '@scure/bip32';
import { CHAIN_EXTERNAL, CHAIN_INTERNAL, deriveMany, masterKey } from '../wallet/wallet';
import { GAP_LIMIT, INITIAL_SCAN_CHANGE, INITIAL_SCAN_EXTERNAL } from '../wallet/network';
import { clearStored, loadStored, saveStored } from '../wallet/storage';
import type { AddressState, DerivedAddress, FeeRates, TxHistoryEntry, Utxo } from '../wallet/types';
import {
  broadcastTx as apiBroadcast,
  getAddressInfo,
  getAddressTxs,
  getFeeRates,
  getUtxosFor,
  type TxApi,
} from '../api/mempool';
import { MempoolWs } from '../api/mempoolWs';
import { buildTransaction, type BuildParams } from '../wallet/send';

interface WalletState {
  ready: boolean;
  hasWallet: boolean;
  mnemonic: string | null;
  addresses: AddressState[]; // receive chain only
  changeAddresses: DerivedAddress[];
  currentReceive: DerivedAddress | null;
  utxos: Utxo[];
  confirmedBalance: bigint;
  unconfirmedBalance: bigint;
  history: TxHistoryEntry[];
  feeRates: FeeRates | null;
  refreshing: boolean;
  lastError: string | null;
  lastSync: number | null;
}

interface WalletApi extends WalletState {
  createWallet: (mnemonic: string) => void;
  deleteWallet: () => void;
  refresh: () => Promise<void>;
  rotateReceive: () => void;
  send: (args: { toAddress: string; amountSats: bigint; feeRate: number; sendMax?: boolean }) => Promise<{ txid: string; feeSats: bigint; vbytes: number; changeSats: bigint }>;
}

const Ctx = createContext<WalletApi | null>(null);

function makeState(a: DerivedAddress): AddressState {
  return { ...a, chainBalance: 0n, mempoolBalance: 0n, txCount: 0 };
}

// Compute signed net change of a tx against the set of our addresses.
function computeTxEntry(tx: TxApi, ourAddrs: Set<string>): TxHistoryEntry {
  let inbound = 0n;
  let outbound = 0n;
  for (const out of tx.vout) {
    if (out.scriptpubkey_address && ourAddrs.has(out.scriptpubkey_address)) inbound += BigInt(out.value);
  }
  for (const vin of tx.vin) {
    if (vin.prevout?.scriptpubkey_address && ourAddrs.has(vin.prevout.scriptpubkey_address)) {
      outbound += BigInt(vin.prevout.value);
    }
  }
  return {
    txid: tx.txid,
    blockHeight: tx.status.block_height,
    blockTime: tx.status.block_time,
    confirmed: tx.status.confirmed,
    netSats: inbound - outbound,
    feeSats: BigInt(tx.fee),
  };
}

function sortHistory(list: TxHistoryEntry[]): TxHistoryEntry[] {
  // Newest first: unconfirmed (no block yet) on top, then by block height desc,
  // with blockTime desc and txid as stable tiebreakers for same-block txs.
  return [...list].sort((a, b) => {
    if (a.confirmed !== b.confirmed) return a.confirmed ? 1 : -1;
    const bh = (b.blockHeight ?? 0) - (a.blockHeight ?? 0);
    if (bh !== 0) return bh;
    const bt = (b.blockTime ?? 0) - (a.blockTime ?? 0);
    if (bt !== 0) return bt;
    return a.txid.localeCompare(b.txid);
  });
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [mnemonic, setMnemonic] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [addresses, setAddresses] = useState<AddressState[]>([]);
  const [changeAddresses, setChangeAddresses] = useState<DerivedAddress[]>([]);
  const [utxos, setUtxos] = useState<Utxo[]>([]);
  const [history, setHistory] = useState<TxHistoryEntry[]>([]);
  const [feeRates, setFeeRates] = useState<FeeRates | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [receiveOverride, setReceiveOverride] = useState<number | null>(null);

  const masterRef = useRef<HDKey | null>(null);
  const wsRef = useRef<MempoolWs | null>(null);
  const inFlightRef = useRef(false);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Per-address tx_count fingerprint from last refresh — if unchanged, skip refetching txs.
  const addrTxCountRef = useRef<Map<string, number>>(new Map());
  // Latest address lists, available inside stable callbacks that don't close over render state.
  const addressesRef = useRef<AddressState[]>([]);
  const changeAddressesRef = useRef<DerivedAddress[]>([]);

  useEffect(() => { addressesRef.current = addresses; }, [addresses]);
  useEffect(() => { changeAddressesRef.current = changeAddresses; }, [changeAddresses]);

  useEffect(() => {
    const s = loadStored();
    if (s) {
      setMnemonic(s.mnemonic);
      masterRef.current = masterKey(s.mnemonic);
      setAddresses(deriveMany(masterRef.current, CHAIN_EXTERNAL, INITIAL_SCAN_EXTERNAL).map(makeState));
      setChangeAddresses(deriveMany(masterRef.current, CHAIN_INTERNAL, INITIAL_SCAN_CHANGE));
    }
    setReady(true);
  }, []);

  const createWallet = useCallback((m: string) => {
    saveStored({ mnemonic: m });
    masterRef.current = masterKey(m);
    setMnemonic(m);
    setAddresses(deriveMany(masterRef.current, CHAIN_EXTERNAL, INITIAL_SCAN_EXTERNAL).map(makeState));
    setChangeAddresses(deriveMany(masterRef.current, CHAIN_INTERNAL, INITIAL_SCAN_CHANGE));
    setUtxos([]);
    setHistory([]);
    setReceiveOverride(null);
    setLastSync(null);
    addrTxCountRef.current.clear();
  }, []);

  const deleteWallet = useCallback(() => {
    clearStored();
    wsRef.current?.stop();
    wsRef.current = null;
    masterRef.current = null;
    setMnemonic(null);
    setAddresses([]);
    setChangeAddresses([]);
    setUtxos([]);
    setHistory([]);
    setFeeRates(null);
    setReceiveOverride(null);
    setLastError(null);
    setLastSync(null);
    addrTxCountRef.current.clear();
  }, []);

  // Ensure there are always GAP_LIMIT unused addresses past the highest-used index.
  const ensureGapLimit = useCallback((updatedReceive: AddressState[]) => {
    if (!masterRef.current) return updatedReceive;
    const highestUsed = updatedReceive.reduce((mx, a) => (a.txCount > 0 ? Math.max(mx, a.index) : mx), -1);
    const need = highestUsed + 1 + GAP_LIMIT;
    if (updatedReceive.length >= need) return updatedReceive;
    const extra = deriveMany(masterRef.current, CHAIN_EXTERNAL, need - updatedReceive.length, updatedReceive.length).map(makeState);
    return [...updatedReceive, ...extra];
  }, []);

  const refresh = useCallback(async () => {
    if (!masterRef.current || addressesRef.current.length === 0) return;
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setRefreshing(true);
    setLastError(null);
    try {
      const recv = addressesRef.current;
      const chg = changeAddressesRef.current;
      const all = [...recv, ...chg];
      const infos = await Promise.all(all.map((a) => getAddressInfo(a.address).catch(() => null)));

      // Update receive address stats (change addresses don't carry per-address balance in state).
      let updatedRecv: AddressState[] = recv.map((a, idx) => {
        const info = infos[idx];
        if (!info) return a;
        const cs = info.chain_stats;
        const ms = info.mempool_stats;
        return {
          ...a,
          chainBalance: BigInt(cs.funded_txo_sum - cs.spent_txo_sum),
          mempoolBalance: BigInt(ms.funded_txo_sum - ms.spent_txo_sum),
          txCount: cs.tx_count + ms.tx_count,
        };
      });
      updatedRecv = ensureGapLimit(updatedRecv);
      setAddresses(updatedRecv);

      const hasActivity = all.filter((_, i) => {
        const info = infos[i];
        if (!info) return false;
        return info.chain_stats.tx_count + info.mempool_stats.tx_count > 0;
      });
      const utxoLists = await Promise.all(hasActivity.map((a) => getUtxosFor(a).catch(() => [] as Utxo[])));
      setUtxos(utxoLists.flat());

      // Only refetch txs for addresses whose tx_count changed since last refresh.
      const txCount = addrTxCountRef.current;
      const toFetch: DerivedAddress[] = [];
      for (let i = 0; i < all.length; i++) {
        const info = infos[i];
        if (!info) continue;
        const now = info.chain_stats.tx_count + info.mempool_stats.tx_count;
        if (now === 0) continue;
        if (txCount.get(all[i].address) !== now) toFetch.push(all[i]);
      }
      let rawTxs: TxApi[] = [];
      if (toFetch.length > 0) {
        const lists = await Promise.all(toFetch.map((a) => getAddressTxs(a.address).catch(() => [] as TxApi[])));
        rawTxs = lists.flat();
        for (const a of toFetch) {
          const info = infos[all.indexOf(a)];
          if (info) txCount.set(a.address, info.chain_stats.tx_count + info.mempool_stats.tx_count);
        }
      }

      const ourAddrs = new Set(all.map((a) => a.address));
      setHistory((prev) => {
        const map = new Map(prev.map((h) => [h.txid, h]));
        for (const tx of rawTxs) map.set(tx.txid, computeTxEntry(tx, ourAddrs));
        return sortHistory([...map.values()]);
      });

      try {
        setFeeRates(await getFeeRates());
      } catch { /* fee rates optional */ }

      setLastSync(Date.now());
    } catch (e) {
      setLastError(e instanceof Error ? e.message : String(e));
    } finally {
      inFlightRef.current = false;
      setRefreshing(false);
    }
  }, [ensureGapLimit]);

  // Targeted update for a single address — used when WS reports activity on that address.
  const refreshOne = useCallback(async (addr: string) => {
    if (!masterRef.current) return;
    const all = [...addressesRef.current, ...changeAddressesRef.current];
    const derived = all.find((a) => a.address === addr);
    if (!derived) return;

    try {
      const [info, txs, addrUtxos] = await Promise.all([
        getAddressInfo(addr).catch(() => null),
        getAddressTxs(addr).catch(() => [] as TxApi[]),
        getUtxosFor(derived).catch(() => [] as Utxo[]),
      ]);
      if (!info) return;

      const cs = info.chain_stats;
      const ms = info.mempool_stats;
      const count = cs.tx_count + ms.tx_count;
      addrTxCountRef.current.set(addr, count);

      if (derived.chain === CHAIN_EXTERNAL) {
        let next: AddressState[] = addressesRef.current.map((a) =>
          a.address === addr
            ? {
                ...a,
                chainBalance: BigInt(cs.funded_txo_sum - cs.spent_txo_sum),
                mempoolBalance: BigInt(ms.funded_txo_sum - ms.spent_txo_sum),
                txCount: count,
              }
            : a,
        );
        next = ensureGapLimit(next);
        setAddresses(next);
      }

      setUtxos((prev) => [...prev.filter((u) => u.address !== addr), ...addrUtxos]);

      const ourAddrs = new Set(all.map((a) => a.address));
      setHistory((prev) => {
        const map = new Map(prev.map((h) => [h.txid, h]));
        for (const tx of txs) map.set(tx.txid, computeTxEntry(tx, ourAddrs));
        return sortHistory([...map.values()]);
      });
    } catch (e) {
      setLastError(e instanceof Error ? e.message : String(e));
    }
  }, [ensureGapLimit]);

  // Debounced scheduler: coalesces bursts of WS events into one actual refresh.
  const scheduleFullRefresh = useCallback((delayMs = 300) => {
    if (refreshTimerRef.current) return;
    refreshTimerRef.current = setTimeout(() => {
      refreshTimerRef.current = null;
      void refresh();
    }, delayMs);
  }, [refresh]);

  const addressKey = useMemo(
    () => [...addresses.map((a) => a.address), ...changeAddresses.map((a) => a.address)].join('|'),
    [addresses, changeAddresses],
  );

  // Open WS once per wallet load; depend only on mnemonic so refresh-driven address
  // updates don't retrigger this effect.
  useEffect(() => {
    if (!mnemonic) return;
    void refresh();
    if (wsRef.current) return;
    wsRef.current = new MempoolWs({
      onAddressActivity: (a) => void refreshOne(a),
      onNewBlock: () => scheduleFullRefresh(1500),
      onFees: (f) => setFeeRates(f),
    });
    wsRef.current.start(addressKey.split('|').filter(Boolean));
    return () => {
      wsRef.current?.stop();
      wsRef.current = null;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mnemonic]);

  useEffect(() => {
    if (!wsRef.current || !addressKey) return;
    wsRef.current.setAddresses(addressKey.split('|'));
  }, [addressKey]);

  const confirmedBalance = useMemo(
    () => utxos.filter((u) => u.confirmed).reduce((a, u) => a + u.value, 0n),
    [utxos],
  );
  const unconfirmedBalance = useMemo(
    () => utxos.filter((u) => !u.confirmed).reduce((a, u) => a + u.value, 0n),
    [utxos],
  );

  const currentReceive = useMemo<DerivedAddress | null>(() => {
    if (addresses.length === 0) return null;
    if (receiveOverride !== null) return addresses[Math.min(receiveOverride, addresses.length - 1)];
    return addresses.find((a) => a.txCount === 0) ?? addresses[addresses.length - 1];
  }, [addresses, receiveOverride]);

  const rotateReceive = useCallback(() => {
    if (!currentReceive) return;
    const next = currentReceive.index + 1;
    if (masterRef.current && next >= addresses.length) {
      const extra = deriveMany(masterRef.current, CHAIN_EXTERNAL, GAP_LIMIT, addresses.length).map(makeState);
      setAddresses([...addresses, ...extra]);
    }
    setReceiveOverride(next);
  }, [currentReceive, addresses]);

  const send = useCallback<WalletApi['send']>(
    async ({ toAddress, amountSats, feeRate, sendMax }) => {
      if (!masterRef.current) throw new Error('Wallet not loaded');
      const changeAddress = changeAddressesRef.current[0] ?? changeAddressesRef.current[changeAddressesRef.current.length - 1];
      if (!changeAddress) throw new Error('No change address available');
      if (utxos.length === 0) throw new Error('NO_UTXOS');
      const params: BuildParams = {
        master: masterRef.current,
        utxos,
        toAddress: toAddress.trim(),
        amountSats,
        feeRate,
        changeAddress,
        sendMax,
      };
      const built = buildTransaction(params);
      const txid = await apiBroadcast(built.hex);
      return { txid, feeSats: built.feeSats, vbytes: built.vbytes, changeSats: built.changeSats };
    },
    [utxos],
  );

  const value: WalletApi = {
    ready,
    hasWallet: !!mnemonic,
    mnemonic,
    addresses,
    changeAddresses,
    currentReceive,
    utxos,
    confirmedBalance,
    unconfirmedBalance,
    history,
    feeRates,
    refreshing,
    lastError,
    lastSync,
    createWallet,
    deleteWallet,
    refresh,
    rotateReceive,
    send,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWallet(): WalletApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useWallet outside provider');
  return v;
}
