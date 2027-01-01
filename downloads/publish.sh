#!/bin/sh
# Puts the installer from desktop/dist on files.lotusweft.com: ./downloads/publish.sh [--dry-run]
set -e
cd "$(dirname "$0")"
rm -rf public && mkdir public
python3 - <<'P'
import hashlib, json, pathlib
out, cuts, PART = pathlib.Path('public'), {}, 24 * 1024 * 1024
for name in ('Lotusweft-Setup.exe', 'Lotusweft-Setup.exe.blockmap', 'latest.yml'):
    data = pathlib.Path('../desktop/dist', name).read_bytes()
    tag = hashlib.sha256(data).hexdigest()[:10]
    parts = []
    for n in range(0, len(data), PART):
        parts.append(f'{tag}-{n // PART:02}.part')
        (out / parts[-1]).write_bytes(data[n:n + PART])
    cuts[name] = {'size': len(data), 'part': PART, 'parts': parts}
(out / 'cuts.json').write_text(json.dumps(cuts))
P
npx vite build
npx cf deploy --prebuilt "$@"
