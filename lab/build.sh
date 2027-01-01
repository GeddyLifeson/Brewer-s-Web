#!/bin/sh
# Builds the lab's browser file into lab/built. Needs about 12 GB of memory: ./lab/build.sh
set -e
cd "$(dirname "$0")"
CARGO_INCREMENTAL=0 cargo build --lib --release --target wasm32-unknown-unknown
wasm-bindgen --target web --no-typescript --out-dir built target/wasm32-unknown-unknown/release/brewers_lab.wasm
gzip -9nc built/brewers_lab_bg.wasm > built/brewers_lab.wasm.gz
rm built/brewers_lab_bg.wasm
