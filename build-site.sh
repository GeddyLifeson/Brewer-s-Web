#!/bin/sh
# The whole website from a fresh copy of this repository, with today's cards: ./build-site.sh
# Needs Node and Python only. The engines are kept built in the repository.
# If today's sources fail their checks, this stops and the site stays as it was.
set -e
cd "$(dirname "$0")"
# The live site's counts, so a source that lost cards overnight is refused.
[ -f data/manifest.json ] || { mkdir -p data; curl -sf https://lotusweft.com/data/manifest.json -o data/manifest.json || rm -f data/manifest.json; }
python3 data-job/build.py
(cd app && npm ci --no-audit --no-fund && npm run build)
rm -rf site
./assemble.sh site
node pages/build.mjs site
echo "Ready in site/"
