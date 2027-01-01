"""Blind exam: popular two-card Spellbook combos picked by a fixed seed, and games between precons.

  python3 -I lab/tests/make_blind.py DATA_DIR ENGINE_CARDS OUT
"""
import json, random, sys
from pathlib import Path
data, out = Path(sys.argv[1]), Path(sys.argv[3])
m = json.loads((data / "manifest.json").read_text())["files"]
load = lambda k: json.loads((data / m[k]["file"]).read_text())
cards, book, precons = load("cards"), load("combos"), load("precons")
engine = json.loads(Path(sys.argv[2]).read_text())
HELP = ["Island", "Swamp", "Forest", "Mountain", "Plains", "Wastes", "Lightning Helix", "Opt", "Raise the Alarm", "Scar", "Mons's Goblin Raiders"]
face = lambda i: cards[i]["n"].split(" // ")[0]
random.seed(7)
zone = {"B": None, "H": "hand", "G": "graveyard", "E": "exile", "C": None, "L": "library"}
endless = {n for n, r in enumerate(book["results"]) if r.lower().startswith("infinite")}
two = [c for c in book["combos"] if len(c[1]) == 2 and not c[2] and c[6] > 300 and endless & set(c[3])]
ask = []
for c in random.sample(two, 80):
    ask.append({"id": "yes: " + "+".join(face(x[0]) for x in c[1]), "cards": [{"name": face(x[0]), **({"zone": zone[x[2][0]]} if zone[x[2][0]] else {})} for x in c[1]]})
need = {n.lower() for n in HELP} | {p["name"].lower() for r in ask for p in r["cards"]}
(out / "blind").mkdir(exist_ok=True); (out / "games").mkdir(exist_ok=True)
pick = lambda names: {k: v for k, v in engine.items() if k in names or v.get("name", "").lower() in names}
(out / "blind/cards.json").write_text(json.dumps(pick(need)))
(out / "blind/ask.json").write_text(json.dumps(ask))
games, need = [], {"wastes", "island"}
for n in range(100):
    a, b = random.sample(precons, 2)
    side = lambda p: ([face(i) for i in p["b"]], [face(i) for i, k in p["c"] if i not in p["b"] for _ in range(k)])
    (ca, ma), (cb, mb) = side(a), side(b)
    need |= {x.lower() for x in ca + ma + cb + mb}
    games.append({"id": f"{a['n']} v {b['n']}", "commander": ca, "main": ma, "other": mb, "other_commander": cb, "seed": n})
(out / "games/cards.json").write_text(json.dumps(pick(need)))
(out / "games/ask.json").write_text(json.dumps(games))
print(len(two), "to pick from;", len(ask), "combos,", len(games), "games")
