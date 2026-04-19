# InEV Testnet Wallet

Výuková Bitcoin testnet peněženka (PWA) pro školy. Nasazeno na **[inev.gorrdy.cz](https://inev.gorrdy.cz)**.

Educational Bitcoin testnet wallet built as a PWA — installable to the home screen, works offline, uses only testnet4 coins (no real money at risk).

## Stack

- **Vite + React 19 + TypeScript**
- **PWA** via `vite-plugin-pwa` (manifest + service worker, offline shell, prompt-based update)
- Crypto: [`@scure/btc-signer`](https://github.com/paulmillr/scure-btc-signer), [`@scure/bip32`](https://github.com/paulmillr/scure-bip32), [`@scure/bip39`](https://github.com/paulmillr/scure-bip39) — audited, no Node polyfills
- API: [mempool.space testnet4](https://mempool.space/testnet4) via same-origin nginx proxy (REST + WebSocket)
- QR scanning: [`qr-scanner`](https://github.com/nimiq/qr-scanner)

## Features

- HD wallet (BIP39 mnemonic + BIP84 `m/84'/1'/0'/…` derivation → P2WPKH `tb1q…` addresses)
- Home screen with hero balance and recent activity list
- Send / Receive / Scan as bottom-sheet overlays (swipe down to close)
- QR scan of BIP21 URIs (`bitcoin:tb1q…?amount=…`) — auto-fills the Send form
- Live fees + balance updates via mempool.space WebSocket (no polling)
- Live fee presets (Fast / Normal / Slow) + exact fee preview at review
- PWA: install prompts (Android native, iOS share-sheet hint), update banner with manual re-check
- i18n: Czech + English, switchable in Settings
- Dark black/purple fintech theme

## Development

```bash
pnpm install
pnpm dev      # http://127.0.0.1:5175
pnpm build    # → dist/
```

`vite.config.ts` proxies `/api` to mempool.space in dev; in production nginx does the same.

## Deploy

Static `dist/` served behind nginx (`/etc/nginx/sites-available/inev.gorrdy.cz`) with:
- Reverse proxy `/api/ → https://mempool.space/testnet4/api/` (REST + WS)
- HSTS, strict CSP, Permissions-Policy, CORS locked to own origin
- Let's Encrypt certificate via certbot

```bash
pnpm build && sudo rsync -a --delete dist/ /var/www/inev.gorrdy.cz/
```

## Security

- Audited crypto libraries (`@scure/*`), no hand-rolled primitives
- Strict CSP (`default-src 'self'`) with `worker-src blob:` for QR scanner
- HSTS, X-Frame-Options DENY + `frame-ancestors 'none'`
- Unicode bidi/zero-width chars stripped from scanned addresses (anti-spoof)
- Seed (BIP39 12 words) stored in `localStorage` plaintext **by design** — this is an educational testnet wallet; students are shown where their keys live. Never use for mainnet funds.

## License

MIT
