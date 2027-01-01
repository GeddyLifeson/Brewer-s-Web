"""Packs phase's card export and Scryfall's picture addresses for the table.

  python3 -I table/pack.py card-data.json oracle-cards.jsonl.gz OUT_DIR

Each .bin is gzip blocks of cards joined together, and each .index says where
every block starts, so the page can open just the blocks it needs.
"""
import gzip, json, sys
from pathlib import Path

LEFT_OUT = {"token", "double_faced_token", "emblem", "art_series", "vanguard", "augment", "host", "scheme", "planar"}
small = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def pack(rows, name, out, size):
    names, blob, first, at = sorted(rows), b"", [], [0]
    for i in range(0, len(names), size):
        blob += gzip.compress(small({n: rows[n] for n in names[i:i + size]}).encode(), 9, mtime=0)
        first.append(names[i])
        at.append(len(blob))
    (out / f"{name}.bin").write_bytes(blob)
    (out / f"{name}.index").write_text(small({"first": first, "at": at}), encoding="utf8")
    print(name, len(names), len(blob))


def entry(c, token):
    faces = c.get("card_faces")
    sideways = c["layout"] == "split" and "Aftermath" not in c.get("keywords", [])
    def face(f):
        u = f.get("image_uris") or c.get("image_uris") or {}
        battle = "Battle" in (f.get("type_line") or "").split(" — ")[0].split(" ")
        return {"small": u.get("small"), "normal": u.get("normal"), "art_crop": u.get("art_crop"), "orientation": "landscape" if sideways or battle else "portrait"}
    one = faces[0] if faces else c
    get = lambda k, d: c.get(k) if c.get(k) is not None else one.get(k, d)
    row = {"oracle_id": c.get("oracle_id") or one.get("oracle_id"), "face_names": [f["name"].lower() for f in faces or [c]], "faces": [face(f) for f in faces or [c]],
           "layout": c["layout"], "name": c["name"], "mana_cost": get("mana_cost", ""), "cmc": get("cmc", 0), "type_line": get("type_line", ""),
           "colors": get("colors", []), "color_identity": get("color_identity", []), "keywords": c.get("keywords", [])}
    if token:
        row.update(power=c.get("power"), toughness=c.get("toughness"), oracle_text=c.get("oracle_text"))
    return row


def main():
    cards = json.loads(Path(sys.argv[1]).read_text(encoding="utf8"))
    out = Path(sys.argv[3])
    out.mkdir(parents=True, exist_ok=True)
    pack(cards, "cards", out, 60)
    pictures, tokens = {}, {}
    with gzip.open(sys.argv[2], "rt", encoding="utf8") as f:
        for line in f:
            line = line.strip().rstrip(",")
            if len(line) < 3:
                continue
            c = json.loads(line)
            if c["layout"] == "token" and c.get("image_uris"):
                tokens["token:" + c["name"].lower()] = entry(c, True)
            elif c["layout"] not in LEFT_OUT:
                row = entry(c, False)
                pictures.setdefault(c["name"].lower(), row)
                for n in row["face_names"]:
                    pictures.setdefault(n, row)
    pack(pictures, "pictures", out, 120)
    (out / "tokens.index").write_text(small(tokens), encoding="utf8")
    print("tokens", len(tokens))


main()
