"""Builds the lab's exam: 30 known combos, 30 near misses that are not combos.
Run: python3 make_requests.py DATA_DIR ENGINE_CARDS.json OUT_DIR"""
import json, sys, pathlib

YES = """Exquisite Blood+Sanguine Bond
Exquisite Blood+Vito, Thorn of the Dusk Rose
Bloodthirsty Conqueror+Sanguine Bond
Exquisite Blood+Enduring Tenacity
Exquisite Blood+Marauding Blight-Priest
Isochron Scepter@hand+Dramatic Reversal@hand+Sol Ring+Mind Stone
Gravecrawler+Phyrexian Altar+Diregraf Ghoul
Dualcaster Mage@hand+Twinflame@hand
Niv-Mizzet, Parun+Curiosity
Niv-Mizzet, Parun+Ophidian Eye
Basalt Monolith+Forsaken Monument
Basalt Monolith+Rings of Brighthearth
Basalt Monolith+Kinnan, Bonder Prodigy
Pitiless Plunderer+Ashnod's Altar+Reassembling Skeleton@graveyard
Pitiless Plunderer+Phyrexian Altar+Reassembling Skeleton@graveyard
Gravecrawler+Pitiless Plunderer+Viscera Seer+Diregraf Ghoul
Gravecrawler+Warren Soultrader+Blood Artist
Chatterfang, Squirrel General+Pitiless Plunderer
Heliod, Sun-Crowned+Walking Ballista
Peregrine Drake+Deadeye Navigator
Archaeomancer+Ghostly Flicker@hand+Peregrine Drake
Kiki-Jiki, Mirror Breaker+Zealous Conscripts
Kiki-Jiki, Mirror Breaker+Pestermite
Splinter Twin+Deceiver Exarch
Felidar Guardian+Saheeli Rai
Midnight Guard+Presence of Gond
Devoted Druid+Vizier of Remedies
Food Chain+Squee, the Immortal
Food Chain+Eternal Scourge
Palinchron+Deadeye Navigator
Blowfly Infestation+Nest of Scarabs+Blood Artist
Priest of Titania+Staff of Domination+Llanowar Elves+Elvish Mystic+Fyndhorn Elves+Elves of Deep Shadow
Scurry Oak+Ivy Lane Denizen
Worldgorger Dragon@graveyard+Animate Dead@hand
Aggravated Assault+Sword of Feast and Famine""".split("\n")

NO = """Sanguine Bond+Vito, Thorn of the Dusk Rose
Exquisite Blood+Soul Warden
Exquisite Blood+Impact Tremors
Kiki-Jiki, Mirror Breaker+Llanowar Elves
Kiki-Jiki, Mirror Breaker+Solemn Simulacrum
Splinter Twin+Mulldrifter
Basalt Monolith+Sol Ring
Basalt Monolith+Mana Vault
Grim Monolith+Rings of Brighthearth
Dualcaster Mage@hand+Lightning Bolt@hand
Dualcaster Mage@hand+Counterspell@hand
Niv-Mizzet, Parun+Rhystic Study
Niv-Mizzet, Parun+Propaganda
Gravecrawler+Viscera Seer
Gravecrawler+Ashnod's Altar
Reassembling Skeleton@graveyard+Phyrexian Altar
Reassembling Skeleton@graveyard+Viscera Seer
Pitiless Plunderer+Viscera Seer
Heliod, Sun-Crowned+Soul Warden
Walking Ballista+Hardened Scales
Saheeli Rai+Solemn Simulacrum
Felidar Guardian+Sun Titan
Midnight Guard+Llanowar Elves
Devoted Druid+Hardened Scales
Food Chain+Mulldrifter
Deadeye Navigator+Mulldrifter
Archaeomancer+Ghostly Flicker@hand
Staff of Domination+Sol Ring
Blood Artist+Zulaport Cutthroat+Viscera Seer
Sword of Feast and Famine+Llanowar Elves
Nest of Scarabs+Blood Artist
Soul Warden+Impact Tremors
Training Grounds+Basalt Monolith
Karn, Silver Golem+Sol Ring
Seedborn Muse+Staff of Domination""".split("\n")


def piece(text):
    name, _, zone = text.partition("@")
    p = {"name": name}
    if zone and zone != "exile_imprint":
        p["zone"] = zone
    return p


def main(data, engine_cards, out):
    data, out = pathlib.Path(data), pathlib.Path(out)
    files = json.load(open(data / "manifest.json"))["files"]
    cards = json.load(open(data / files["cards"]["file"]))
    cards = cards if isinstance(cards, list) else cards["cards"]
    combos = json.load(open(data / files["combos"]["file"]))["combos"]
    sets = {frozenset(x[0] for x in c[1]) for c in combos if not c[2]}
    index = {c["n"]: i for i, c in enumerate(cards)}
    for c in cards:
        index.setdefault(c["n"].split(" // ")[0], index[c["n"]])
    requests, names = [], {"Island", "Swamp", "Forest", "Mountain", "Plains", "Wastes", "Lightning Helix", "Opt", "Raise the Alarm", "Scar", "Mons's Goblin Raiders"}
    for want, lines in (("yes", YES), ("no", NO)):
        for line in lines:
            pieces = [piece(t) for t in line.split("+")]
            ids = frozenset(index[p["name"]] for p in pieces)
            known = any(s <= ids for s in sets)
            if want == "no" and known:
                print("DROPPED, Spellbook lists it:", line)
                continue
            if want == "yes" and not known:
                print("note, not a whole Spellbook entry:", line)
            requests.append({"id": f"{want}: {line}", "cards": pieces})
            names |= {p["name"] for p in pieces}
    live = json.load(open(engine_cards))
    part = {n.lower(): live[n.lower()] for n in names if n.lower() in live}
    print("missing from the engine:", sorted(n for n in names if n.lower() not in part))
    out.mkdir(parents=True, exist_ok=True)
    json.dump(part, open(out / "exam-cards.json", "w"))
    json.dump(requests, open(out / "exam.json", "w"), indent=1)
    print(sum(r["id"][0] == "y" for r in requests), "combos,", sum(r["id"][0] == "n" for r in requests), "others")


main(*sys.argv[1:])
