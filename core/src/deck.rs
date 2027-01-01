//! Reading pasted lists, and the deck every other part works from.

use crate::data::{plain, Data};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Deserialize, Default, Clone)]
pub struct Deck {
    #[serde(default)]
    pub commanders: Vec<u32>,
    #[serde(default)]
    pub cards: Vec<(u32, u32)>,
    /// Engine or creature type name to how much it matters. Empty: guessed.
    #[serde(default)]
    pub plan: HashMap<String, f32>,
    #[serde(default)]
    pub liked: Vec<u32>,
    #[serde(default)]
    pub passed: Vec<u32>,
    /// The player's own numbers for roles, by role id.
    #[serde(default)]
    pub targets: HashMap<String, u32>,
    /// Roles the player added to or took from a card: [card, role id, yes].
    #[serde(default)]
    pub roles: Vec<(u32, String, bool)>,
    /// Saved rules about suggestions, as search filters to leave out.
    #[serde(default)]
    pub never: Vec<String>,
}

impl Deck {
    pub fn identity(&self, d: &Data) -> u8 {
        self.commanders.iter().map(|c| d.facts[*c as usize].identity).fold(0, |a, b| a | b)
    }
    /// Colours to look in: the commander's, or the cards' when there is none yet.
    pub fn open(&self, d: &Data) -> u8 {
        if !self.commanders.is_empty() {
            return self.identity(d);
        }
        31
    }
    pub fn size(&self) -> u32 {
        self.commanders.len() as u32 + self.cards.iter().map(|c| c.1).sum::<u32>()
    }
    pub fn all(&self) -> impl Iterator<Item = (u32, u32)> + '_ {
        self.commanders.iter().map(|c| (*c, 1)).chain(self.cards.iter().copied())
    }
    pub fn holds(&self, i: u32) -> bool {
        self.all().any(|(c, _)| c == i)
    }
}

#[derive(Serialize, Default)]
pub struct Import {
    pub commanders: Vec<u32>,
    pub cards: Vec<(u32, u32)>,
    pub maybe: Vec<(u32, u32)>,
    pub problems: Vec<Problem>,
}

#[derive(Serialize)]
pub struct Problem {
    pub line: String,
    pub count: u32,
    /// Best guesses for the name, closest first.
    pub guesses: Vec<u32>,
}

/// Reads text from Moxfield, Archidekt, ManaBox, MTGO, Arena and plain lists.
pub fn import(d: &Data, text: &str) -> Import {
    let mut out = Import::default();
    let mut part = "main";
    let mut seen_header = false;
    let mut blocks: Vec<Vec<u32>> = vec![vec![]];
    for raw in text.lines() {
        let line = raw.trim().trim_start_matches('\u{feff}');
        if line.is_empty() {
            blocks.push(vec![]);
            continue;
        }
        let head = plain(line.trim_start_matches(['/', '#', '[', '*', '=', ' ']).trim_end_matches([']', ':', '*', '=', ' ']));
        let word = head.trim_end_matches(|c: char| c.is_ascii_digit() || c == ' ');
        let section = match word {
            "commander" | "commanders" | "command zone" => Some("commander"),
            "sideboard" | "side" | "maybeboard" | "maybe" | "considering" | "tokens" | "token" => Some("maybe"),
            "deck" | "main" | "mainboard" | "main deck" | "maindeck" | "about" | "companion" => Some("main"),
            "creatures" | "creature" | "lands" | "land" | "instants" | "instant" | "sorceries" | "sorcery" | "artifacts"
            | "artifact" | "enchantments" | "enchantment" | "planeswalkers" | "planeswalker" | "battles" | "ramp"
            | "removal" | "draw" | "card draw" | "other" | "spells" => Some("main"),
            _ => None,
        };
        if let Some(s) = section.filter(|_| d.find(&head).is_none() || line.ends_with(':') || word != head) {
            part = s;
            seen_header = true;
            continue;
        }
        if line.starts_with("//") || line.starts_with('#') || head.starts_with("name ") {
            continue;
        }
        let (line, aside) = match line.strip_prefix("SB:") {
            Some(l) => (l.trim(), true),
            None => (line, false),
        };
        let (count, rest) = count(line);
        let low = rest.to_lowercase();
        let to_command = part == "commander" || low.contains("*cmdr*") || low.contains("[commander") || low.contains("^commander");
        let to_maybe = part == "maybe" || aside || low.contains("[maybeboard") || low.contains("[sideboard");
        match names(rest).into_iter().find_map(|n| d.find(&n)) {
            Some(i) => {
                let list = if to_maybe { &mut out.maybe } else { &mut out.cards };
                if to_command && !to_maybe {
                    out.commanders.push(i);
                } else {
                    match list.iter_mut().find(|(c, _)| *c == i) {
                        Some(x) => x.1 += count,
                        None => list.push((i, count)),
                    }
                    if !to_maybe {
                        blocks.last_mut().unwrap().push(i);
                    }
                }
            }
            None => {
                let name = names(rest).pop().unwrap_or_default();
                if name.chars().any(|c| c.is_alphabetic()) {
                    out.problems.push(Problem { line: raw.trim().into(), count, guesses: d.guess(&name, 5) });
                }
            }
        }
    }
    if out.commanders.is_empty() && !out.cards.is_empty() {
        // Some sites put the commander alone at the top or the bottom.
        blocks.retain(|b| !b.is_empty());
        let fits = |b: &Vec<u32>| (1..=2).contains(&b.len()) && b.iter().all(|i| d.facts[*i as usize].commander);
        let pick = if blocks.len() > 1 {
            blocks.last().filter(|b| fits(b)).or(blocks.first().filter(|b| fits(b))).cloned()
        } else {
            None
        };
        let first = out.cards[0].0;
        let union = out.cards.iter().fold(0, |m, c| m | d.facts[c.0 as usize].identity);
        let pick = pick.or_else(|| {
            let f = &d.facts[first as usize];
            (!seen_header && f.commander && union & !f.identity == 0 && out.cards.len() > 20).then(|| vec![first])
        });
        if let Some(p) = pick {
            out.cards.retain(|(c, _)| !p.contains(c));
            out.commanders = p;
        }
    }
    out
}

fn count(line: &str) -> (u32, &str) {
    let digits = line.chars().take_while(|c| c.is_ascii_digit()).count();
    if digits == 0 || digits > 3 {
        return (1, line);
    }
    let rest = &line[digits..];
    let rest = rest.strip_prefix(['x', 'X']).filter(|r| r.starts_with(' ')).unwrap_or(rest);
    if !rest.starts_with([' ', '\t', ',']) {
        return (1, line);
    }
    (line[..digits].parse().unwrap_or(1).max(1), rest.trim_start_matches([' ', '\t', ',', '"']))
}

/// The name with less and less trailing decoration removed.
fn names(rest: &str) -> Vec<String> {
    let mut out = vec![rest.trim().trim_matches('"').to_string()];
    let cut = |s: &str, at: Option<usize>| at.map(|i| s[..i].trim().to_string()).filter(|s| !s.is_empty());
    let mut now = rest.to_string();
    for mark in [" ^", " *", " [", " #", " ("] {
        if let Some(s) = cut(&now, now.find(mark)) {
            now = s;
            out.push(now.clone());
        }
    }
    if let Some((first, _)) = now.split_once("\",") {
        out.push(first.to_string());
    }
    out
}
