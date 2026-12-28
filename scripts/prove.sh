#!/bin/sh
# Runs the Kani proofs of the Rust checks. Arguments go to cargo kani, e.g.
#   sh scripts/prove.sh --jobs 2 --harness solana::
# Most proofs need 1-8 GB of memory; polymarket::proofs::an_order_gives_what_is_signed needs about 19 GB.
set -e
exec cargo kani --manifest-path check/Cargo.toml -Z unstable-options --output-format terse "$@" \
  --cbmc-args --max-field-sensitivity-array-size 1024
