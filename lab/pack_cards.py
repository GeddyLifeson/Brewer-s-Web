"""Packs phase's card export so the lab can open just the cards it needs.

  python3 -I lab/pack_cards.py card-data.json OUT_DIR

Writes lab-cards.bin (gzip blocks of ~150 cards, joined) and lab-cards.json
(the first key of every block and where each block starts).
"""
import gzip, json, sys
from pathlib import Path

cards = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
out = Path(sys.argv[2])
names = sorted(cards)
blob, first, at = b"", [], [0]
for i in range(0, len(names), 150):
    part = {n: cards[n] for n in names[i:i + 150]}
    blob += gzip.compress(json.dumps(part, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0)
    first.append(names[i])
    at.append(len(blob))
(out / "lab-cards.bin").write_bytes(blob)
(out / "lab-cards.json").write_text(json.dumps({"first": first, "at": at}, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
print(len(names), "cards,", len(blob), "bytes")
