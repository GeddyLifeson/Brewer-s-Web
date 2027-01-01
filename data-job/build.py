"""Builds Brewer's Web's card, tag, combo and precon files from public bulk data.

  python3 data-job/build.py [--cache DIR] [--out DIR] [--offline]

Standard library only. Everything is built and checked in memory first; the
output folder is touched only when every check passes, so bad source data
leaves yesterday's files in place. Exit code 1 means nothing was replaced.
"""
import argparse, collections, datetime, gzip, hashlib, html, json, re, sys, tarfile, time, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
UA = {"User-Agent": "BrewersWebData/0.1", "Accept": "*/*"}
SPELLBOOK = "https://json.commanderspellbook.com/variants.json.gz"
MTGJSON = "https://mtgjson.com/api/v5/"
BANNED_PAGE = "https://magic.wizards.com/en/banned-restricted-list"
PRECON_MAX_AGE = 7 * 86400  # the precon archive is ~265 MB: fetch weekly
MAX_SHRINK = 0.02           # refuse data that lost more than 2% of its rows
IMAGE = re.compile(r"https://cards\.scryfall\.io/(\w+)/(front|back)/(.)/(.)/([0-9a-f-]{36})\.(\w+)\?(\d+)")
SIZES = {"small": "thumb", "readable": "display"}  # Scryfall picture sizes; confirmed on a phone in step 2


class BadData(Exception):
    pass


def need(ok, message):
    if not ok:
        raise BadData(message)


# ---------- fetching ----------
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:
        return r.read()


def fetch(url, path, offline, max_age=20 * 3600):
    """Download to path unless a recent copy exists. Written whole or not at all."""
    if path.exists() and (offline or time.time() - path.stat().st_mtime < max_age):
        return path
    need(not offline, f"offline, and {path.name} is not cached")
    tmp = path.with_suffix(path.suffix + ".part")
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r, open(tmp, "wb") as f:
        size = 0
        while chunk := r.read(1 << 20):
            size += f.write(chunk)
        want = r.headers.get("Content-Length")
    need(want is None or int(want) == size, f"{url}: got {size} of {want} bytes")
    tmp.replace(path)
    return path


def jsonl(path):
    with gzip.open(path, "rt", encoding="utf8") as f:
        return [json.loads(line) for line in f if line.strip()]


# ---------- cards ----------
def pictures(card):
    """(picture id, timestamp, has a back picture). Links are rebuilt from these."""
    faces = [card] if "image_uris" in card else [f for f in card.get("card_faces", []) if "image_uris" in f]
    if not faces:
        return None, 0, 0
    found = []
    for face in faces:
        for size in SIZES.values():
            m = IMAGE.fullmatch(face["image_uris"].get(size, ""))
            need(m and m[5][0] == m[3] and m[5][1] == m[4], f"unexpected picture link on {card['name']}")
            found.append((m[5], int(m[7]), m[2]))
    need(len({(i, t) for i, t, _ in found}) == 1, f"mixed picture links on {card['name']}")
    return found[0][0], found[0][1], int(any(side == "back" for *_, side in found))


def face(f):
    out = {"n": f["name"], "m": f.get("mana_cost") or "", "y": f.get("type_line") or "", "x": f.get("oracle_text") or ""}
    for key, source in (("p", "power"), ("t", "toughness"), ("l", "loyalty"), ("d", "defense")):
        if f.get(source) is not None:
            out[key] = f[source]
    return out


def make_cards(raw):
    """Commander-legal and banned cards, sorted by oracle id so diffs stay small."""
    keep = sorted((c for c in raw if c["legalities"]["commander"] in ("legal", "banned")), key=lambda c: c["oracle_id"])
    cards = []
    for c in keep:
        pic, stamp, back = pictures(c)
        out = {"id": c["oracle_id"], **face(c), "v": c.get("cmc", 0), "c": "".join(c["color_identity"]),
               "r": c["rarity"][0], "s": c["set"], "e": c["released_at"], "i": pic, "it": stamp}
        if c.get("keywords"): out["k"] = c["keywords"]
        if c.get("produced_mana"): out["pm"] = "".join(sorted(c["produced_mana"]))
        if c.get("edhrec_rank"): out["pr"] = c["edhrec_rank"]
        if c.get("card_faces"): out["f"] = [face(f) for f in c["card_faces"]]
        if back: out["ib"] = 1
        if c.get("game_changer"): out["gc"] = 1
        if c["legalities"]["commander"] == "banned": out["ban"] = 1
        colors = c.get("colors") if "colors" in c else sorted({x for f in c.get("card_faces", []) for x in f.get("colors", [])})
        if colors: out["co"] = "".join(colors)
        cards.append(out)
    return cards


# ---------- tags ----------
def make_tags(raw, index):
    ids = {t["id"]: n for n, t in enumerate(sorted(raw, key=lambda t: t["slug"]))}
    tags = []
    for t in sorted(raw, key=lambda t: t["slug"]):
        tags.append({"id": t["id"], "s": t["slug"], "n": t["label"], "d": t.get("description") or "",
                     "a": t.get("aliases") or [], "p": sorted(ids[p] for p in t["parent_ids"] if p in ids),
                     "c": sorted({index[g["oracle_id"]] for g in t["taggings"] if g["oracle_id"] in index})})
    return tags


# ---------- combos ----------
def make_combos(variants, index):
    """Returns (links file, words file, how many were left out and why)."""
    left, pool, words, results, needs = collections.Counter(), {}, [], {}, {}

    def word(s):
        s = (s or "").strip()
        if s not in pool:
            pool[s] = len(words)
            words.append(s)
        return pool[s]

    rows, text = [], []
    for v in sorted(variants, key=lambda v: v["id"]):
        if v["status"] != "OK":
            left["not a finished combo"] += 1; continue
        if not v["legalities"].get("commander"):
            left["not legal in Commander"] += 1; continue
        if any(u["card"]["oracleId"] not in index for u in v["uses"]):
            left["uses a card we do not have"] += 1; continue
        where = [[index[u["card"]["oracleId"]], u["quantity"], "".join(u["zoneLocations"]), int(u["mustBeCommander"])] for u in v["uses"]]
        extra = [[needs.setdefault((r["template"]["name"], r["template"].get("scryfallQuery") or ""), len(needs)), r["quantity"]] for r in v["requires"]]
        rows.append([v["id"], where, extra, [results.setdefault(p["feature"]["name"], len(results)) for p in v["produces"]],
                     v["identity"], v.get("manaValueNeeded") or 0, v.get("popularity") or 0])
        text.append([word(v.get("manaNeeded")), word(v.get("easyPrerequisites")), word(v.get("notablePrerequisites")),
                     word(v.get("description")), word(v.get("notes"))])
    links = {"combos": rows, "results": list(results), "needs": [list(k) for k in needs]}
    return links, {"rows": text, "words": words}, dict(left)


# ---------- precons ----------
def make_precons(archive, index):
    decks, skipped = [], []
    with tarfile.open(archive) as tar:
        for member in tar:
            if not member.isfile():
                continue
            d = json.load(tar.extractfile(member))["data"]
            if d["type"] != "Commander Deck":
                continue
            count, unknown = collections.Counter(), []
            boss = [c["identifiers"].get("scryfallOracleId") for c in d["commander"]]
            for c in d["mainBoard"]:
                oid = c["identifiers"].get("scryfallOracleId")
                if oid in index: count[index[oid]] += c["count"]
                else: unknown.append(c["name"])
            size = sum(count.values()) + len(boss)
            if unknown or not boss or any(b not in index for b in boss) or size != 100:
                skipped.append(f"{d['name']} ({size} cards known{', unknown: ' + ', '.join(unknown[:3]) if unknown else ''})")
                continue
            decks.append({"n": d["name"], "s": d["code"], "e": d["releaseDate"], "b": [index[b] for b in boss],
                          "c": [[k, n] for k, n in sorted(count.items())]})
    return sorted(decks, key=lambda d: (d["e"], d["n"])), sorted(skipped)


# ---------- checks ----------
def official_bans(page):
    """Card names listed one by one on Wizards' page. Group bans (ante, conspiracies...) are links, not names."""
    t = re.sub(r"<(script|style)[\s\S]*?</\1>", "", page)
    lines = [s.strip() for s in html.unescape(re.sub(r"<[^>]+>", "\n", t)).split("\n") if s.strip()]
    need("Commander Banned Cards" in lines, "Wizards' banned page changed shape")
    start = lines.index("Commander Banned Cards") + 1
    end = next((i for i in range(start, len(lines)) if lines[i].endswith("Banned Cards")), None)
    need(end, "Wizards' banned page changed shape")
    block = lines[start:end]
    first = next((i for i, s in enumerate(block) if s == "Ancestral Recall"), None)
    need(first is not None, "Wizards' banned page changed shape")
    return block[first:]


def check(cards, tags, links, text, precons, official, mtgjson, old):
    # Full names win: newer cards have halves called "Ancestral Recall" and "Channel".
    names = {f["n"]: c for c in cards for f in c.get("f", [])} | {c["n"]: c for c in cards}
    need(len({c["id"] for c in cards}) == len(cards), "duplicate card ids")
    missing = [n for n in official if not names.get(n, {}).get("ban")]
    need(not missing, f"banned by Wizards but not in our data: {missing}")
    ours = {c["n"] for c in cards if c.get("gc")}
    theirs = {n for n, c in mtgjson.items() if c[0].get("isGameChanger")}
    need(ours == theirs, f"Game Changers disagree: {sorted(ours ^ theirs)}")
    bans = {c["n"] for c in cards if c.get("ban")}
    other = {n for n, c in mtgjson.items() if c[0].get("legalities", {}).get("commander") == "Banned"}
    need(bans == other, f"banned lists disagree: {sorted(bans ^ other)}")
    need(len(links["combos"]) == len(text["rows"]), "combo files out of step")
    need(all(0 <= u[0] < len(cards) for c in links["combos"] for u in c[1]), "combo points at a missing card")
    counts = {"cards": len(cards), "tags": len(tags), "combos": len(links["combos"]), "precons": len(precons),
              "game_changers": len(ours), "banned": len(bans)}
    floors = {"cards": 30000, "tags": 3000, "combos": 100000, "precons": 150, "game_changers": 20, "banned": 40}
    for key, n in counts.items():
        need(n >= floors[key], f"only {n} {key}")
        before = old.get("counts", {}).get(key)
        if before and key in ("cards", "tags", "combos", "precons"):
            need(n >= before * (1 - MAX_SHRINK), f"{key} fell from {before} to {n}")
    return counts


# ---------- first printing ----------
def first_printed(cards, mtgjson, sets):
    """Card dates become the day a card first came out, not its newest reprint."""
    dates = {s["code"].upper(): s["released_at"] for s in sets}
    need(len(dates) > 500, "the set list is too short")
    first = {}
    for versions in mtgjson.values():
        for v in versions:
            found = [dates[p] for p in v.get("printings", []) if p in dates]
            key = v.get("identifiers", {}).get("scryfallOracleId")
            if found and key:
                first[key] = min(found + [first.get(key, "9999")])
    dated = 0
    for c in cards:
        if c["id"] in first and first[c["id"]] <= c["e"]:
            c["e"] = first[c["id"]]
            dated += 1
    need(dated > 0.9 * len(cards), f"only {dated} of {len(cards)} cards have a first printing")


# ---------- main ----------
def pack(chunks):
    """Gzip each chunk on its own and join them: the app reads one chunk without opening the rest."""
    blob, at = b"", [0]
    for c in chunks:
        blob += gzip.compress(json.dumps(c, ensure_ascii=False, separators=(",", ":")).encode(), 9, mtime=0)
        at.append(len(blob))
    return blob, at


def combo_packs(text, size=500):
    rows, words = text["rows"], text["words"]
    return pack([[[words[w] for w in r] for r in rows[i:i + size]] for i in range(0, len(rows), size)])


def write(out, files, manifest):
    out.mkdir(parents=True, exist_ok=True)
    blob, at = combo_packs(files.pop("combo-text"))
    target = f"combo-text-{hashlib.sha256(blob).hexdigest()[:12]}.bin"
    (out / target).write_bytes(blob)
    manifest["files"]["combo-text"] = {"file": target, "bytes": len(blob), "download": len(blob), "at": at, "rows": 500}
    for name, data in files.items():
        raw = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()
        target = f"{name}-{hashlib.sha256(raw).hexdigest()[:12]}.json"
        (out / target).write_bytes(raw)
        manifest["files"][name] = {"file": target, "bytes": len(raw), "download": len(gzip.compress(raw, 6))}
    # The manifest goes last: until then the app keeps reading the old set.
    tmp = out / "manifest.json.part"
    tmp.write_text(json.dumps(manifest, ensure_ascii=False))
    tmp.replace(out / "manifest.json")
    live = {f["file"] for f in manifest["files"].values()}
    for f in [*out.glob("*-????????????.json"), *out.glob("*-????????????.bin")]:
        if f.name not in live:
            f.unlink()


def run(cache, out, offline):
    cache.mkdir(parents=True, exist_ok=True)
    listing = cache / "scryfall-bulk.json"
    if not offline:
        listing.write_bytes(get("https://api.scryfall.com/bulk-data"))
    bulk = {b["type"]: b for b in json.loads(listing.read_text())["data"]}
    # A new day's file has a new name, so these are fetched only when changed.
    path = lambda kind: fetch(bulk[kind]["jsonl_download_uri"], cache / bulk[kind]["jsonl_download_uri"].rsplit("/", 1)[1], offline, 1e12)
    cards = make_cards(jsonl(path("oracle_cards")))
    index = {c["id"]: n for n, c in enumerate(cards)}
    tags = make_tags(jsonl(path("oracle_tags")), index)
    with gzip.open(fetch(SPELLBOOK, cache / "variants.json.gz", offline)) as f:
        book = json.load(f)
    links, text, left = make_combos(book["variants"], index)
    precons, skipped = make_precons(fetch(MTGJSON + "AllDeckFiles.tar.gz", cache / "decks.tar.gz", offline, PRECON_MAX_AGE), index)
    with gzip.open(fetch(MTGJSON + "AtomicCards.json.gz", cache / "AtomicCards.json.gz", offline)) as f:
        atomic = json.load(f)
    listing = cache / "sets.json"
    if not offline:
        listing.write_bytes(get("https://api.scryfall.com/sets"))
    first_printed(cards, atomic["data"], json.loads(listing.read_text())["data"])
    page = fetch(BANNED_PAGE, cache / "banned.html", offline).read_text(encoding="utf8")
    old = json.loads((out / "manifest.json").read_text()) if (out / "manifest.json").exists() else {}
    counts = check(cards, tags, links, text, precons, official_bans(page), atomic["data"], old)
    manifest = {
        "format": 1, "built": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"), "counts": counts,
        "pictures": {k: "https://cards.scryfall.io/" + v + "/{side}/{a}/{b}/{id}.webp?{stamp}" for k, v in SIZES.items()},
        "sources": [
            {"name": "Scryfall", "url": "https://scryfall.com", "date": bulk["oracle_cards"]["updated_at"]},
            {"name": "Commander Spellbook", "url": "https://commanderspellbook.com", "date": book["timestamp"]},
            {"name": "MTGJSON", "url": "https://mtgjson.com", "date": atomic["meta"]["date"]},
            {"name": "Wizards of the Coast banned list", "url": BANNED_PAGE, "date": None}],
        "left_out": {"combos": left, "precons": skipped}, "files": {}}
    write(out, {"cards": cards, "tags": tags, "combos": links, "combo-text": text, "precons": precons}, manifest)
    return manifest


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("--cache", type=Path, default=HERE / "cache")
    a.add_argument("--out", type=Path, default=HERE.parent / "data")
    a.add_argument("--offline", action="store_true", help="use only cached downloads")
    o = a.parse_args()
    try:
        m = run(o.cache, o.out, o.offline)
    except (BadData, OSError, KeyError, ValueError) as e:
        sys.exit(f"REFUSED, old data kept: {type(e).__name__}: {e}")
    print(json.dumps(m, indent=1, ensure_ascii=False))
