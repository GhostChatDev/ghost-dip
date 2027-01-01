#!/bin/sh
# Tests the Rust math and builds ghostmath.wasm from it. Needs Rust with: rustup target add wasm32-unknown-unknown
set -e
cd "$(dirname "$0")/ghostmath"
cargo test --quiet
cargo build --quiet --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/ghostmath.wasm ../../ghostmath.wasm
