#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
# Another compiler writes another file, which nobody could compare with the one served.
case "$(rustc --version)" in "rustc 1.92.0 "*) ;; *) echo "This needs Rust 1.92.0." >&2; exit 1 ;; esac
rustc --target wasm32-unknown-unknown --crate-type cdylib --edition 2021 \
  -C opt-level=s -C panic=abort -C strip=symbols check/wallet_check.rs -o site/wallet-check.wasm
chmod 644 site/wallet-check.wasm
