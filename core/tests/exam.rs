//! Checks against the real card files in ../data. Skipped when they are not there.
use brewers_core::{combos::Combos, deck::Deck, numbers, search, suggest, Core};
use std::sync::OnceLock;

fn core() -> Option<&'static Core> {
    static C: OnceLock<Option<Core>> = OnceLock::new();
    C.get_or_init(|| {
        let m: serde_json::Value = serde_json::from_slice(&std::fs::read("../data/manifest.json").ok()?).ok()?;
        let get = |k: &str| std::fs::read(format!("../data/{}", m["files"][k]["file"].as_str().unwrap())).unwrap();
        let mut c = Core::new(&get("cards"), &get("tags")).unwrap();
        c.co = Some(Combos::new(&c.d, &get("combos")).unwrap());
        Some(c)
    })
    .as_ref()
}

fn precons() -> Vec<(String, Deck)> {
    let m: serde_json::Value = serde_json::from_slice(&std::fs::read("../data/manifest.json").unwrap()).unwrap();
    let all: serde_json::Value = serde_json::from_slice(&std::fs::read(format!("../data/{}", m["files"]["precons"]["file"].as_str().unwrap())).unwrap()).unwrap();
    all.as_array().unwrap().iter().map(|p| {
        let deck = Deck { commanders: serde_json::from_value(p["b"].clone()).unwrap(), cards: serde_json::from_value(p["c"].clone()).unwrap(), ..Default::default() };
        let mut deck = deck;
        deck.cards.retain(|c| !deck.commanders.contains(&c.0));
        (p["n"].as_str().unwrap().to_string(), deck)
    }).collect()
}

#[test]
fn searches_find_what_people_mean() {
    let Some(c) = core() else { return };
    let (mut all, mut missed) = (0, vec![]);
    for line in include_str!("searches.txt").lines().filter(|l| !l.starts_with('#') && !l.is_empty()) {
        let (text, want) = line.rsplit_once(" = ").unwrap();
        let found = search::search(&c.d, &c.w, text, None, "best", 0, 60);
        assert!(found.problems.is_empty(), "{text}: {:?}", found.problems);
        all += 1;
        let lost: Vec<&str> = want.split("; ").filter(|w| !found.cards.iter().any(|i| c.d.cards[*i as usize].n == *w)).collect();
        if !lost.is_empty() {
            missed.push(format!("{text}: no {} in {} ({:?}); first: {:?}", lost.join(", "), found.total, found.read, found.cards.iter().take(4).map(|i| &c.d.cards[*i as usize].n).collect::<Vec<_>>()));
        }
    }
    println!("{} of {all} searches right", all - missed.len());
    assert!(missed.is_empty(), "{}", missed.join("\n"));
}

#[test]
fn every_precon_survives_export_and_import() {
    let Some(c) = core() else { return };
    for (name, deck) in precons() {
        let line = |i: u32, n: u32| format!("{n} {}\n", c.d.cards[i as usize].n);
        let text = format!("Commander\n{}\nDeck\n{}", deck.commanders.iter().map(|i| line(*i, 1)).collect::<String>(), deck.cards.iter().map(|(i, n)| line(*i, *n)).collect::<String>());
        let back = brewers_core::deck::import(&c.d, &text);
        assert!(back.problems.is_empty(), "{name}: {:?}", back.problems.iter().map(|p| &p.line).collect::<Vec<_>>());
        assert_eq!(back.commanders, deck.commanders, "{name}");
        let (mut a, mut b) = (back.cards, deck.cards);
        a.sort();
        b.sort();
        assert_eq!(a, b, "{name}");
    }
}

/// The web finds every Spellbook combo in a deck: compared with a plain full scan.
#[test]
fn every_complete_combo_is_found() {
    let Some(c) = core() else { return };
    let co = c.co.as_ref().unwrap();
    let mut total = 0;
    for (name, deck) in precons() {
        let have: std::collections::HashMap<u32, u32> = deck.all().collect();
        let open = deck.identity(&c.d);
        let plain: std::collections::HashSet<&str> = co.rows.iter().filter(|r| {
            r.2.is_empty() && r.1.iter().all(|x| have.get(&x.0).is_some_and(|n| *n >= x.1) && (x.3 == 0 || deck.commanders.contains(&x.0)))
                && brewers_core::data::mask(&r.4) & !open == 0
        }).map(|r| r.0.as_str()).collect();
        let found = co.find(&c.d, &deck, 0, 10000);
        let ids: std::collections::HashSet<&str> = found.iter().map(|f| f.id.as_str()).collect();
        for id in &plain {
            // A bigger combo is left out only when a smaller one gives the same.
            if !ids.contains(id) {
                let r = co.rows.iter().find(|r| r.0 == *id).unwrap();
                let mine: Vec<u32> = r.1.iter().map(|x| x.0).collect();
                assert!(found.iter().any(|f| f.cards.len() < mine.len() && f.cards.iter().chain(&f.fills).all(|x| mine.contains(x))), "{name} misses {id}");
            }
        }
        total += plain.len();
    }
    println!("{total} combos checked");
    assert!(total > 50);
}

#[test]
fn odds_match_known_values() {
    // From the standard hypergeometric formula, worked out separately in Python's fractions.
    let near = |a: f64, b: f64| assert!((a - b).abs() < 1e-9, "{a} is not {b}");
    for line in include_str!("odds.txt").lines() {
        let p: Vec<f64> = line.split(' ').map(|x| x.parse().unwrap()).collect();
        near(numbers::at_least(p[0] as u32, p[1] as u32, p[2] as u32, p[3] as u32), p[4]);
    }
}

#[test]
fn precons_read_as_bracket_two_or_say_why() {
    let Some(c) = core() else { return };
    let mut count = [0; 6];
    for (name, deck) in precons() {
        let a = suggest::analyze(&c.d, &c.m, c.co.as_ref(), &deck, 0, 100);
        let v = serde_json::to_value(&a).unwrap();
        let b = v["bracket"]["rules"].as_u64().unwrap() as usize;
        count[b] += 1;
        assert!(b == 2 || !v["bracket"]["reasons"].as_array().unwrap().is_empty(), "{name}");
        // Old precons may hold a card that was banned later, and one list in the source has a card twice.
        assert!(v["problems"].as_array().unwrap().iter().all(|p| p["text"] == "Banned in Commander" || name == "Upgrades Unleashed"), "{name}: {}", v["problems"]);
        assert_eq!(v["size"], 100, "{name}");
    }
    println!("precons by bracket {count:?}");
}
