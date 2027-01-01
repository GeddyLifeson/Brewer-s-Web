#!/bin/sh
# Puts the built app, the card data and the lab together as one site: ./assemble.sh OUT_DIR
set -e
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$1"
cp -r "$here/app/dist/." "$1/"
cp -r "$here/data" "$1/data"
cp -r "$here/lab/built" "$1/lab"
mkdir -p "$1/play" && cp -r "$here/table/built/." "$1/play/"
cp "$here/LICENSE" "$here/THIRD-PARTY.txt" "$1/"
