#!/bin/sh
# Builds the small engine and puts it where the app expects it.
set -e
cd "$(dirname "$0")/core"
cargo build --lib --release --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir ../app/src/wasm target/wasm32-unknown-unknown/release/brewers_core.wasm
