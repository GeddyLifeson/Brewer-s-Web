//! Commander Spellbook's combos, looked up by deck.

use crate::data::{mask, Data};
use crate::deck::Deck;
use crate::search::{matches, parse, Test};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Deserialize)]
pub struct Row(
    pub String,
    pub Vec<(u32, u32, String, u8)>,
    pub Vec<(u32, u32)>,
    pub Vec<u32>,
    pub String,
    pub f32,
    pub f32,
);

#[derive(Deserialize)]
struct File {
    combos: Vec<Row>,
    results: Vec<String>,
    needs: Vec<(String, Option<String>)>,
}

pub struct Combos {
    pub rows: Vec<Row>,
    pub results: Vec<String>,
    pub needs: Vec<(String, Option<Test>)>,
    by_card: Vec<Vec<u32>>,
    identity: Vec<u8>,
}

#[derive(Serialize, Clone)]
pub struct Found {
    /// Position in the combo file, to fetch the steps.
    pub i: u32,
    pub id: String,
    pub cards: Vec<u32>,
    pub missing: Vec<u32>,
    /// Kinds of card it still needs, when no single card is named.
    pub needs: Vec<String>,
    /// Cards already in the deck that fill a "kind of card" slot.
    pub fills: Vec<u32>,
    pub gives: Vec<String>,
    pub wins: bool,
    /// An endless loop, a lock or a win, as the bracket rules mean it.
    pub counts: bool,
    pub mana: f32,
    pub popularity: f32,
    pub zones: Vec<String>,
}

pub fn wins(gives: &str) -> bool {
    let g = gives.to_lowercase();
    g.contains("win the game") || g.contains("loses the game") || g.contains("lose the game")
        || ((g.contains("infinite") || g.contains("lethal"))
            && (g.contains("damage") || g.contains("lifeloss") || g.contains("mill") && !g.contains("self-mill") || g.contains("turns") || g.contains("combat phases") || g.contains("poison"))
            && !g.contains("to you"))
}

fn endless(gives: &str) -> bool {
    let g = gives.to_lowercase();
    g.contains("infinite") || g.contains("lock") || wins(gives)
}

impl Combos {
    pub fn new(d: &Data, json: &[u8]) -> Result<Combos, String> {
        let f: File = serde_json::from_slice(json).map_err(|e| format!("combos: {e}"))?;
        let mut by_card = vec![vec![]; d.cards.len()];
        for (i, r) in f.combos.iter().enumerate() {
            for c in &r.1 {
                by_card[c.0 as usize].push(i as u32);
            }
        }
        let needs = f
            .needs
            .into_iter()
            .map(|(n, q)| {
                let t = q.filter(|q| !q.is_empty()).map(|q| parse(d, &q)).filter(|q| q.problems.is_empty() && q.words.is_empty());
                (n, t.map(|q| q.test))
            })
            .collect();
        let identity = f.combos.iter().map(|r| mask(&r.4)).collect();
        Ok(Combos { rows: f.combos, results: f.results, needs, by_card, identity })
    }

    /// Combos with at most `away` cards missing, finished ones first.
    pub fn find(&self, d: &Data, deck: &Deck, away: usize, most: usize) -> Vec<Found> {
        let have: HashMap<u32, u32> = deck.all().fold(HashMap::new(), |mut m, (c, n)| {
            *m.entry(c).or_insert(0) += n;
            m
        });
        let open = deck.open(d);
        let commanders: HashSet<u32> = deck.commanders.iter().copied().collect();
        let mut hit: HashMap<u32, u32> = HashMap::new();
        for c in have.keys() {
            for i in &self.by_card[*c as usize] {
                *hit.entry(*i).or_insert(0) += 1;
            }
        }
        let mut filled: HashMap<u32, Vec<u32>> = HashMap::new();
        let mut out = vec![];
        for (i, n) in hit {
            let r = &self.rows[i as usize];
            let missing_cards = r.1.len() - n as usize;
            if missing_cards > away || self.identity[i as usize] & !open != 0 {
                continue;
            }
            if r.1.iter().any(|c| c.3 == 1 && !commanders.is_empty() && !commanders.contains(&c.0)) {
                continue;
            }
            if r.1.iter().any(|c| c.1 > 1 && have.get(&c.0).is_some_and(|h| *h < c.1)) {
                continue;
            }
            let (mut needs, mut fills) = (vec![], vec![]);
            for (k, count) in &r.2 {
                let list = filled.entry(*k).or_insert_with(|| match &self.needs[*k as usize].1 {
                    Some(t) => have.keys().copied().filter(|c| matches(d, *c, t)).collect(),
                    None => vec![],
                });
                let usable: Vec<u32> = list.iter().copied().filter(|c| !r.1.iter().any(|x| x.0 == *c)).collect();
                if (usable.len() as u32) < *count {
                    needs.push(self.needs[*k as usize].0.clone());
                } else {
                    let best = usable.into_iter().min_by(|a, b| {
                        d.cards[*a as usize].v.total_cmp(&d.cards[*b as usize].v).then(a.cmp(b))
                    });
                    fills.extend(best);
                }
            }
            if missing_cards + needs.len() > away {
                continue;
            }
            let gives: Vec<String> = r.3.iter().map(|g| self.results[*g as usize].clone()).collect();
            out.push(Found {
                i,
                id: r.0.clone(),
                cards: r.1.iter().map(|c| c.0).collect(),
                missing: r.1.iter().map(|c| c.0).filter(|c| !have.contains_key(c)).collect(),
                needs,
                fills,
                wins: gives.iter().any(|g| wins(g)),
                counts: gives.iter().any(|g| endless(g)),
                gives,
                mana: r.5,
                popularity: r.6,
                zones: r.1.iter().map(|c| c.2.clone()).collect(),
            });
        }
        out.sort_by(|a, b| {
            (a.missing.len() + a.needs.len())
                .cmp(&(b.missing.len() + b.needs.len()))
                .then(b.popularity.total_cmp(&a.popularity))
                .then(a.i.cmp(&b.i))
        });
        // Drop a combo when a smaller finished one inside it gives the same things.
        let done: Vec<(HashSet<u32>, HashSet<String>)> = out
            .iter()
            .filter(|f| f.missing.is_empty() && f.needs.is_empty())
            .map(|f| (f.cards.iter().chain(&f.fills).copied().collect(), f.gives.iter().cloned().collect()))
            .collect();
        out.retain(|f| {
            let mine: HashSet<u32> = f.cards.iter().chain(&f.fills).copied().collect();
            !done.iter().any(|(c, g)| c.len() < mine.len() && c.is_subset(&mine) && f.gives.iter().all(|x| g.contains(x)))
        });
        let finished = out.iter().filter(|f| f.missing.is_empty() && f.needs.is_empty()).count();
        out.truncate(finished.max(most));
        out
    }

    pub fn with(&self, card: u32, most: usize) -> Vec<u32> {
        let mut l = self.by_card[card as usize].clone();
        l.sort_by(|a, b| self.rows[*b as usize].6.total_cmp(&self.rows[*a as usize].6));
        l.truncate(most);
        l
    }
}

/// What tends to stop a combo, from what its cards are.
pub fn stoppers(d: &Data, f: &Found) -> Vec<String> {
    let mut out: Vec<&str> = vec![];
    let mut say = |s| {
        if !out.contains(&s) {
            out.push(s)
        }
    };
    for (c, zones) in f.cards.iter().zip(&f.zones).chain(f.fills.iter().map(|c| (c, EMPTY))) {
        let x = &d.facts[*c as usize];
        if x.creature && zones != "H" {
            say("Creature removal");
        } else if x.types.contains("artifact") {
            say("Artifact removal");
        } else if x.types.contains("enchantment") {
            say("Enchantment removal");
        }
        if !x.permanent {
            say("Counterspells");
        }
        if zones.contains('G') || x.text.contains("graveyard") || x.text.contains("persist") || x.text.contains("undying") {
            say("Graveyard hate, such as Rest in Peace");
        }
        if x.types.contains("artifact") && x.text.contains(": ") {
            say("Cards that turn off artifacts, such as Null Rod");
        }
        if x.creature && (x.text.contains("{t}:") || x.text.contains(": ")) {
            say("Cards that turn off creature abilities, such as Cursed Totem");
        }
        if x.creature && (x.text.contains("enters,") || x.text.contains(" enters")) {
            say("Cards that stop enter abilities, such as Torpor Orb");
        }
        if x.text.contains("search your library") {
            say("Cards that stop searching, such as Opposition Agent");
        }
        if x.text.contains("gain life") || x.text.contains("gains life") {
            say("Cards that stop life gain");
        }
    }
    out.into_iter().map(String::from).collect()
}
const EMPTY: &String = &String::new();
