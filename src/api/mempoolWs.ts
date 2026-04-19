import type { FeeRates } from '../wallet/types';
import { normalizeFees } from './mempool';

// Minimal client for mempool.space WebSocket API (testnet4 variant).
// Reconnects with backoff. Notifies caller on messages relevant to tracked addresses or fees.

export interface WsEvents {
  onAddressActivity?: (address: string) => void;
  onNewBlock?: () => void;
  onFees?: (fees: FeeRates) => void;
  onOpen?: () => void;
  onClose?: () => void;
}

export class MempoolWs {
  private url: string;
  private ws: WebSocket | null = null;
  private addresses: string[] = [];
  private events: WsEvents;
  private closedByUser = false;
  private backoff = 1000;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(events: WsEvents = {}) {
    this.events = events;
    const proto = typeof location !== 'undefined' && location.protocol === 'https:' ? 'wss' : 'ws';
    const host = typeof location !== 'undefined' ? location.host : 'localhost';
    this.url = `${proto}://${host}/api/v1/ws`;
  }

  start(addresses: string[]): void {
    this.addresses = addresses;
    this.closedByUser = false;
    this.open();
  }

  setAddresses(addresses: string[]): void {
    this.addresses = addresses;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendSubscription();
    }
  }

  stop(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  private open(): void {
    try {
      this.ws = new WebSocket(this.url);
    } catch {
      this.scheduleReconnect();
      return;
    }

    this.ws.onopen = () => {
      this.backoff = 1000;
      this.sendSubscription();
      this.events.onOpen?.();
    };

    this.ws.onmessage = (ev) => {
      this.handleMessage(ev.data);
    };

    this.ws.onerror = () => {
      /* onclose handles reconnection */
    };

    this.ws.onclose = () => {
      this.events.onClose?.();
      if (!this.closedByUser) this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    const delay = Math.min(this.backoff, 30_000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.backoff = Math.min(this.backoff * 2, 30_000);
      this.open();
    }, delay);
  }

  private sendSubscription(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ action: 'want', data: ['blocks', 'stats', 'mempool-blocks'] }));
    if (this.addresses.length > 0) {
      this.ws.send(JSON.stringify({ 'track-addresses': this.addresses }));
    }
  }

  private handleMessage(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    if ('block' in msg || 'blocks' in msg) {
      this.events.onNewBlock?.();
    }

    const feesCandidate = msg.fees;
    if (feesCandidate && typeof feesCandidate === 'object') {
      this.events.onFees?.(normalizeFees(feesCandidate as Record<string, unknown>));
    }

    // Different mempool versions emit one of:
    //   { "address-transactions":        { "<addr>": {...} } }  — newer
    //   { "multi-address-transactions":  { "<addr>": {...} } }
    //   { "address-transactions": [ ... ] }                     — single-address mode
    const addrTxs = msg['address-transactions'] ?? msg['multi-address-transactions'];
    if (addrTxs && typeof addrTxs === 'object' && !Array.isArray(addrTxs)) {
      for (const key of Object.keys(addrTxs as Record<string, unknown>)) {
        if (this.addresses.includes(key)) this.events.onAddressActivity?.(key);
      }
    } else if (Array.isArray(addrTxs) && addrTxs.length > 0) {
      // single-address shape: we do not know which addr — notify all tracked
      for (const a of this.addresses) this.events.onAddressActivity?.(a);
    }
  }
}
