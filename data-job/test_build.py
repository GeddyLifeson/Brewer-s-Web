import json, tempfile, unittest
from pathlib import Path
import gzip
import build as b

ID = "8ee443cc-e17a-493b-9c93-1f9e141a30e4"


def pics(side="front", stamp=5):
    return {s: f"https://cards.scryfall.io/{s}/{side}/8/e/{ID}.webp?{stamp}" for s in b.SIZES.values()}


def card(oid, name, legal="legal", **more):
    return {"oracle_id": oid, "name": name, "legalities": {"commander": legal}, "color_identity": [], "rarity": "rare",
            "set": "tst", "released_at": "2020-01-01", "image_uris": pics(), "cmc": 1.0, "colors": [], **more}


def variant(vid, oids, status="OK", legal=True):
    return {"id": vid, "status": status, "legalities": {"commander": legal}, "identity": "U", "description": "Do it.",
            "uses": [{"card": {"oracleId": o}, "quantity": 1, "zoneLocations": ["B"], "mustBeCommander": False} for o in oids],
            "requires": [], "produces": [{"feature": {"name": "Win"}}]}


class Cards(unittest.TestCase):
    def test_keeps_legal_and_banned_only(self):
        got = b.make_cards([card("b", "B"), card("a", "A", "banned"), card("c", "C", "not_legal")])
        self.assertEqual([(c["n"], c.get("ban")) for c in got], [("A", 1), ("B", None)])

    def test_two_sided_card_marks_back_picture(self):
        c = card("a", "F // K", card_faces=[{"name": "F", "image_uris": pics()}, {"name": "K", "image_uris": pics("back")}])
        del c["image_uris"]
        self.assertEqual(b.make_cards([c])[0]["ib"], 1)

    def test_changed_picture_links_are_refused(self):
        c = card("a", "A"); c["image_uris"][b.SIZES["small"]] = "https://elsewhere.example/x.webp"
        with self.assertRaises(b.BadData): b.make_cards([c])


class Combos(unittest.TestCase):
    def test_leaves_out_unusable_and_says_why(self):
        links, text, left = b.make_combos(
            [variant("1", ["a", "b"]), variant("2", ["a"], status="E"), variant("3", ["a"], legal=False), variant("4", ["zz"])], {"a": 0, "b": 1})
        self.assertEqual([c[0] for c in links["combos"]], ["1"])
        self.assertEqual(links["combos"][0][1], [[0, 1, "B", 0], [1, 1, "B", 0]])
        self.assertEqual(text["words"][text["rows"][0][3]], "Do it.")
        self.assertEqual(sum(left.values()), 3)


class Bans(unittest.TestCase):
    page = "<p>Commander Banned Cards</p><li>9 cards for ante</li><li>Ancestral Recall</li><li>Yawgmoth&#39;s Bargain</li><p>Pauper Banned Cards</p><li>Atog</li>"

    def test_reads_only_commander_names(self):
        self.assertEqual(b.official_bans(self.page), ["Ancestral Recall", "Yawgmoth's Bargain"])

    def test_changed_page_is_refused(self):
        with self.assertRaises(b.BadData): b.official_bans("<p>Hello</p>")


class Checks(unittest.TestCase):
    def setUp(self):
        self.cards = [{"id": str(n), "n": f"Card {n}"} for n in range(30000)]
        for c in self.cards[:20]: c["gc"] = 1
        for c in self.cards[20:60]: c["ban"] = 1
        self.atomic = {c["n"]: [{"isGameChanger": bool(c.get("gc")), "legalities": {"commander": "Banned" if c.get("ban") else "Legal"}}] for c in self.cards}
        self.links = {"combos": [["x", [[0, 1, "B", 0]]]] * 100000}
        self.args = dict(tags=[0] * 3000, links=self.links, text={"rows": [0] * 100000}, precons=[0] * 150, official=["Card 20"], old={})

    def go(self, **k):
        return b.check(self.cards, mtgjson=self.atomic, **{**self.args, **k})

    def test_good_data_passes(self):
        self.assertEqual(self.go()["banned"], 40)

    def test_half_named_like_a_banned_card_does_not_hide_it(self):
        self.cards[100]["f"] = [{"n": "Card 20"}]
        self.go()

    def test_refusals(self):
        with self.assertRaises(b.BadData): self.go(official=["Card 5"])
        with self.assertRaises(b.BadData): self.go(old={"counts": {"cards": 31000}})
        with self.assertRaises(b.BadData): self.go(links={"combos": [["x", [[99999, 1, "B", 0]]]] * 100000})
        self.cards[0].pop("gc"); self.cards[70]["gc"] = 1
        with self.assertRaises(b.BadData): self.go()


class Writing(unittest.TestCase):
    def test_replaces_old_files_and_keeps_manifest_right(self):
        with tempfile.TemporaryDirectory() as d:
            d = Path(d)
            for value in (1, 2): b.write(d, {"cards": [value], "combo-text": {"rows": [[0, 1]] * 501, "words": ["a", "b"]}}, {"files": {}})
            m = json.loads((d / "manifest.json").read_text())
            self.assertEqual(json.loads((d / m["files"]["cards"]["file"]).read_text()), [2])
            steps = m["files"]["combo-text"]
            last = (d / steps["file"]).read_bytes()[steps["at"][1]:steps["at"][2]]
            self.assertEqual(json.loads(gzip.decompress(last)), [["a", "b"]])
            self.assertEqual(len(list(d.iterdir())), 3)


class FirstPrinted(unittest.TestCase):
    def test_reprint_gets_its_first_date(self):
        sets = [{"code": f"s{n}", "released_at": "2020-01-01"} for n in range(600)] + [{"code": "tmp", "released_at": "1997-10-14"}]
        cards = [{"id": "x", "e": "2024-01-01"}]
        b.first_printed(cards, {"Propaganda": [{"printings": ["S1", "TMP"], "identifiers": {"scryfallOracleId": "x"}}]}, sets)
        self.assertEqual(cards[0]["e"], "1997-10-14")
        with self.assertRaises(b.BadData):
            b.first_printed(cards, {}, sets)


if __name__ == "__main__":
    unittest.main()
