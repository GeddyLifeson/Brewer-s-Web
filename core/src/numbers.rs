//! Odds, mana, brackets and a quick practice run of the deck.

use crate::combos::{wins, Found};
use crate::data::Data;
use crate::deck::Deck;
use crate::model::Model;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

/// The chance of at least `want` hits when drawing `draw` cards
/// from `all` cards that hold `good` hits.
pub fn at_least(all: u32, good: u32, draw: u32, want: u32) -> f64 {
    if want == 0 {
        return 1.0;
    }
    let draw = draw.min(all);
    (want..=good.min(draw)).map(|k| exactly(all, good, draw, k)).sum::<f64>().min(1.0)
}

fn exactly(all: u32, good: u32, draw: u32, k: u32) -> f64 {
    if k > good || draw < k || draw - k > all - good {
        return 0.0;
    }
    (choose(good, k) + choose(all - good, draw - k) - choose(all, draw)).exp()
}

fn choose(n: u32, k: u32) -> f64 {
    (0..k.min(n - k)).map(|i| ((n - i) as f64).ln() - ((i + 1) as f64).ln()).sum()
}

/// The chance that, by `draw` cards seen, every piece is found,
/// counting each tutor as any one piece.
pub fn together(all: u32, pieces: u32, tutors: u32, draw: u32) -> f64 {
    if pieces == 0 {
        return 1.0;
    }
    let draw = draw.min(all);
    let total = choose(all, draw);
    let mut p = 0.0;
    for a in 0..=pieces.min(draw) {
        for b in (pieces - a)..=tutors.min(draw - a) {
            let rest = all - pieces - tutors;
            if draw - a - b <= rest {
                p += (choose(pieces, a) + choose(tutors, b) + choose(rest, draw - a - b) - total).exp();
            }
        }
    }
    p.min(1.0)
}

#[derive(Serialize, Default)]
pub struct Mana {
    pub lands: u32,
    pub target_lands: u32,
    /// Chance of at least three lands by turn three, and four by turn four.
    pub three_by_three: f64,
    pub four_by_four: f64,
    pub average: f32,
    pub curve: [u32; 8],
    /// Coloured symbols wanted, and lands and other cards that make each colour.
    pub wanted: [u32; 5],
    pub land_sources: [u32; 5],
    pub other_sources: [u32; 5],
    pub target_sources: [u32; 5],
    pub hard: Vec<Hard>,
}

#[derive(Serialize)]
pub struct Hard {
    pub card: u32,
    pub chance: f64,
    pub color: usize,
    pub need: u32,
    pub have: u32,
    /// Lands of that colour that would bring it to nine in ten.
    pub wants: u32,
}

/// With exactly as many lands as the card costs, can they pay its colours?
fn castable(lands: u32, sources: u32, need: u32, cost: u32) -> f64 {
    at_least(lands.max(1), sources.min(lands), cost.max(need).min(lands.max(1)), need)
}

pub fn mana(d: &Data, deck: &Deck, m: &Model) -> Mana {
    let mut out = Mana::default();
    let (mut sum, mut spells, mut help) = (0.0, 0, 0.0);
    let ramp = m.roles.iter().position(|r| r.id == "ramp").unwrap();
    let draw = m.roles.iter().position(|r| r.id == "draw").unwrap();
    for (c, n) in deck.all() {
        let (card, f) = (&d.cards[c as usize], &d.facts[c as usize]);
        if f.land {
            if !deck.commanders.contains(&c) {
                out.lands += n;
            }
        } else {
            sum += card.v * n as f32;
            spells += n;
            out.curve[(card.v as usize).min(7)] += n;
            for i in 0..5 {
                out.wanted[i] += f.pips[i] as u32 * n;
            }
            if card.v <= 3.0 && m.role_bits[c as usize] & (1 << ramp | 1 << draw) != 0 {
                help += n as f32;
            }
        }
        let fetch = f.land && f.text.contains("search your library for") && !f.text.contains("basic landcycling");
        for i in 0..5 {
            let kind = ["plains", "island", "swamp", "mountain", "forest"][i];
            let any = f.text.contains("any color") && (f.text.contains("add one mana") || f.text.contains("mana of any"));
            let can = f.makes[i] || (f.land && any) || (fetch && (f.text.contains(kind) || f.text.contains("basic land") || f.text.contains("land card")));
            if can {
                if f.land {
                    out.land_sources[i] += n;
                } else {
                    out.other_sources[i] += n;
                }
            }
        }
    }
    out.average = if spells > 0 { sum / spells as f32 } else { 0.0 };
    // Karsten's fit for 99 cards: more for a dear deck, fewer for cheap ramp and draw.
    let commander = deck.commanders.first().map_or(0.0, |_| 0.27);
    let want = 31.42 + 3.13 * if spells > 15 { out.average } else { 3.0 } - 0.28 * if spells > 15 { help } else { 14.0 } - commander;
    out.target_lands = (want.round() as u32).clamp(33, 42);
    let cards = (deck.size().max(100) - deck.commanders.len() as u32).max(60);
    out.three_by_three = at_least(cards, out.lands, 10, 3);
    out.four_by_four = at_least(cards, out.lands, 11, 4);
    let base = out.lands.max(out.target_lands.min(37));
    let scale = if out.lands == 0 { 0.0 } else { base as f64 / out.lands as f64 };
    for (c, _) in deck.all() {
        let (card, f) = (&d.cards[c as usize], &d.facts[c as usize]);
        if f.land {
            continue;
        }
        let mut worst: Option<Hard> = None;
        for i in 0..5 {
            let need = f.pips[i] as u32;
            if need == 0 {
                continue;
            }
            let have = ((out.land_sources[i] as f64 * scale).round() as u32).min(base);
            let chance = castable(base, have, need, card.v as u32);
            let wants = (have..=base).find(|s| castable(base, *s, need, card.v as u32) >= 0.9).unwrap_or(base);
            out.target_sources[i] = out.target_sources[i].max(wants.min(base));
            if worst.as_ref().is_none_or(|w| chance < w.chance) {
                worst = Some(Hard { card: c, chance, color: i, need, have: out.land_sources[i], wants });
            }
        }
        if let Some(w) = worst.filter(|w| w.chance < 0.85) {
            out.hard.push(w);
        }
    }
    out.hard.sort_by(|a, b| a.chance.total_cmp(&b.chance));
    out
}

#[derive(Deserialize)]
struct Rules {
    checked: String,
    source: String,
    next_check: String,
    names: HashMap<String, String>,
    turns: HashMap<String, f32>,
    game_changers_allowed: HashMap<String, usize>,
    fast_mana_allowed: HashMap<String, usize>,
    extra_turns_up_to_3: usize,
    fast_mana: Vec<String>,
    land_denial: Vec<String>,
    extra_turns: Vec<String>,
}

#[derive(Serialize)]
pub struct Bracket {
    /// The lowest bracket whose rules the deck keeps.
    pub rules: u8,
    /// Where it lands when its speed is counted too.
    pub plays: u8,
    pub name: String,
    pub plays_name: String,
    pub reasons: Vec<Reason>,
    pub game_changers: Vec<u32>,
    pub checked: String,
    pub next_check: String,
    pub source: String,
}

#[derive(Serialize)]
pub struct Reason {
    pub at_least: u8,
    pub text: String,
    pub cards: Vec<u32>,
}

pub fn bracket(d: &Data, deck: &Deck, done: &[Found], win_turn: Option<f32>, m: &Model) -> Bracket {
    let r: Rules = serde_json::from_str(include_str!("../rules/brackets.json")).unwrap();
    let list = |names: &[String]| -> Vec<u32> {
        deck.all().map(|c| c.0).filter(|c| names.iter().any(|n| *n == d.cards[*c as usize].n)).collect()
    };
    let gc: Vec<u32> = deck.all().map(|c| c.0).filter(|c| d.cards[*c as usize].gc).collect();
    let fast = list(&r.fast_mana);
    let denial = {
        let mut l = list(&r.land_denial);
        let land = d.tag("mass-land-denial");
        l.extend(deck.all().map(|c| c.0).filter(|c| land.is_some_and(|t| d.has(*c, t)) && d.facts[*c as usize].text.contains("land")));
        l.sort();
        l.dedup();
        l
    };
    let turns = {
        let mut l = list(&r.extra_turns);
        l.extend(deck.all().map(|c| c.0).filter(|c| d.has_slug(*c, "extra-turn")));
        l.sort();
        l.dedup();
        l
    };
    let mut reasons = vec![];
    let allowed = |map: &HashMap<String, usize>, n: usize| (1..=4u8).find(|b| map.get(&b.to_string()).is_some_and(|a| n <= *a)).unwrap_or(5);
    if !gc.is_empty() {
        let b = allowed(&r.game_changers_allowed, gc.len());
        reasons.push(Reason {
            at_least: b,
            text: format!("{} Game Changer{}. Bracket 3 allows three, Bracket 4 allows six.", gc.len(), if gc.len() == 1 { "" } else { "s" }),
            cards: gc.clone(),
        });
    }
    if !fast.is_empty() {
        let b = allowed(&r.fast_mana_allowed, fast.len());
        reasons.push(Reason { at_least: b, text: format!("{} fast mana Game Changer{}. Bracket 3 allows none, Bracket 4 allows three.", fast.len(), if fast.len() == 1 { "" } else { "s" }), cards: fast });
    }
    let pairs: Vec<&Found> = done.iter().filter(|f| f.counts && f.cards.len() + f.fills.len() <= 2).collect();
    for p in pairs.iter().take(12) {
        let names: Vec<&str> = p.cards.iter().chain(&p.fills).map(|c| d.cards[*c as usize].n.as_str()).collect();
        reasons.push(Reason {
            at_least: 4,
            text: format!("Two-card combo: {}. Brackets 1 to 3 rule out planned ones.", names.join(" and ")),
            cards: p.cards.iter().chain(&p.fills).copied().collect(),
        });
    }
    if !denial.is_empty() {
        reasons.push(Reason { at_least: 5, text: "Mass land denial. Only Bracket 5 allows it.".into(), cards: denial });
    }
    if turns.len() > r.extra_turns_up_to_3 {
        reasons.push(Reason { at_least: 4, text: format!("{} extra turn cards. Brackets 1 to 3 expect one at most.", turns.len()), cards: turns });
    }
    // Precons are Bracket 2 by Wizards' own yardstick; 1 is a choice, not a reading.
    let rules = reasons.iter().map(|x| x.at_least).max().unwrap_or(1).max(2);
    let mut plays = rules;
    if let Some(t) = win_turn {
        // Our practice run has no opponents in the way, so it is about two turns quick.
        let real = t + 2.0;
        let speed = (2..=4u8).find(|b| r.turns.get(&b.to_string()).is_some_and(|n| real >= *n)).unwrap_or(5);
        if speed > plays {
            plays = speed.min(4).max(plays);
            reasons.push(Reason {
                at_least: plays,
                text: format!("Speed: wins around turn {:.0} with nobody in the way. {} expects about {:.0} turns.", t, r.names[&rules.to_string()], r.turns.get(&rules.to_string()).unwrap_or(&5.0)),
                cards: vec![],
            });
        }
    }
    let _ = m;
    Bracket {
        rules,
        plays,
        name: r.names[&rules.to_string()].clone(),
        plays_name: r.names[&plays.to_string()].clone(),
        reasons,
        game_changers: gc,
        checked: r.checked,
        next_check: r.next_check,
        source: r.source,
    }
}

pub struct Dice(pub u64);
impl Dice {
    pub fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0.wrapping_mul(0x2545F4914F6CDD1D)
    }
    pub fn below(&mut self, n: usize) -> usize {
        (((self.next() >> 32) * n as u64) >> 32) as usize
    }
    pub fn mix<T>(&mut self, v: &mut [T]) {
        for i in (1..v.len()).rev() {
            v.swap(i, self.below(i + 1));
        }
    }
}

/// What a card does in the quick practice run.
#[derive(Clone, Copy, Default)]
struct Piece {
    land: bool,
    cost: u32,
    ramp: u32,
    draw: f32,
    steady_draw: f32,
    power: f32,
    grows: f32,
    drain: f32,
    tutor: bool,
    permanent: bool,
    combo: u64,
}

#[derive(Serialize, Default, Clone)]
pub struct Practice {
    pub games: u32,
    /// Middle win turn with nobody stopping you; none when it seldom wins by turn 14.
    pub win_turn: Option<f32>,
    pub won: f32,
    /// Share of games won by each turn.
    pub by_turn: Vec<f32>,
    pub by_combo: f32,
    pub commander_turn: Option<f32>,
    /// Cards most often stuck in hand at the end, with how often.
    pub stuck: Vec<(u32, f32)>,
    pub short_on_lands: f32,
    pub flooded: f32,
    pub mulligans: f32,
    /// Cards that were in play more often in quick wins than in slow games.
    pub best: Vec<(u32, f32)>,
}

pub fn practice(d: &Data, deck: &Deck, done: &[Found], m: &Model, games: u32, with_commander: bool) -> Practice {
    let role = |id: &str| m.roles.iter().position(|r| r.id == id).unwrap();
    let (ramp, drawr, tutor, finish) = (role("ramp"), role("draw"), role("tutor"), role("finish"));
    let plans: Vec<HashSet<u32>> = done
        .iter()
        .filter(|f| f.wins && f.missing.is_empty() && f.needs.is_empty() && f.cards.len() + f.fills.len() <= 4)
        .filter(|f| with_commander || !f.cards.iter().any(|c| deck.commanders.contains(c)))
        .take(60)
        .map(|f| f.cards.iter().chain(&f.fills).copied().collect())
        .collect();
    let tribe_size = deck.all().filter(|c| d.facts[c.0 as usize].creature).count() as f32;
    let make = |c: u32| -> Piece {
        let (card, f) = (&d.cards[c as usize], &d.facts[c as usize]);
        let bits = m.role_bits[c as usize];
        let has = |r: usize| bits >> r & 1 == 1;
        let mut combo = 0;
        for (i, p) in plans.iter().enumerate() {
            if p.contains(&c) {
                combo |= 1 << i;
            }
        }
        let engine = d.has_slug(c, "draw-engine") || d.has_slug(c, "repeatable-pure-draw") || d.has_slug(c, "repeatable-impulsive-draw");
        let tokens = d.has_slug(c, "repeatable-creature-tokens");
        let free = d.has_slug(c, "potentially-free") && card.v > 3.0;
        Piece {
            land: f.land,
            cost: if free { card.v as u32 / 2 } else { card.v as u32 },
            ramp: if f.land || !has(ramp) { 0 } else if d.has_slug(c, "adds-multiple-mana") || d.has_slug(c, "multi-land-ramp") { 2 } else { 1 },
            draw: if has(drawr) && !engine && !f.land { if d.has_slug(c, "burst-draw") { 3.0 } else { 1.2 } } else { 0.0 },
            steady_draw: if engine && !f.land { 0.8 } else { 0.0 },
            power: if f.creature { f.power.unwrap_or(0.0) } else { 0.0 } * if d.has_slug(c, "evasion") { 1.0 } else { 0.8 },
            grows: if tokens && !f.land { 1.3 } else if d.has_slug(c, "anthem") { (tribe_size / 12.0).min(3.0) } else if has(finish) && f.permanent { 1.5 } else { 0.0 },
            drain: if d.has_slug(c, "blood-artist-ability") || d.has_slug(c, "burn-player-each") || d.has_slug(c, "impact-effect") { 2.5 } else { 0.0 },
            tutor: has(tutor) && !f.land,
            permanent: f.permanent,
            combo,
        }
    };
    let mut ids: Vec<u32> = deck.cards.iter().flat_map(|(c, n)| std::iter::repeat_n(*c, *n as usize)).collect();
    let mut out = Practice { games, by_turn: vec![0.0; 15], ..Default::default() };
    if ids.len() < 40 {
        return out;
    }
    ids.sort_unstable();
    let pieces: HashMap<u32, Piece> = deck.all().map(|(c, _)| (c, make(c))).collect();
    let sizes: Vec<u32> = plans.iter().map(|p| p.len() as u32).collect();
    let commanders: Vec<u32> = if with_commander { deck.commanders.clone() } else { vec![] };
    let mut dice = Dice(0x9E3779B97F4A7C15 ^ ids.iter().fold(7u64, |h, c| h.wrapping_mul(31).wrapping_add(*c as u64)));
    let (mut wins_at, mut commander_at) = (vec![], vec![]);
    let (mut stuck, mut seen): (HashMap<u32, u32>, HashMap<u32, u32>) = Default::default();
    let (mut quick, mut played): (HashMap<u32, f32>, HashMap<u32, f32>) = Default::default();
    let mut logs: Vec<(u32, HashSet<u32>)> = vec![];
    for _ in 0..games {
        let mut library = ids.clone();
        let mut hand: Vec<u32>;
        let mut keep = 7;
        loop {
            dice.mix(&mut library);
            hand = library[..7].to_vec();
            let lands = hand.iter().filter(|c| pieces[c].land).count();
            if (2..=5).contains(&lands) || keep <= 5 {
                break;
            }
            keep -= 1;
            out.mulligans += 1.0 / games as f32;
        }
        library.drain(..7);
        library.reverse();
        // The first mulligan is free in Commander.
        let back = 7usize.saturating_sub(keep + 1);
        hand.sort_by_key(|c| pieces[c].cost);
        hand.truncate(7 - back);
        let (mut lands, mut rocks, mut power, mut fresh, mut grows, mut drain, mut steady, mut owed) = (0u32, 0u32, 0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32, 0.0f32);
        let mut dealt = 0.0;
        let mut command = commanders.clone();
        let mut table: HashSet<u32> = HashSet::new();
        let mut won = None;
        for turn in 1..=14u32 {
            owed += 1.0 + steady;
            while owed >= 1.0 {
                owed -= 1.0;
                hand.extend(library.pop());
            }
            if let Some(i) = hand.iter().position(|c| pieces[c].land) {
                hand.swap_remove(i);
                lands += 1;
            }
            if turn == 5 && lands < 4 {
                out.short_on_lands += 1.0 / games as f32;
            }
            let mut mana = lands + rocks;
            loop {
                // Cheapest ramp, then a commander, combo pieces, then the biggest thing that fits.
                let value = |c: &u32, own: bool| {
                    let p = pieces[c];
                    let early = if p.ramp > 0 && turn <= 5 { 40.0 } else { 0.0 };
                    early + if own { 25.0 } else { 0.0 } + if p.combo != 0 { 18.0 } else { 0.0 } + p.cost as f32 * 2.0 + p.steady_draw * 8.0 + p.draw * 2.0 + p.grows * 3.0
                };
                let a = hand.iter().enumerate().filter(|(_, c)| !pieces[c].land && pieces[c].cost <= mana).map(|(i, c)| (value(c, false), i, false));
                let b = command.iter().enumerate().filter(|(_, c)| pieces[c].cost <= mana).map(|(i, c)| (value(c, true), i, true));
                let Some((_, i, own)) = a.chain(b).max_by(|x, y| x.0.total_cmp(&y.0)) else { break };
                let c = if own { command.swap_remove(i) } else { hand.swap_remove(i) };
                if own && commander_at.len() < wins_at.len() + 1 {
                    commander_at.push(turn);
                }
                let p = pieces[&c];
                mana -= p.cost;
                table.insert(c);
                rocks += p.ramp;
                fresh += p.power;
                grows += p.grows;
                drain += p.drain;
                steady += p.steady_draw;
                owed += p.draw;
                while owed >= 1.0 {
                    owed -= 1.0;
                    hand.extend(library.pop());
                }
                if p.tutor {
                    // A tutor finds the piece that finishes the nearest combo.
                    let near = (0..plans.len()).min_by_key(|k| plans[*k].iter().filter(|c| !table.contains(c) && !hand.contains(c)).count());
                    let want = near.and_then(|k| plans[k].iter().filter(|c| !table.contains(c) && !hand.contains(c)).min().copied());
                    let at = want.and_then(|w| library.iter().position(|c| *c == w));
                    match at {
                        Some(i) => {
                            let c = library.remove(i);
                            hand.push(c)
                        }
                        None => hand.extend(library.pop()),
                    }
                }
                let _ = p.permanent;
            }
            let hit = plans.iter().zip(&sizes).any(|(p, n)| p.iter().filter(|c| table.contains(c)).count() as u32 == *n);
            dealt += power + drain;
            power += fresh + grows;
            fresh = 0.0;
            if hit || dealt >= 120.0 {
                won = Some(turn);
                if hit {
                    out.by_combo += 1.0 / games as f32;
                }
                break;
            }
            if turn == 9 && hand.iter().filter(|c| pieces[c].land).count() >= 3 {
                out.flooded += 1.0 / games as f32;
            }
            if turn == 8 {
                for c in hand.iter().filter(|c| !pieces[c].land) {
                    *stuck.entry(*c).or_insert(0) += 1;
                }
                for c in hand.iter().chain(&table) {
                    *seen.entry(*c).or_insert(0) += 1;
                }
            }
        }
        wins_at.push(won.unwrap_or(99));
        logs.push((won.unwrap_or(99), table));
        if let Some(t) = won {
            for k in t as usize..15 {
                out.by_turn[k] += 1.0 / games as f32;
            }
        }
    }
    let mut order = wins_at.clone();
    order.sort_unstable();
    let middle = order[order.len() / 2];
    for (t, table) in &logs {
        for c in table {
            *played.entry(*c).or_insert(0.0) += 1.0;
            if *t < middle || (*t == middle && *t < 99) {
                *quick.entry(*c).or_insert(0.0) += 1.0;
            }
        }
    }
    let share = order.iter().filter(|t| **t <= middle && **t < 99).count() as f32 / games as f32;
    out.best = quick
        .iter()
        .filter(|(c, _)| played[c] >= games as f32 * 0.08 && !deck.commanders.contains(c))
        .map(|(c, n)| (*c, n / played[c] - share))
        .collect();
    out.best.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
    out.best.truncate(8);
    out.win_turn = (middle < 99).then_some(middle as f32);
    out.won = order.iter().filter(|t| **t < 99).count() as f32 / games as f32;
    commander_at.sort_unstable();
    out.commander_turn = commander_at.get(commander_at.len() / 2).map(|t| *t as f32);
    out.stuck = stuck.iter().filter(|(c, _)| seen[c] >= 8).map(|(c, n)| (*c, *n as f32 / seen[c] as f32)).filter(|x| x.1 > 0.3).collect();
    out.stuck.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
    out.stuck.truncate(8);
    out
}

#[derive(Serialize)]
pub struct Route {
    pub name: String,
    pub cards: Vec<u32>,
    pub note: String,
    pub needs_commander: bool,
}

/// How the deck can win, by kind.
pub fn routes(d: &Data, deck: &Deck, done: &[Found]) -> Vec<Route> {
    let mut out = vec![];
    for f in done.iter().filter(|f| f.wins && f.missing.is_empty() && f.needs.is_empty()).take(8) {
        out.push(Route {
            name: "Combo".into(),
            cards: f.cards.iter().chain(&f.fills).copied().collect(),
            note: f.gives.iter().find(|g| wins(g)).cloned().unwrap_or_default(),
            needs_commander: f.cards.iter().any(|c| deck.commanders.contains(c)),
        });
    }
    let pick = |slugs: &[&str]| -> Vec<u32> {
        deck.all().map(|c| c.0).filter(|c| slugs.iter().any(|s| d.has_slug(*c, s))).collect()
    };
    let mut group = |name: &str, cards: Vec<u32>, least: usize, note: &str| {
        if cards.len() >= least {
            let needs = cards.len() == 1 && deck.commanders.contains(&cards[0]);
            out.push(Route { name: name.into(), cards, note: note.into(), needs_commander: needs });
        }
    };
    group("A card that wins the game", pick(&["alternate-win-condition"]), 1, "Wins when its condition is met");
    group("One big attack", pick(&["overrun", "extra-combat-phase", "mass-evasion"]), 2, "Makes a wide board lethal at once");
    group("Draining the table", pick(&["blood-artist-ability", "drain-life", "burn-player-each", "impact-effect"]), 3, "Small hits that add up");
    group("Burn", pick(&["damage-multiplier", "burn-player"]), 4, "Damage without attacking");
    group("Poison", pick(&["poisonous", "poison-opponents"]), 3, "Ten poison counters");
    group("Milling", pick(&["mill-opponent", "mill-each"]), 4, "Opponents run out of cards");
    let big: Vec<u32> = deck.all().map(|c| c.0).filter(|c| d.facts[*c as usize].creature && d.facts[*c as usize].power.unwrap_or(0.0) >= 5.0).collect();
    group("Big creatures", big, 6, "Attacks with large bodies");
    let hits: Vec<u32> = deck.commanders.iter().copied().filter(|c| d.facts[*c as usize].creature && d.facts[*c as usize].power.unwrap_or(0.0) >= 4.0).collect();
    group("Commander damage", hits, 1, "21 from your commander");
    out
}
