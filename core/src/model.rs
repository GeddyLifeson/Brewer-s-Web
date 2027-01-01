//! What each card makes and wants, and how cards link up.

use crate::data::Data;
use crate::search::{matches, parse, Test};
use serde::Serialize;
use std::collections::HashMap;

pub struct Engine {
    pub id: String,
    pub name: String,
    pub maker: String,
    pub wanter: String,
    /// How telling a link of this kind is: rare makers and wanters say more.
    pub strength: f32,
}

pub struct Role {
    pub id: String,
    pub name: String,
    pub usual: u32,
    pub fine: Vec<(String, String)>,
}

pub struct Model {
    pub engines: Vec<Engine>,
    pub makes: Vec<u64>,
    pub wants: Vec<u64>,
    pub multiplies: Vec<u64>,
    pub clashes: Vec<u64>,
    pub kinds: Vec<String>,
    pub kind_of: Vec<Vec<u16>>,
    pub kind_wanted: Vec<Vec<u16>>,
    pub kind_strength: Vec<f32>,
    pub roles: Vec<Role>,
    pub role_bits: Vec<u32>,
    pub fine_bits: Vec<u64>,
}

fn fill<T: Copy + std::ops::BitOrAssign>(d: &Data, test: &Test, out: &mut [T], bit: T) -> usize {
    let mut n = 0;
    for i in 0..d.cards.len() as u32 {
        if matches(d, i, test) {
            out[i as usize] |= bit;
            n += 1;
        }
    }
    n
}

fn read(d: &Data, text: &str, bad: &mut Vec<String>) -> Test {
    let q = parse(d, text);
    bad.extend(q.problems);
    bad.extend(q.words);
    q.test
}

impl Model {
    pub fn new(d: &Data) -> (Model, Vec<String>) {
        let n = d.cards.len();
        let mut bad = vec![];
        let mut m = Model {
            engines: vec![],
            makes: vec![0; n],
            wants: vec![0; n],
            multiplies: vec![0; n],
            clashes: vec![0; n],
            kinds: vec![],
            kind_of: vec![vec![]; n],
            kind_wanted: vec![vec![]; n],
            kind_strength: vec![],
            roles: vec![],
            role_bits: vec![0; n],
            fine_bits: vec![0; n],
        };
        let at = |m: &Model, id: &str| m.engines.iter().position(|e| e.id == id);
        for line in include_str!("../rules/engines.txt").lines().filter(|l| !l.starts_with('#') && !l.is_empty()) {
            let parts: Vec<&str> = line.split(" | ").collect();
            if let Some(id) = parts[0].strip_prefix("x ") {
                let k = at(&m, id).expect("multiplier names an engine");
                let t = read(d, parts[1], &mut bad);
                fill(d, &t, &mut m.multiplies, 1 << k);
            } else if let Some(id) = parts[0].strip_prefix("! ") {
                let k = at(&m, id).expect("clash names an engine");
                let t = read(d, parts[1], &mut bad);
                fill(d, &t, &mut m.clashes, 1 << k);
            } else {
                let bit = 1u64 << m.engines.len();
                let (a, b) = (read(d, parts[3], &mut bad), read(d, parts[5], &mut bad));
                let (x, y) = (fill(d, &a, &mut m.makes, bit), fill(d, &b, &mut m.wants, bit));
                let rare = |k: usize| (n as f32 / k.max(1) as f32).ln() / 8.0;
                m.engines.push(Engine {
                    id: parts[0].into(),
                    name: parts[1].into(),
                    maker: parts[2].into(),
                    wanter: parts[4].into(),
                    strength: (rare(x) * 0.45 + rare(y) * 0.55).clamp(0.1, 1.0),
                });
            }
        }
        let mut fine = 0u32;
        for line in include_str!("../rules/roles.txt").lines().filter(|l| !l.starts_with('#') && !l.is_empty()) {
            let parts: Vec<&str> = line.trim_start_matches("> ").split(" | ").collect();
            if line.starts_with('>') {
                let t = read(d, parts[2], &mut bad);
                fill(d, &t, &mut m.fine_bits, 1u64 << fine);
                fine += 1;
                m.roles.last_mut().unwrap().fine.push((parts[0].into(), parts[1].into()));
            } else {
                let t = read(d, parts[3], &mut bad);
                fill(d, &t, &mut m.role_bits, 1u32 << m.roles.len());
                m.roles.push(Role { id: parts[0].into(), name: parts[1].into(), usual: parts[2].parse().unwrap(), fine: vec![] });
            }
        }
        m.tribes(d);
        (m, bad)
    }

    /// Creature types: who is one, and who cares.
    fn tribes(&mut self, d: &Data) {
        let mut count: HashMap<String, Vec<u32>> = HashMap::new();
        for (i, f) in d.facts.iter().enumerate() {
            for face in f.types.split(" // ") {
                if !face.contains("creature") {
                    continue;
                }
                if let Some((_, subs)) = face.split_once('—') {
                    for s in subs.split_whitespace() {
                        count.entry(s.to_string()).or_default().push(i as u32);
                    }
                }
            }
        }
        let mut kinds: Vec<(String, Vec<u32>)> = count.into_iter().filter(|(_, l)| l.len() >= 5).collect();
        kinds.sort();
        let plural = |s: &str| match s {
            "elf" => "elves".to_string(),
            "wolf" => "wolves".to_string(),
            "werewolf" => "werewolves".to_string(),
            "dwarf" => "dwarves".to_string(),
            "fungus" => "fungi".to_string(),
            "mouse" => "mice".to_string(),
            "merfolk" | "kithkin" | "treefolk" => s.to_string(),
            _ if s.ends_with('y') && !s.ends_with("ey") => format!("{}ies", &s[..s.len() - 1]),
            _ if s.ends_with("ch") || s.ends_with('x') || s.ends_with("sh") => format!("{s}es"),
            _ => format!("{s}s"),
        };
        for (k, (name, list)) in kinds.iter().enumerate() {
            let tag = d.tag(&format!("typal-{name}"));
            let mut wanted = 0;
            let many = plural(name);
            let phrases = [
                format!("{many} you control"), format!("other {many}"), format!("{name} spell"), format!("{name} creature card"),
                format!("{name} card"), format!("{name} you control"), format!("another {name}"), format!("sacrifice a {name}"),
                format!("number of {many}"), format!("tap an untapped {name}"), format!("choose a {name}"),
            ];
            for i in 0..d.cards.len() {
                let yes = tag.is_some_and(|t| d.has(i as u32, t))
                    || (d.facts[i].text.contains(name.as_str()) && phrases.iter().any(|p| has_word(&d.facts[i].text, p)));
                if yes {
                    self.kind_wanted[i].push(k as u16);
                    wanted += 1;
                }
            }
            for i in list {
                self.kind_of[*i as usize].push(k as u16);
            }
            let n = d.cards.len() as f32;
            self.kind_strength.push(
                ((n / list.len() as f32).ln() / 8.0 * 0.45 + (n / (wanted.max(1)) as f32).ln() / 8.0 * 0.55).clamp(0.1, 1.0),
            );
            let mut title = name.clone();
            title[..1].make_ascii_uppercase();
            self.kinds.push(title);
        }
        for i in 0..d.cards.len() {
            self.kind_of[i].dedup();
            if d.cards[i].k.iter().any(|k| k == "Changeling") {
                self.kind_of[i] = (0..self.kinds.len() as u16).collect();
            }
        }
    }

    pub fn role_ids(&self, card: u32) -> impl Iterator<Item = usize> + '_ {
        let bits = self.role_bits[card as usize];
        (0..self.roles.len()).filter(move |r| bits >> r & 1 == 1)
    }
}

fn has_word(text: &str, phrase: &str) -> bool {
    text.match_indices(phrase).any(|(i, _)| {
        let before = text[..i].chars().next_back();
        let after = text[i + phrase.len()..].chars().next();
        !before.is_some_and(|c| c.is_alphabetic()) && !after.is_some_and(|c| c.is_alphabetic() && c != 's')
    })
}

#[derive(Serialize, Clone, Debug)]
pub struct Link {
    pub a: u32,
    pub b: u32,
    /// "engine", "multiplier", "clash" or "tribe".
    pub kind: &'static str,
    /// The engine's number, or the creature type's number for tribes.
    pub e: u16,
    pub s: f32,
}

impl Model {
    /// Every link from one card to another. `a` makes, `b` wants.
    pub fn links(&self, a: u32, b: u32, out: &mut Vec<Link>) {
        if a == b {
            return;
        }
        let (i, j) = (a as usize, b as usize);
        let mut both = self.makes[i] & self.wants[j];
        while both != 0 {
            let e = both.trailing_zeros() as usize;
            both &= both - 1;
            out.push(Link { a, b, kind: "engine", e: e as u16, s: self.engines[e].strength });
        }
        let mut more = (self.makes[i] | self.wants[i]) & self.multiplies[j];
        while more != 0 {
            let e = more.trailing_zeros() as usize;
            more &= more - 1;
            out.push(Link { a, b, kind: "multiplier", e: e as u16, s: (self.engines[e].strength * 1.15).min(1.0) });
        }
        let mut bad = self.wants[i] & self.clashes[j];
        while bad != 0 {
            let e = bad.trailing_zeros() as usize;
            bad &= bad - 1;
            out.push(Link { a, b, kind: "clash", e: e as u16, s: 0.9 });
        }
        if !self.kind_wanted[j].is_empty() {
            for k in &self.kind_of[i] {
                if self.kind_wanted[j].contains(k) {
                    out.push(Link { a, b, kind: "tribe", e: *k, s: self.kind_strength[*k as usize] });
                    break;
                }
            }
        }
    }

    pub fn say(&self, l: &Link) -> (String, String) {
        let e = l.e as usize;
        match l.kind {
            "tribe" => (self.kinds[e].clone(), format!("is a {}", self.kinds[e])),
            _ => (self.engines[e].name.clone(), self.engines[e].maker.clone()),
        }
    }
}
