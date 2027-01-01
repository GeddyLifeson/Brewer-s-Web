//! Cards and tags as the rest of the engine sees them.

use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

#[derive(Deserialize, Serialize, Clone, Debug, Default)]
pub struct Face {
    #[serde(default)]
    pub n: String,
    #[serde(default)]
    pub m: String,
    #[serde(default)]
    pub y: String,
    #[serde(default)]
    pub x: String,
    #[serde(default)]
    pub p: Option<String>,
    #[serde(default)]
    pub t: Option<String>,
}

#[derive(Deserialize, Serialize, Clone, Debug, Default)]
pub struct Card {
    pub id: String,
    pub n: String,
    #[serde(default)]
    pub m: String,
    #[serde(default)]
    pub y: String,
    #[serde(default)]
    pub x: String,
    #[serde(default)]
    pub p: Option<String>,
    #[serde(default)]
    pub t: Option<String>,
    #[serde(default)]
    pub v: f32,
    #[serde(default)]
    pub c: String,
    #[serde(default)]
    pub co: String,
    #[serde(default)]
    pub r: String,
    #[serde(default)]
    pub s: String,
    #[serde(default)]
    pub e: String,
    #[serde(default)]
    pub i: String,
    #[serde(default)]
    pub it: u64,
    #[serde(default, deserialize_with = "truthy")]
    pub ib: bool,
    #[serde(default)]
    pub k: Vec<String>,
    #[serde(default)]
    pub pm: String,
    #[serde(default)]
    pub pr: Option<u32>,
    #[serde(default)]
    pub f: Vec<Face>,
    #[serde(default, deserialize_with = "truthy")]
    pub gc: bool,
    #[serde(default, deserialize_with = "truthy")]
    pub ban: bool,
}

fn truthy<'de, D: serde::Deserializer<'de>>(d: D) -> Result<bool, D::Error> {
    Ok(match serde_json::Value::deserialize(d)? {
        serde_json::Value::Bool(b) => b,
        serde_json::Value::Number(n) => n.as_f64() != Some(0.0),
        _ => false,
    })
}

#[derive(Deserialize, Clone, Debug)]
pub struct Tag {
    pub s: String,
    #[serde(default)]
    pub n: String,
    #[serde(default)]
    pub d: Option<String>,
    #[serde(default)]
    pub a: Vec<String>,
    #[serde(default)]
    pub p: Vec<usize>,
    #[serde(default)]
    pub c: Vec<u32>,
}

/// Things about a card that are asked often, worked out once.
#[derive(Clone, Default)]
pub struct Facts {
    pub text: String,
    pub types: String,
    pub identity: u8,
    pub colors: u8,
    pub power: Option<f32>,
    pub toughness: Option<f32>,
    pub land: bool,
    pub creature: bool,
    pub permanent: bool,
    pub commander: bool,
    pub basic: bool,
    pub pips: [u8; 5],
    pub makes: [bool; 6],
    /// 0 = nobody plays it, 1 = everybody does.
    pub popularity: f32,
}

pub struct Data {
    pub cards: Vec<Card>,
    pub facts: Vec<Facts>,
    pub tags: Vec<Tag>,
    pub tag_index: HashMap<String, usize>,
    /// Per card, its tags and everything those tags sit under, sorted.
    pub card_tags: Vec<Vec<u16>>,
    pub names: HashMap<String, u32>,
    pub by_id: HashMap<String, u32>,
    grams: HashMap<[u8; 3], Vec<u32>>,
}

pub const COLORS: [char; 5] = ['W', 'U', 'B', 'R', 'G'];

pub fn mask(text: &str) -> u8 {
    COLORS.iter().enumerate().filter(|(_, c)| text.contains(**c)).map(|(i, _)| 1 << i).sum()
}

/// Lower case, plain letters, single spaces.
pub fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for ch in text.chars() {
        let ch = ch.to_lowercase().next().unwrap_or(ch);
        match ch {
            'à' | 'á' | 'â' | 'ã' | 'ä' | 'å' => out.push('a'),
            'è' | 'é' | 'ê' | 'ë' => out.push('e'),
            'ì' | 'í' | 'î' | 'ï' => out.push('i'),
            'ò' | 'ó' | 'ô' | 'õ' | 'ö' => out.push('o'),
            'ù' | 'ú' | 'û' | 'ü' => out.push('u'),
            'ñ' => out.push('n'),
            'æ' => out.push_str("ae"),
            '\'' | '’' | '"' | ',' | '.' | '!' | '?' | ':' | '®' => {}
            c if c.is_alphanumeric() => out.push(c),
            _ => {
                if !out.ends_with(' ') && !out.is_empty() {
                    out.push(' ')
                }
            }
        }
    }
    out.trim_end().to_string()
}

fn number(s: &Option<String>) -> Option<f32> {
    s.as_ref().map(|s| s.trim_matches(|c: char| !c.is_ascii_digit()).parse().unwrap_or(0.0))
}

pub fn pips(cost: &str) -> [u8; 5] {
    let mut out = [0; 5];
    for sym in cost.split('{').skip(1) {
        let sym = sym.split('}').next().unwrap_or("");
        // A hybrid symbol can be paid with either colour, so it is not a hard need.
        if sym.len() == 1 {
            if let Some(i) = COLORS.iter().position(|c| sym.starts_with(*c)) {
                out[i] += 1;
            }
        }
    }
    out
}

impl Data {
    pub fn new(cards_json: &[u8], tags_json: &[u8]) -> Result<Data, String> {
        let cards: Vec<Card> = serde_json::from_slice(cards_json).map_err(|e| format!("cards: {e}"))?;
        let tags: Vec<Tag> = serde_json::from_slice(tags_json).map_err(|e| format!("tags: {e}"))?;
        let most = cards.iter().filter_map(|c| c.pr).max().unwrap_or(1) as f32;
        let mut names = HashMap::new();
        let mut by_id = HashMap::new();
        for (i, c) in cards.iter().enumerate() {
            by_id.insert(c.id.clone(), i as u32);
            names.insert(plain(&c.n), i as u32);
        }
        // Half names only where no card has that full name.
        for (i, c) in cards.iter().enumerate() {
            for half in c.n.split(" // ").map(plain).chain(c.f.iter().map(|f| plain(&f.n))) {
                names.entry(half).or_insert(i as u32);
            }
        }
        let facts: Vec<Facts> = cards.iter().map(|c| facts(c, most)).collect();
        let mut card_tags: Vec<Vec<u16>> = vec![vec![]; cards.len()];
        for (i, tag) in tags.iter().enumerate() {
            let mut all = vec![i];
            let mut seen: HashSet<usize> = [i].into();
            while let Some(t) = all.pop() {
                for c in &tag.c {
                    card_tags[*c as usize].push(t as u16);
                }
                for p in &tags[t].p {
                    if seen.insert(*p) {
                        all.push(*p);
                    }
                }
            }
        }
        for list in &mut card_tags {
            list.sort_unstable();
            list.dedup();
        }
        let tag_index = tags.iter().enumerate().map(|(i, t)| (t.s.clone(), i)).collect();
        let mut grams: HashMap<[u8; 3], Vec<u32>> = HashMap::new();
        for (name, i) in &names {
            for g in three(name) {
                grams.entry(g).or_default().push(*i);
            }
        }
        for list in grams.values_mut() {
            list.sort_unstable();
            list.dedup();
        }
        Ok(Data { cards, facts, tags, tag_index, card_tags, names, by_id, grams })
    }

    pub fn tag(&self, slug: &str) -> Option<u16> {
        self.tag_index.get(slug).map(|i| *i as u16)
    }

    pub fn has(&self, card: u32, tag: u16) -> bool {
        self.card_tags[card as usize].binary_search(&tag).is_ok()
    }

    pub fn has_slug(&self, card: u32, slug: &str) -> bool {
        self.tag(slug).is_some_and(|t| self.has(card, t))
    }

    pub fn find(&self, name: &str) -> Option<u32> {
        let p = plain(name);
        self.names.get(&p).copied().or_else(|| {
            let (front, _) = name.split_once('/')?;
            self.names.get(&plain(front)).copied()
        })
    }

    /// The closest card names, best first.
    pub fn guess(&self, name: &str, most: usize) -> Vec<u32> {
        let want = plain(name);
        let grams = three(&want);
        let mut hits: HashMap<u32, u32> = HashMap::new();
        for g in &grams {
            for i in self.grams.get(g).into_iter().flatten() {
                *hits.entry(*i).or_insert(0) += 1;
            }
        }
        let mut list: Vec<(f32, u32)> = hits
            .into_iter()
            .filter(|(_, n)| *n as usize * 3 >= grams.len())
            .map(|(i, _)| {
                let c = &self.cards[i as usize];
                let near = c
                    .n
                    .split(" // ")
                    .chain([c.n.as_str()])
                    .map(|n| distance(&want, &plain(n)))
                    .min()
                    .unwrap_or(99);
                (near as f32 - self.facts[i as usize].popularity * 0.5, i)
            })
            .collect();
        list.sort_by(|a, b| a.0.total_cmp(&b.0));
        let limit = (want.len() as f32 * 0.4).max(2.0);
        list.into_iter().filter(|(d, _)| *d <= limit).take(most).map(|(_, i)| i).collect()
    }
}

fn three(text: &str) -> Vec<[u8; 3]> {
    let padded = format!("  {text} ");
    let b = padded.as_bytes();
    let mut out: Vec<[u8; 3]> = b.windows(3).map(|w| [w[0], w[1], w[2]]).collect();
    out.sort_unstable();
    out.dedup();
    out
}

pub fn distance(a: &str, b: &str) -> usize {
    let (a, b): (Vec<char>, Vec<char>) = (a.chars().collect(), b.chars().collect());
    let mut row: Vec<usize> = (0..=b.len()).collect();
    let mut last = row.clone();
    let mut before = row.clone();
    for i in 1..=a.len() {
        std::mem::swap(&mut before, &mut last);
        std::mem::swap(&mut last, &mut row);
        row[0] = i;
        for j in 1..=b.len() {
            let cost = usize::from(a[i - 1] != b[j - 1]);
            row[j] = (last[j] + 1).min(row[j - 1] + 1).min(last[j - 1] + cost);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                row[j] = row[j].min(before[j - 2] + 1);
            }
        }
    }
    row[b.len()]
}

fn facts(c: &Card, most: f32) -> Facts {
    let mut text = c.x.to_lowercase();
    let mut types = c.y.to_lowercase();
    for f in &c.f {
        if !f.x.is_empty() && !c.x.contains(&f.x) {
            text.push('\n');
            text.push_str(&f.x.to_lowercase());
        }
        if types.is_empty() || !types.contains(&f.y.to_lowercase()) {
            types.push_str(" // ");
            types.push_str(&f.y.to_lowercase());
        }
    }
    let front = types.split(" // ").find(|s| !s.trim().is_empty()).unwrap_or("").to_string();
    let creature = front.contains("creature");
    let legendary = front.contains("legendary");
    let cost = if c.m.is_empty() { c.f.first().map(|f| f.m.clone()).unwrap_or_default() } else { c.m.clone() };
    let mut makes = [false; 6];
    for (i, k) in "WUBRGC".chars().enumerate() {
        makes[i] = c.pm.contains(k);
    }
    let power = number(&c.p.clone().or_else(|| c.f.first().and_then(|f| f.p.clone())));
    let toughness = number(&c.t.clone().or_else(|| c.f.first().and_then(|f| f.t.clone())));
    let crewed = front.contains("vehicle") || front.contains("spacecraft");
    Facts {
        identity: mask(&c.c),
        colors: mask(&c.co),
        land: front.contains("land"),
        creature,
        permanent: !front.contains("instant") && !front.contains("sorcery"),
        commander: !c.ban
            && ((legendary && (creature || (crewed && power.is_some()) || front.contains("background")))
                || text.contains("can be your commander")),
        basic: front.contains("basic") && front.contains("land"),
        pips: pips(&cost),
        makes,
        power,
        toughness,
        popularity: c.pr.map(|r| 1.0 - (r as f32 / most).powf(0.35)).unwrap_or(0.0).clamp(0.0, 1.0),
        text,
        types,
    }
}
