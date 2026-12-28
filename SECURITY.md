# Security

## Report a vulnerability

Choose **Security → Report a vulnerability** on GitHub. If unavailable, ask
[support@softfork.ai](mailto:support@softfork.ai) how to report privately.

Include steps to reproduce, what you saw and what the wallet was asked to sign.
Test only with your own accounts. Omit secrets and keep reports private.

## Security limits

The wallet site checks requests independently of the Softfork app and server.
Report any way to bypass approval, even if it requires a compromised app or server.

- **Overlays.** The app could cover the review. Check your wallet’s prompt.
  Hyperliquid orders signed with a trading key have no second prompt. The order
  must be in view, but only some browsers detect overlays.
- **Desktop links.** Confirm pairing only after approving a request in Softfork Desktop
  on this computer. Confirming someone else’s link can pair your browser with their app.
- **Trusted components.** These checks rely on your device, browser, wallet and
  whoever publishes the wallet site.

## Browser storage

| Data | Storage and lifetime |
| --- | --- |
| Hyperliquid trading key | Tab session storage. The site uses it for up to 65 minutes. It cannot withdraw funds. |
| Desktop approval key | Desktop cookie, renewed on use. Cloudflare receives it. The [Worker](worker/worker.ts) strips cookies before forwarding requests to Softfork. |
| Desktop public key and last approval time | Local storage until replaced or cleared. |
| Polymarket order credentials | Local storage until cleared. |
| WalletConnect sessions | WalletConnect storage until expiry or disconnect. |
| Undelivered EVM and Alephium results | Local storage. Retries expire after seven days. A transaction ID may remain until dismissed. |
