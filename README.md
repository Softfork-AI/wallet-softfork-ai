<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/logo-dark.png">
  <img src="docs/logo-light.png" alt="Softfork" width="266">
</picture>

# wallet.softfork.ai

[![CI](https://github.com/Softfork-AI/wallet-softfork-ai/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/Softfork-AI/wallet-softfork-ai/actions/workflows/checks.yml)
[![Rust checks verified with Kani](https://img.shields.io/badge/formally_verified-Kani-2ea44f)](check)
[![Licence: Apache 2.0](https://img.shields.io/badge/licence-Apache_2.0-blue)](LICENSE)
[![Live at wallet.softfork.ai](https://img.shields.io/badge/live-wallet.softfork.ai-22b8cf)](https://wallet.softfork.ai)

[Softfork](https://softfork.ai) prepares a transaction. Before asking your wallet to sign,
this site checks the request in your browser against the limits you approved.
For a plan, it checks each step.

![The server prepares a transaction. Your browser checks it, you approve it and the wallet window checks it again before your wallet signs.](docs/how-it-works.svg)

## Review a swap

Check the recipient and minimum payout. The site reads these from the swap itself.
Extra information from the app appears under **Details from Softfork**. You decide
whether the price is fair.

| Swap to your account | Same swap with a different recipient |
| --- | --- |
| ![Review showing 100 USDC for at least 0.0658637 ETH on Base.](docs/approved.png) | ![Swap refused. Nothing was sent.](docs/refused.png) |

## What the wallet page checks

- **Bitcoin** — Softfork selects the inputs and calculates the fee. The wallet page checks the inputs, recipient, amount, change and fee in the PSBT before asking Xverse or MetaMask to sign.
- **Alephium** — The page reads transfers and fees from each transaction. Compare each transaction ID with the one in your wallet. Groupless accounts may need several signatures. Script payouts depend on execution.
- **Polymarket** — Before approval and again before signing, the page asks Polymarket’s bridge for the withdrawal address for your account, wallet, network and token. If the address differs from the transfer or the check fails, signing stops. The bridge still has to deliver the funds.

[Security and private reporting](SECURITY.md)

## Verify the live site

You need [rustup](https://rustup.rs), Node.js 22.18+ and pnpm 10.15.1.

```sh
rustup toolchain install 1.92.0 --target wasm32-unknown-unknown
pnpm install --frozen-lockfile
RUSTUP_TOOLCHAIN=1.92.0 pnpm build
pnpm live
```

`pnpm live` compares each built file with its live URL byte for byte. It cannot verify the
[Cloudflare Worker](worker/worker.ts).

`pnpm test` checks types and runs the test suite. With `kani-verifier` 0.68.0 installed, `pnpm prove` runs the
[Kani](https://github.com/model-checking/kani) proofs for the [Rust checks](check) only. One proof needs about 19 GB of
memory; CI splits the proofs across four runners.

## Licence

[Apache 2.0](LICENSE). The Softfork name and logo are excluded. Bundled libraries retain
their [own licences](NOTICE).
