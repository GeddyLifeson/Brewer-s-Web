#!/bin/sh
# Builds the table into table/built: ./table/build.sh PHASE_FOLDER
# PHASE_FOLDER is a copy of phase at the commit named in lab/Cargo.toml, with its engine built
# (scripts/build-wasm.sh release) and its packages installed (pnpm install in client/).
# Before building the engine, apply table/fair.patch there: it stops computer players from seeing
# hidden cards, and from sitting on their cards at a table of three or four. Our entry page sits beside phase's files while it builds; nothing else of phase's is changed.
set -e
here="$(cd "$(dirname "$0")" && pwd)"
phase="$(cd "$1" && pwd)/client"
out="$here/built"
mkdir -p "$out/sounds"
rm -rf "$out/assets" "$phase/lotusweft"
[ "$out/engine.wasm.gz" -nt "$phase/src/wasm/engine_wasm_bg.wasm" ] || gzip -9nc "$phase/src/wasm/engine_wasm_bg.wasm" > "$out/engine.wasm.gz"
for s in drop1 drop2 add1 add2 add3 cut1 cut2 combo1 pick1 oops1 ready1 tap1 on1; do cp "$here/../app/src/sounds/$s.mp3" "$out/sounds/"; done
cp "$here/board.svg" "$out/"
mkdir "$phase/lotusweft"
cp "$here"/*.ts "$here"/*.tsx "$here"/*.css "$here"/*.html "$phase/lotusweft/"
cp "$here/../app/node_modules/@fontsource/righteous/files/righteous-latin-400-normal.woff2" "$phase/lotusweft/righteous.woff2"
fonts="$here/../app/node_modules/@fontsource-variable/commissioner"
mkdir -p "$phase/lotusweft/files"
cp "$fonts/index.css" "$phase/lotusweft/commissioner.css"
cp "$fonts"/files/commissioner-*-wght-normal.woff2 "$phase/lotusweft/files/"
cp "$phase/../LICENSE-MIT" "$out/phase-LICENSE.txt"
cp "$phase/../NOTICE" "$out/phase-NOTICE.txt"
(cd "$phase" && TABLE_OUT="$out" npx vite build --config lotusweft/vite.config.ts)
rm -rf "$phase/lotusweft"
rm -f "$out"/assets/draft_wasm_bg-*.wasm   # only for drafts, which the table has none of
