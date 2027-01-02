//! What to add, what to cut, and why.

use crate::combos::{stoppers, Combos, Found};
use crate::data::Data;
use crate::deck::Deck;
use crate::model::{Link, Model};
use crate::numbers::{self, Dice};
use crate::search::{gem, matches, parse};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};

/// What the deck has and wants, counted once.
pub struct Sense {
    pub plan: Vec<f32>,
    pub tribes: HashMap<u16, f32>,
    makes: Vec<f32>,
    wants: Vec<f32>,
    kind_of: HashMap<u16, f32>,
    kind_wanted: HashMap<u16, f32>,
    pub roles: Vec<u32>,
    pub targets: Vec<u32>,
    pub guessed: bool,
}

fn some(n: f32) -> f32 {
    n / (n + 3.0)
}

pub fn role_bits(m: &Model, deck: &Deck, c: u32) -> u32 {
    let mut bits = m.role_bits[c as usize];
    for (card, role, yes) in &deck.roles {
        if *card == c {
            if let Some(r) = m.roles.iter().position(|r| r.id == *role) {
                if *yes {
                    bits |= 1 << r
                } else {
                    bits &= !(1 << r)
                }
            }
        }
    }
    bits
}

pub fn sense(d: &Data, m: &Model, deck: &Deck) -> Sense {
    let n = m.engines.len();
    let mut s = Sense {
        plan: vec![0.0; n],
        tribes: HashMap::new(),
        makes: vec![0.0; n],
        wants: vec![0.0; n],
        kind_of: HashMap::new(),
        kind_wanted: HashMap::new(),
        roles: vec![0; m.roles.len()],
        targets: vec![],
        guessed: deck.plan.is_empty(),
    };
    for (c, count) in deck.all() {
        let boss = deck.commanders.contains(&c);
        let weight = if boss { 4.0 } else { 1.0 };
        let bits = role_bits(m, deck, c);
        for r in 0..m.roles.len() {
            if bits >> r & 1 == 1 && !boss {
                s.roles[r] += count;
            }
        }
        if d.facts[c as usize].basic {
            continue;
        }
        for e in 0..n {
            if m.makes[c as usize] >> e & 1 == 1 {
                s.makes[e] += weight;
            }
            if m.wants[c as usize] >> e & 1 == 1 {
                s.wants[e] += weight;
            }
        }
        if m.kind_of[c as usize].len() < 20 {
            for k in &m.kind_of[c as usize] {
                *s.kind_of.entry(*k).or_insert(0.0) += weight.min(2.0);
            }
        }
        for k in &m.kind_wanted[c as usize] {
            *s.kind_wanted.entry(*k).or_insert(0.0) += weight;
        }
    }
    if deck.plan.is_empty() {
        for e in 0..n {
            let boss = deck.commanders.iter().any(|c| m.wants[*c as usize] >> e & 1 == 1);
            s.plan[e] = (s.makes[e] * s.wants[e]).sqrt() * m.engines[e].strength + if boss { 2.5 * m.engines[e].strength } else { 0.0 };
        }
        for (k, w) in &s.kind_wanted {
            let have = s.kind_of.get(k).copied().unwrap_or(0.0);
            let boss = deck.commanders.iter().any(|c| m.kind_wanted[*c as usize].contains(k));
            let v = (have * w).sqrt() * m.kind_strength[*k as usize] + if boss { 3.0 } else { 0.0 };
            if v > 0.3 {
                s.tribes.insert(*k, v);
            }
        }
        let top = s.plan.iter().chain(s.tribes.values()).copied().fold(0.01, f32::max);
        s.plan.iter_mut().for_each(|p| *p /= top);
        s.tribes.values_mut().for_each(|p| *p /= top);
    } else {
        for (key, w) in &deck.plan {
            if let Some(e) = m.engines.iter().position(|e| e.id == *key) {
                s.plan[e] = *w;
            } else if let Some(k) = m.kinds.iter().position(|k| k == key) {
                s.tribes.insert(k as u16, *w);
            }
        }
    }
    s.targets = targets(d, m, deck, &s);
    s
}

fn targets(d: &Data, m: &Model, deck: &Deck, s: &Sense) -> Vec<u32> {
    let mana = numbers::mana(d, deck, m);
    let boss = deck.commanders.iter().map(|c| d.cards[*c as usize].v).fold(0.0, f32::max);
    m.roles
        .iter()
        .map(|r| {
            if let Some(n) = deck.targets.get(&r.id) {
                return *n;
            }
            let plan = |id: &str| m.engines.iter().position(|e| e.id == id).map_or(0.0, |e| s.plan[e]);
            match r.id.as_str() {
                "land" => mana.target_lands,
                "ramp" => r.usual + if boss >= 6.0 { 2 } else if boss <= 2.0 && boss > 0.0 { 0 } else { 1 } - 1,
                "sac" => if plan("deaths").max(plan("fodder")) > 0.5 { 6 } else { 0 },
                "recursion" => if plan("graveyard").max(plan("reanimation")) > 0.5 { 7 } else { r.usual },
                _ => r.usual,
            }
        })
        .collect()
}

#[derive(Serialize, Clone)]
pub struct Why {
    pub text: String,
    pub cards: Vec<u32>,
}

#[derive(Serialize)]
pub struct Idea {
    pub card: u32,
    pub score: f32,
    pub why: Vec<Why>,
    pub replaces: Option<u32>,
    /// "gem", "staple" or "".
    pub sort: &'static str,
    pub rarity: String,
    pub combos: usize,
}

pub fn how_rare(d: &Data, c: u32) -> String {
    match d.cards[c as usize].pr {
        None => "Almost never played".into(),
        Some(r) if r <= 300 => "One of the most played cards".into(),
        Some(r) if r <= 1500 => "Played a lot".into(),
        Some(r) if r <= 6000 => "Played sometimes".into(),
        Some(r) if r <= 14000 => "Seldom played".into(),
        Some(_) => "Rarely played".into(),
    }
}

/// How well a card fits, without counting combos or rarity.
fn fit(m: &Model, s: &Sense, deck: &Deck, c: u32) -> f32 {
    let i = c as usize;
    let mut v = 0.0;
    for e in 0..m.engines.len() {
        let p = s.plan[e] * m.engines[e].strength;
        if m.makes[i] >> e & 1 == 1 {
            v += p * (0.25 + some(s.wants[e]));
        }
        if m.wants[i] >> e & 1 == 1 {
            v += p * (0.25 + some(s.makes[e])) * 1.15;
        }
        if m.multiplies[i] >> e & 1 == 1 {
            v += p * some(s.makes[e] + s.wants[e]) * 1.3;
        }
        if m.clashes[i] >> e & 1 == 1 {
            v -= s.plan[e] * 2.5;
        }
    }
    for (k, p) in &s.tribes {
        if m.kind_of[i].contains(k) {
            v += p * m.kind_strength[*k as usize] * 0.9;
        }
        if m.kind_wanted[i].contains(k) {
            v += p * m.kind_strength[*k as usize] * 1.4;
        }
    }
    let mut links = vec![];
    for b in &deck.commanders {
        m.links(c, *b, &mut links);
        m.links(*b, c, &mut links);
    }
    v + links.iter().map(|l| if l.kind == "clash" { -2.0 } else { l.s * 0.7 }).sum::<f32>().min(2.0)
}

fn taste(m: &Model, deck: &Deck) -> Vec<f32> {
    let mut t = vec![0.0; m.engines.len()];
    for (list, w) in [(&deck.liked, 0.12), (&deck.passed, -0.05)] {
        for c in list.iter().rev().take(60) {
            for (e, x) in t.iter_mut().enumerate() {
                if (m.makes[*c as usize] | m.wants[*c as usize]) >> e & 1 == 1 {
                    *x += w * m.engines[e].strength;
                }
            }
        }
    }
    t.iter_mut().for_each(|x| *x = x.clamp(-0.5, 0.6));
    t
}

#[derive(Deserialize, Default)]
pub struct Ask {
    pub deck: Deck,
    /// all, gems or staples.
    #[serde(default)]
    pub sort: String,
    #[serde(default)]
    pub role: Option<String>,
    #[serde(default)]
    pub engine: Option<String>,
    #[serde(default)]
    pub filter: String,
    #[serde(default)]
    pub skip: usize,
    #[serde(default = "twenty")]
    pub take: usize,
    #[serde(default)]
    pub max_bracket: Option<u8>,
}
fn twenty() -> usize {
    20
}

pub fn ideas(d: &Data, m: &Model, co: Option<&Combos>, ask: &Ask) -> Vec<Idea> {
    let deck = &ask.deck;
    let s = sense(d, m, deck);
    let open = deck.open(d);
    let near = co.map(|c| c.find(d, deck, 1, 400)).unwrap_or_default();
    let mut finishes: HashMap<u32, Vec<&Found>> = HashMap::new();
    for f in near.iter().filter(|f| f.missing.len() == 1 && f.needs.is_empty()) {
        finishes.entry(f.missing[0]).or_default().push(f);
    }
    let taste = taste(m, deck);
    let have: HashSet<u32> = deck.all().map(|c| c.0).chain(deck.passed.iter().copied()).collect();
    let filter = parse(d, &ask.filter);
    let never: Vec<_> = deck.never.iter().map(|q| parse(d, q).test).collect();
    let role = ask.role.as_ref().and_then(|r| m.roles.iter().position(|x| x.id == *r));
    let engine = ask.engine.as_ref().and_then(|r| m.engines.iter().position(|x| x.id == *r));
    let kind = ask.engine.as_ref().and_then(|r| m.kinds.iter().position(|x| x == r)).map(|k| k as u16);
    let empty = deck.size() == 0;
    let rules: HashSet<&str> = ["Armageddon", "Ravages of War", "Obliterate", "Jokulhaups"].into();
    let mut list: Vec<(f32, u32)> = vec![];
    let coloured = deck.identity(d) != 0;
    let wastes = deck.all().any(|(c, _)| d.cards[c as usize].m.contains("{C}"));
    for i in 0..d.cards.len() as u32 {
        let (c, f) = (&d.cards[i as usize], &d.facts[i as usize]);
        if c.ban || f.basic || f.identity & !open != 0 || have.contains(&i) {
            continue;
        }
        let bits = m.role_bits[i as usize];
        if f.land && role != Some(0) {
            continue;
        }
        if role.is_some_and(|r| bits >> r & 1 == 0) {
            continue;
        }
        if engine.is_some_and(|e| (m.makes[i as usize] | m.wants[i as usize] | m.multiplies[i as usize]) >> e & 1 == 0) {
            continue;
        }
        if kind.is_some_and(|k| !m.kind_of[i as usize].contains(&k) && !m.kind_wanted[i as usize].contains(&k)) {
            continue;
        }
        // A cost in colourless mana needs lands built for it, so it only fits a deck already going there.
        if c.m.contains("{C}") && coloured && !wastes {
            continue;
        }
        if ask.max_bracket.is_some_and(|b| b < 4 && (rules.contains(c.n.as_str()) || (c.gc && b < 3))) {
            continue;
        }
        if !ask.filter.is_empty() && !matches(d, i, &filter.test) || never.iter().any(|t| matches(d, i, t)) {
            continue;
        }
        let mut v = fit(m, &s, deck, i);
        for (e, t) in taste.iter().enumerate() {
            if (m.makes[i as usize] | m.wants[i as usize]) >> e & 1 == 1 {
                v += t;
            }
        }
        let wins = finishes.get(&i).map_or(0.0, |l| {
            l.iter().map(|f| 0.35 + (f.popularity + 1.0).ln() / 20.0).sum::<f32>().min(1.6)
        });
        v += wins;
        for r in 1..m.roles.len() {
            if bits >> r & 1 == 1 && s.targets[r] > s.roles[r] {
                v += 0.45 * (s.targets[r] - s.roles[r]) as f32 / s.targets[r].max(4) as f32;
            }
        }
        let staple = f.popularity >= 0.72;
        match ask.sort.as_str() {
            "gems" if f.popularity > 0.6 => continue,
            "staples" if !staple => continue,
            _ => {}
        }
        // Rarity alone says nothing about quality, so unplayed cards must fit better.
        v += match ask.sort.as_str() {
            "staples" => f.popularity * 1.2,
            "gems" => gem(d, i) * 0.35 + if f.popularity < 0.12 { -0.35 } else { 0.0 },
            _ => f.popularity * 0.9,
        };
        v -= (c.v - 4.0).max(0.0) * 0.07;
        if empty && !f.commander {
            v -= 1.0;
        }
        list.push((v, i));
    }
    list.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(&b.1)));
    let cuts = if deck.size() > 40 { cuts(d, m, deck, &s, &near, &numbers::mana(d, deck, m)) } else { vec![] };
    list.into_iter()
        .skip(ask.skip)
        .take(ask.take)
        .map(|(score, c)| {
            let done = finishes.get(&c);
            let bits = m.role_bits[c as usize];
            Idea {
                card: c,
                score,
                why: why(d, m, deck, &s, c, done),
                replaces: cuts
                    .iter()
                    .take(25)
                    .find(|x| m.role_bits[x.card as usize] & bits & !1 != 0)
                    .or(cuts.first())
                    .map(|x| x.card),
                sort: if d.facts[c as usize].popularity >= 0.72 { "staple" } else if d.facts[c as usize].popularity <= 0.5 { "gem" } else { "" },
                rarity: how_rare(d, c),
                combos: done.map_or(0, |l| l.len()),
            }
        })
        .collect()
}

pub fn why(d: &Data, m: &Model, deck: &Deck, s: &Sense, c: u32, done: Option<&Vec<&Found>>) -> Vec<Why> {
    let mut out = vec![];
    if let Some(f) = done.and_then(|l| l.first()) {
        let with: Vec<u32> = f.cards.iter().chain(&f.fills).copied().filter(|x| *x != c).collect();
        out.push(Why { text: format!("Finishes a combo: {}", f.gives.iter().find(|g| crate::combos::wins(g)).or(f.gives.first()).cloned().unwrap_or_default()), cards: with });
    }
    let mut groups: HashMap<(&'static str, u16, bool), (f32, Vec<u32>)> = HashMap::new();
    let mut links = vec![];
    for (x, _) in deck.all() {
        if d.facts[x as usize].basic {
            continue;
        }
        links.clear();
        m.links(c, x, &mut links);
        m.links(x, c, &mut links);
        for l in &links {
            let g = groups.entry((l.kind, l.e, l.a == c)).or_default();
            let plan = if l.kind == "tribe" { s.tribes.get(&l.e).copied().unwrap_or(0.1) } else { s.plan[l.e as usize] };
            g.0 += l.s * (0.2 + plan) * if deck.commanders.contains(&x) { 4.0 } else { 1.0 };
            if deck.commanders.contains(&x) {
                g.1.insert(0, x)
            } else {
                g.1.push(x)
            }
        }
    }
    let mut groups: Vec<_> = groups.into_iter().collect();
    groups.sort_by(|a, b| b.1 .0.total_cmp(&a.1 .0).then(a.0.cmp(&b.0)));
    for ((kind, e, gives), (_, cards)) in groups.into_iter().take(3) {
        let text = match (kind, gives) {
            ("tribe", true) => format!("{}: your deck rewards them", m.kinds[e as usize]),
            ("tribe", false) => format!("Rewards {} cards", m.kinds[e as usize]),
            ("clash", _) => format!("Gets in the way of: {}", m.engines[e as usize].name.to_lowercase()),
            ("multiplier", true) => format!("Gets multiplied: {}", m.engines[e as usize].name.to_lowercase()),
            ("multiplier", false) => format!("Multiplies: {}", m.engines[e as usize].name.to_lowercase()),
            (_, true) => format!("{}: {}", m.engines[e as usize].name, m.engines[e as usize].maker),
            (_, false) => format!("{}: {}", m.engines[e as usize].name, m.engines[e as usize].wanter),
        };
        out.push(Why { text, cards });
    }
    for r in m.role_ids(c).filter(|r| *r > 0) {
        if s.targets[r] > s.roles[r] {
            out.push(Why { text: format!("{}: you have {} of about {}", m.roles[r].name, s.roles[r], s.targets[r]), cards: vec![] });
            break;
        }
    }
    out
}

#[derive(Serialize)]
pub struct Cut {
    pub card: u32,
    pub worth: f32,
    pub reasons: Vec<Why>,
}

/// Cards in the order they could go, weakest first.
pub fn cuts(d: &Data, m: &Model, deck: &Deck, s: &Sense, combos: &[Found], mana: &numbers::Mana) -> Vec<Cut> {
    let ids: Vec<u32> = deck.cards.iter().map(|c| c.0).filter(|c| !d.facts[*c as usize].land).collect();
    let mut out: Vec<Cut> = ids
        .iter()
        .map(|c| {
            let mut reasons = vec![];
            let mut links = vec![];
            for (x, _) in deck.all() {
                if x != *c && !d.facts[x as usize].basic {
                    m.links(*c, x, &mut links);
                    m.links(x, *c, &mut links);
                }
            }
            let good: HashSet<u32> = links.iter().filter(|l| l.kind != "clash" && l.s > 0.3).map(|l| if l.a == *c { l.b } else { l.a }).collect();
            let bad: Vec<u32> = links.iter().filter(|l| l.kind == "clash" && l.b == *c).map(|l| l.a).collect();
            let mut worth = fit(m, s, deck, *c) + some(good.len() as f32) * 0.5;
            let in_combo = combos.iter().filter(|f| f.missing.is_empty() && f.needs.is_empty() && (f.cards.contains(c) || f.fills.contains(c))).count();
            worth += (in_combo as f32 * 0.5).min(1.5);
            // Cards nearly every deck plays earn their place without links.
            let loved = d.facts[*c as usize].popularity > 0.8;
            worth += if loved { 0.6 } else { 0.0 };
            if good.len() <= 2 && !loved {
                reasons.push(Why { text: if good.is_empty() { "Works with nothing else here".into() } else { format!("Works with only {} other card{}", good.len(), if good.len() == 1 { "" } else { "s" }) }, cards: good.iter().copied().collect() });
            }
            let bits = role_bits(m, deck, *c);
            let mut useful = false;
            for r in 1..m.roles.len() {
                if bits >> r & 1 == 0 {
                    continue;
                }
                if s.targets[r] > 0 && s.roles[r] > s.targets[r] + 2 {
                    worth -= 0.25;
                    reasons.push(Why {
                        text: format!("You have {} cards for {}, about {} is usual", s.roles[r], m.roles[r].name.to_lowercase(), s.targets[r]),
                        cards: vec![],
                    });
                } else if s.targets[r] > 0 {
                    useful = true;
                    worth += 0.45;
                }
            }
            if !useful && in_combo == 0 && good.len() <= 2 {
                worth -= 0.3;
            }
            if let Some(h) = mana.hard.iter().find(|h| h.card == *c) {
                worth -= (0.85 - h.chance as f32) * 1.2;
                let n = (h.chance.max(0.0) * 10.0).round() as u32;
                reasons.push(Why { text: if n == 0 { "Your lands cannot cast it".into() } else { format!("Stuck in hand when you want it in about {} of 10 games", 10 - n.min(9)) }, cards: vec![] });
            }
            let cost = d.cards[*c as usize].v;
            if cost >= 6.0 {
                worth -= (cost - 5.0) * 0.08;
                reasons.push(Why { text: format!("Costs {cost:.0} mana"), cards: vec![] });
            }
            if !bad.is_empty() {
                reasons.push(Why { text: "Gets in the way of cards you run".into(), cards: bad });
            }
            worth += d.facts[*c as usize].popularity * 0.5;
            if reasons.is_empty() {
                reasons.push(Why { text: "Fits, but less than the others".into(), cards: vec![] });
            }
            Cut { card: *c, worth, reasons }
        })
        .collect();
    out.sort_by(|a, b| a.worth.total_cmp(&b.worth).then(a.card.cmp(&b.card)));
    out
}

#[derive(Serialize)]
pub struct WebLink {
    a: u32,
    b: u32,
    kind: &'static str,
    /// Engine or creature type, as shown.
    label: String,
    key: String,
    s: f32,
}

#[derive(Serialize)]
pub struct RoleCount {
    id: String,
    name: String,
    have: u32,
    target: u32,
    cards: Vec<u32>,
    fine: Vec<(String, String, Vec<u32>)>,
}

#[derive(Serialize)]
pub struct PlanPart {
    key: String,
    name: String,
    weight: f32,
    makers: Vec<u32>,
    wanters: Vec<u32>,
}

#[derive(Serialize)]
pub struct ComboOut {
    #[serde(flatten)]
    found: Found,
    /// Chance to have every piece by turn 5, 7 and 10, tutors counted as any piece.
    odds: [f64; 3],
    stops: Vec<String>,
    bracket: u8,
}

#[derive(Serialize)]
pub struct Analysis {
    size: u32,
    identity: u8,
    problems: Vec<Why>,
    links: Vec<WebLink>,
    combos: Vec<ComboOut>,
    roles: Vec<RoleCount>,
    plan: Vec<PlanPart>,
    guessed: bool,
    mana: numbers::Mana,
    bracket: numbers::Bracket,
    cuts: Vec<Cut>,
    loners: Vec<u32>,
    practice: numbers::Practice,
    alone: numbers::Practice,
    routes: Vec<numbers::Route>,
    score: u32,
    score_parts: Vec<(String, u32)>,
}

pub fn analyze(d: &Data, m: &Model, co: Option<&Combos>, deck: &Deck, away: usize, games: u32) -> Analysis {
    let s = sense(d, m, deck);
    let found = co.map(|c| c.find(d, deck, away, 300)).unwrap_or_default();
    let done: Vec<Found> = found.iter().filter(|f| f.missing.is_empty() && f.needs.is_empty()).cloned().collect();
    let mana = numbers::mana(d, deck, m);
    let practice = numbers::practice(d, deck, &done, m, games, true);
    let alone = if deck.commanders.is_empty() { practice.clone() } else { numbers::practice(d, deck, &done, m, games / 2, false) };
    let bracket = numbers::bracket(d, deck, &done, practice.win_turn.filter(|_| deck.size() >= 90), m);
    let cards: Vec<u32> = deck.all().map(|c| c.0).filter(|c| !d.facts[*c as usize].basic).collect();
    let mut links: Vec<Link> = vec![];
    for a in &cards {
        for b in &cards {
            m.links(*a, *b, &mut links);
        }
    }
    let busy: HashSet<u32> = links.iter().filter(|l| l.kind != "clash" && l.s > 0.28).flat_map(|l| [l.a, l.b]).chain(done.iter().flat_map(|f| f.cards.iter().copied())).collect();
    let loners: Vec<u32> = cards.iter().copied().filter(|c| !busy.contains(c) && !d.facts[*c as usize].land).collect();
    let all = (deck.size().max(100) - deck.commanders.len() as u32).max(60);
    let tutors = s.roles[m.roles.iter().position(|r| r.id == "tutor").unwrap()];
    let combos = found
        .iter()
        .map(|f| {
            let pieces = f.cards.iter().chain(&f.fills).filter(|c| !deck.commanders.contains(c)).count() as u32;
            let t = tutors.min(all - pieces);
            let small = f.cards.len() + f.fills.len() + f.needs.len() <= 2;
            ComboOut {
                odds: [11, 13, 16].map(|n| numbers::together(all, pieces, t, n)),
                stops: stoppers(d, f),
                bracket: if small && f.counts { 4 } else { 2 },
                found: f.clone(),
            }
        })
        .collect();
    let mut fine_at = 0;
    let roles: Vec<RoleCount> = m
        .roles
        .iter()
        .enumerate()
        .map(|(r, role)| {
            let mine: Vec<u32> = deck.all().map(|c| c.0).filter(|c| role_bits(m, deck, *c) >> r & 1 == 1).collect();
            let fine = role
                .fine
                .iter()
                .map(|(id, name)| {
                    let k = fine_at;
                    fine_at += 1;
                    (id.clone(), name.clone(), mine.iter().copied().filter(|c| m.fine_bits[*c as usize] >> k & 1 == 1).collect())
                })
                .collect();
            RoleCount { id: role.id.clone(), name: role.name.clone(), have: s.roles[r], target: s.targets[r], cards: mine, fine }
        })
        .collect();
    let mut plan: Vec<PlanPart> = (0..m.engines.len())
        .filter(|e| s.plan[*e] > 0.0)
        .map(|e| PlanPart {
            key: m.engines[e].id.clone(),
            name: m.engines[e].name.clone(),
            weight: s.plan[e],
            makers: cards.iter().copied().filter(|c| m.makes[*c as usize] >> e & 1 == 1).collect(),
            wanters: cards.iter().copied().filter(|c| m.wants[*c as usize] >> e & 1 == 1).collect(),
        })
        .chain(s.tribes.iter().map(|(k, w)| PlanPart {
            key: m.kinds[*k as usize].clone(),
            name: format!("{} cards", m.kinds[*k as usize]),
            weight: *w,
            makers: cards.iter().copied().filter(|c| m.kind_of[*c as usize].contains(k)).collect(),
            wanters: cards.iter().copied().filter(|c| m.kind_wanted[*c as usize].contains(k)).collect(),
        }))
        .collect();
    plan.sort_by(|a, b| b.weight.total_cmp(&a.weight).then(a.key.cmp(&b.key)));
    let problems = problems(d, deck);
    // The score: does it do its jobs, does it pull together, can it cast its cards.
    let jobs: Vec<f32> = roles.iter().filter(|r| r.target > 0).map(|r| (r.have as f32 / r.target as f32).min(1.0)).collect();
    let jobs = jobs.iter().sum::<f32>() / jobs.len().max(1) as f32;
    let spells: Vec<u32> = cards.iter().copied().filter(|c| !d.facts[*c as usize].land).collect();
    let tops: u64 = (0..m.engines.len()).filter(|e| s.plan[*e] >= 0.45).map(|e| 1u64 << e).sum();
    let kinds: Vec<u16> = s.tribes.iter().filter(|x| *x.1 >= 0.45).map(|x| *x.0).collect();
    let on = spells
        .iter()
        .filter(|c| {
            let i = **c as usize;
            (m.makes[i] | m.wants[i] | m.multiplies[i]) & tops != 0 || kinds.iter().any(|k| m.kind_of[i].contains(k) || m.kind_wanted[i].contains(k))
        })
        .count() as f32;
    let pull = (on / spells.len().max(1) as f32 / 0.65).min(1.0);
    let hard = 1.0 - (mana.hard.len() as f32 / 12.0).min(1.0);
    let lands = 1.0 - ((mana.lands as f32 - mana.target_lands as f32).abs() / 10.0).min(1.0);
    let casting = (hard + lands) / 2.0;
    let pct = |x: f32| (x * 100.0).round() as u32;
    let score = pct(jobs * 0.35 + pull * 0.4 + casting * 0.25);
    let cuts = cuts(d, m, deck, &s, &found, &mana);
    Analysis {
        size: deck.size(),
        identity: deck.identity(d),
        problems,
        links: links
            .iter()
            .map(|l| WebLink { a: l.a, b: l.b, kind: l.kind, label: m.say(l).0, key: if l.kind == "tribe" { m.kinds[l.e as usize].clone() } else { m.engines[l.e as usize].id.clone() }, s: l.s })
            .collect(),
        combos,
        roles,
        plan,
        guessed: s.guessed,
        routes: numbers::routes(d, deck, &done),
        mana,
        bracket,
        cuts,
        loners,
        practice,
        alone,
        score,
        score_parts: vec![("Does every job".into(), pct(jobs)), ("Pulls together".into(), pct(pull)), ("Can cast its cards".into(), pct(casting))],
    }
}

fn problems(d: &Data, deck: &Deck) -> Vec<Why> {
    let mut out = vec![];
    let id = deck.identity(d);
    let mut say = |text: &str, cards: Vec<u32>| {
        if !cards.is_empty() {
            out.push(Why { text: text.into(), cards })
        }
    };
    let any = |f: &dyn Fn(u32, u32) -> bool| deck.cards.iter().filter(|(c, n)| f(*c, *n)).map(|c| c.0).collect::<Vec<_>>();
    say("Banned in Commander", any(&|c, _| d.cards[c as usize].ban));
    if !deck.commanders.is_empty() {
        say("Outside your commander's colours", any(&|c, _| d.facts[c as usize].identity & !id != 0));
    }
    say("More than one copy", any(&|c, n| {
        let f = &d.facts[c as usize];
        n > 1 && !f.basic && !f.text.contains("a deck can have any number of cards named") && !(f.text.contains("a deck can have up to seven") && n <= 7) && !(f.text.contains("a deck can have up to nine") && n <= 9)
    }));
    say("Cannot be a commander", deck.commanders.iter().copied().filter(|c| !d.facts[*c as usize].commander).collect());
    if deck.commanders.len() == 2 {
        let pair = |c: u32| {
            let t = &d.facts[c as usize];
            d.has_slug(c, "pair-commander") || t.text.contains("partner") || t.text.contains("choose a background") || t.types.contains("background") || t.text.contains("doctor's companion") || t.types.contains("time lord") || t.text.contains("friends forever")
        };
        say("These two cannot be commanders together", if deck.commanders.iter().all(|c| pair(*c)) { vec![] } else { deck.commanders.clone() });
    }
    out
}

/// Cards that do much the same as this one.
pub fn similar(d: &Data, card: u32, within: Option<u8>, most: usize) -> Vec<u32> {
    let mine = &d.card_tags[card as usize];
    let n = d.cards.len() as f32;
    let weight = |t: &u16| (n / (d.tags[*t as usize].c.len() as f32 + 3.0)).ln().max(0.0);
    let skip = |t: &u16| {
        let s = &d.tags[*t as usize].s;
        s.contains("cycle") || s.contains("alliter") || s.contains("name") || s.contains("vanilla") || s.contains("unique") || s.contains("type-") || s.contains("set-s")
    };
    let mine: Vec<u16> = mine.iter().copied().filter(|t| !skip(t)).collect();
    let me = &d.facts[card as usize];
    let mut list: Vec<(f32, u32)> = (0..d.cards.len() as u32)
        .filter(|i| *i != card && !d.cards[*i as usize].ban && within.is_none_or(|w| d.facts[*i as usize].identity & !w == 0))
        .map(|i| {
            let theirs = &d.card_tags[i as usize];
            let shared: f32 = mine.iter().filter(|t| theirs.binary_search(t).is_ok()).map(weight).sum();
            let extra: f32 = theirs.iter().filter(|t| !skip(t) && mine.binary_search(t).is_err()).map(weight).sum();
            let f = &d.facts[i as usize];
            let shape = if f.creature == me.creature && f.land == me.land && f.permanent == me.permanent { 1.0 } else { 0.8 };
            let cost = 1.0 / (1.0 + (d.cards[i as usize].v - d.cards[card as usize].v).abs() * 0.08);
            (shared / (4.0 + shared + extra * 0.5) * shape * cost + f.popularity * 0.05, i)
        })
        .collect();
    list.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(&b.1)));
    list.into_iter().take(most).map(|x| x.1).collect()
}

#[derive(Deserialize, Default)]
pub struct Wish {
    #[serde(default)]
    pub plan: HashMap<String, f32>,
    /// Exact colours, or none for any.
    #[serde(default)]
    pub colors: Option<u8>,
    #[serde(default)]
    pub card: Option<u32>,
    #[serde(default)]
    pub gems: bool,
    #[serde(default = "twenty")]
    pub take: usize,
}

/// Commanders for a theme, colours or a card somebody loves.
pub fn commanders(d: &Data, m: &Model, co: Option<&Combos>, w: &Wish) -> Vec<(u32, f32, Vec<String>)> {
    let pet = w.card.map(|c| c as usize);
    let with: HashMap<u32, usize> = match (w.card, co) {
        (Some(c), Some(co)) => {
            let mut h = HashMap::new();
            for i in co.with(c, 3000) {
                for x in &co.rows[i as usize].1 {
                    *h.entry(x.0).or_insert(0) += 1;
                }
            }
            h
        }
        _ => HashMap::new(),
    };
    let mut out: Vec<(u32, f32, Vec<String>)> = (0..d.cards.len() as u32)
        .filter(|i| d.facts[*i as usize].commander && !d.facts[*i as usize].types.contains("background"))
        .filter(|i| w.colors.is_none_or(|c| d.facts[*i as usize].identity == c))
        .filter(|i| pet.is_none_or(|p| d.facts[p].identity & !d.facts[*i as usize].identity == 0 && p != *i as usize))
        .filter_map(|i| {
            let (mut v, mut why) = (0.0, vec![]);
            for (key, weight) in &w.plan {
                if let Some(e) = m.engines.iter().position(|e| e.id == *key) {
                    if m.wants[i as usize] >> e & 1 == 1 {
                        v += weight;
                        why.push(format!("{}: {}", m.engines[e].name, m.engines[e].wanter));
                    } else if (m.makes[i as usize] | m.multiplies[i as usize]) >> e & 1 == 1 {
                        v += weight * 0.6;
                        why.push(format!("{}: {}", m.engines[e].name, m.engines[e].maker));
                    }
                } else if let Some(k) = m.kinds.iter().position(|k| k == key) {
                    if m.kind_wanted[i as usize].contains(&(k as u16)) {
                        v += weight * 1.2;
                        why.push(format!("Rewards {} cards", m.kinds[k]));
                    } else if m.kind_of[i as usize].contains(&(k as u16)) {
                        v += weight * 0.3;
                    }
                }
            }
            if let Some(p) = pet {
                let mut links = vec![];
                m.links(p as u32, i, &mut links);
                let wanted = links.len();
                m.links(i, p as u32, &mut links);
                for (n, l) in links.iter().enumerate() {
                    if l.kind == "clash" {
                        v -= 1.0;
                        continue;
                    }
                    v += l.s * if n < wanted { 1.2 } else { 1.0 };
                    let (name, _) = m.say(l);
                    if !why.iter().any(|w: &String| *w == name) {
                        why.push(name);
                    }
                }
                if let Some(n) = with.get(&i) {
                    v += 0.6 + (*n as f32).ln() * 0.25;
                    why.push(format!("{} known combo{} together", n, if *n == 1 { "" } else { "s" }));
                }
                // A tighter colour identity is a closer match.
                v -= (d.facts[i as usize].identity.count_ones() as f32 - d.facts[p].identity.count_ones() as f32) * 0.05;
            }
            if v <= 0.0 && !(w.plan.is_empty() && pet.is_none()) {
                return None;
            }
            let pop = d.facts[i as usize].popularity;
            v += if w.gems { (1.0 - pop) * 0.3 } else { pop * 0.5 };
            Some((i, v, why))
        })
        .collect();
    out.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
    out.truncate(w.take);
    out
}

/// A whole mana base: the deck's colours first, then lands that help the plan.
pub fn mana_base(d: &Data, m: &Model, deck: &Deck) -> Vec<(u32, u32, String)> {
    let id = deck.identity(d);
    let colors = id.count_ones();
    let mut bare = deck.clone();
    bare.cards.retain(|(c, _)| !d.facts[*c as usize].land);
    let mana = numbers::mana(d, &bare, m);
    let s = sense(d, m, deck);
    let total = s.targets[0];
    let special = match colors { 0 => 12, 1 => 9, 2 => 19, 3 => 27, 4 => 31, _ => 33 }.min(total);
    let sum: u32 = mana.wanted.iter().sum::<u32>().max(1);
    let mut list: Vec<(f32, u32, String)> = vec![];
    for i in 0..d.cards.len() as u32 {
        let (c, f) = (&d.cards[i as usize], &d.facts[i as usize]);
        if !f.land || f.basic || c.ban || f.identity & !id != 0 || c.pr.is_none() || f.creature {
            continue;
        }
        let any = f.text.contains("any color") && f.text.contains("add one mana") || f.text.contains("commander's color identity") || f.text.contains("any type that a land an opponent") ;
        let fetch = f.text.contains("search your library for");
        let covers = (0..5).filter(|k| id >> k & 1 == 1).filter(|k| {
            f.makes[*k] || any || (fetch && (f.text.contains(["plains", "island", "swamp", "mountain", "forest"][*k]) || f.text.contains("basic land")))
        });
        let (mut n, mut need) = (0, 0.0);
        for k in covers {
            n += 1;
            need += mana.wanted[k] as f32 / sum as f32;
        }
        let tapped = (f.text.contains("enters tapped") || f.text.contains("onto the battlefield tapped")) && !f.text.contains("unless") && !f.text.contains("you may pay") && !f.text.contains("if you don't");
        let mut v = match (n, colors) {
            // In one colour, a land that only makes any colour is a worse basic.
            (_, 0..=1) if any => -2.5,
            (_, 0..=1) => 0.0,
            (0..=1, _) => -0.6,
            (k, _) => 0.5 + k as f32 * 0.25 + need * 0.8,
        };
        let fits = fit(m, &s, deck, i).min(1.2);
        v += f.popularity * 1.5 + fits * if colors >= 3 { 0.35 } else { 0.7 } - if tapped { 0.6 } else { 0.0 };
        if f.text.contains("cumulative upkeep") || d.cards[i as usize].gc {
            v -= 0.8;
        }
        let why = if n >= 2 { format!("Makes {n} of your colours{}", if tapped { ", enters tapped" } else { "" }) } else if fits > 0.5 { "Helps your plan".into() } else if f.popularity > 0.5 { "Does more than make mana, and many decks play it".into() } else { "Does more than make mana".into() };
        list.push((v, i, why));
    }
    list.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(&b.1)));
    let mut out: Vec<(u32, u32, String)> = list.into_iter().take(special as usize).map(|x| (x.1, 1, x.2)).collect();
    let basics = total - out.len() as u32;
    let names = ["Plains", "Island", "Swamp", "Mountain", "Forest"];
    if colors == 0 {
        out.extend(d.find("Wastes").map(|c| (c, basics, "Basic land".into())));
        return out;
    }
    let mine: Vec<usize> = (0..5).filter(|k| id >> k & 1 == 1).collect();
    let weight = |k: usize| (mana.wanted[k] as f32).max(1.0);
    let all: f32 = mine.iter().map(|k| weight(*k)).sum();
    let mut left = basics;
    for (n, k) in mine.iter().enumerate() {
        let c = if n + 1 == mine.len() { left } else { ((basics as f32 * weight(*k) / all).round() as u32).min(left) };
        left -= c;
        if c > 0 {
            out.extend(d.find(names[*k]).map(|i| (i, c, format!("{} of your coloured costs", if mana.wanted[*k] == 0 { "Few".into() } else { format!("{:.0}%", mana.wanted[*k] as f32 / sum as f32 * 100.0) }))));
        }
    }
    out
}

#[derive(Deserialize)]
pub struct HandAsk {
    pub deck: Deck,
    /// Empty: a hand is dealt.
    #[serde(default)]
    pub hand: Vec<u32>,
    /// Permanents already in play, for starting from a set-up board.
    #[serde(default)]
    pub table: Vec<u32>,
    #[serde(default)]
    pub seed: u64,
    /// Cards already given up to mulligans.
    #[serde(default)]
    pub down: usize,
}

#[derive(Serialize)]
pub struct Hand {
    pub hand: Vec<u32>,
    /// What comes next, to play on from here.
    pub library: Vec<u32>,
    pub keep: bool,
    pub value: f32,
    pub usual: f32,
    pub next: f32,
    pub reasons: Vec<String>,
}

pub fn hand(d: &Data, m: &Model, ask: &HandAsk) -> Hand {
    let deck = &ask.deck;
    let mut dice = Dice(ask.seed.wrapping_mul(0x9E3779B97F4A7C15) | 1);
    let mut library: Vec<u32> = deck.cards.iter().flat_map(|(c, n)| std::iter::repeat_n(*c, *n as usize)).collect();
    for c in &ask.table {
        if let Some(i) = library.iter().position(|x| x == c) {
            library.swap_remove(i);
        }
    }
    dice.mix(&mut library);
    let size = 7usize.min(library.len());
    let mine: Vec<u32> = if ask.hand.is_empty() { library.drain(..size).collect() } else {
        for c in &ask.hand {
            if let Some(i) = library.iter().position(|x| x == c) {
                library.swap_remove(i);
            }
        }
        ask.hand.clone()
    };
    let role = |id: &str| m.roles.iter().position(|r| r.id == id).unwrap();
    let (ramp, draw) = (role("ramp"), role("draw"));
    let boss: Vec<u32> = deck.commanders.iter().map(|c| d.cards[*c as usize].v as u32).collect();
    // Worth of a start: mana spent by turn five, with a little for cards drawn.
    let play = |hand: &[u32], library: &[u32], toss: usize| -> f32 {
        let mut hand: Vec<u32> = hand.to_vec();
        for _ in 0..toss {
            let lands = hand.iter().filter(|c| d.facts[**c as usize].land).count();
            let worst = (0..hand.len()).max_by_key(|i| {
                let f = &d.facts[hand[*i] as usize];
                if f.land { if lands > 4 { 100 } else { -1 } } else { d.cards[hand[*i] as usize].v as i32 }
            });
            if let Some(i) = worst { hand.remove(i); }
        }
        let (mut lands, mut extra, mut colors, mut spent) = (0u32, 0u32, 0u8, 0.0f32);
        for c in &ask.table {
            let f = &d.facts[*c as usize];
            if f.land { lands += 1; colors |= f.identity | if f.text.contains("any color") { 31 } else { 0 } }
            else if m.role_bits[*c as usize] >> ramp & 1 == 1 { extra += 1 }
        }
        let mut next = library.iter();
        let mut command = boss.clone();
        for turn in 1..=5 {
            hand.extend(next.next());
            let pick = hand.iter().enumerate().filter(|(_, c)| d.facts[**c as usize].land).max_by_key(|(_, c)| (d.facts[**c as usize].makes_mask() & !colors).count_ones());
            if let Some((i, _)) = pick {
                let c = hand.swap_remove(i);
                let f = &d.facts[c as usize];
                lands += 1;
                colors |= f.makes_mask() | if f.text.contains("any color") || f.text.contains("search your library") { 31 } else { 0 };
            }
            let mut mana = lands + extra;
            loop {
                let can = |c: &u32| {
                    let f = &d.facts[*c as usize];
                    !f.land && d.cards[*c as usize].v as u32 <= mana && d.cards[*c as usize].v > 0.0 && (0..5).all(|k| f.pips[k] == 0 || colors >> k & 1 == 1)
                };
                let best = hand.iter().enumerate().filter(|(_, c)| can(c)).max_by_key(|(_, c)| {
                    let r = m.role_bits[**c as usize] >> ramp & 1 == 1 && turn < 5;
                    d.cards[**c as usize].v as u32 + if r { 10 } else { 0 }
                }).map(|x| x.0);
                match best {
                    Some(i) => {
                        let c = hand.swap_remove(i);
                        let v = d.cards[c as usize].v;
                        mana -= v as u32;
                        spent += v;
                        let bits = m.role_bits[c as usize];
                        if bits >> ramp & 1 == 1 { extra += 1 }
                        if bits >> draw & 1 == 1 { hand.extend(next.next()); spent += 0.5 }
                    }
                    None => {
                        if let Some(i) = command.iter().position(|v| *v <= mana) {
                            mana -= command[i];
                            spent += command.swap_remove(i) as f32 * 1.2;
                        } else { break }
                    }
                }
            }
        }
        spent
    };
    let shown = library.clone();
    let runs = 240;
    let mut value = 0.0;
    for _ in 0..runs {
        dice.mix(&mut library);
        value += play(&mine, &library, 0) / runs as f32;
    }
    let mut pool: Vec<u32> = library.iter().chain(&mine).copied().collect();
    let mut average = |toss: usize| -> f32 {
        (0..runs).map(|_| {
            dice.mix(&mut pool);
            play(&pool[..size.min(pool.len())], &pool[size.min(pool.len())..], toss)
        }).sum::<f32>() / runs as f32
    };
    let usual = average(0);
    // The first new hand is free in Commander, the ones after cost a card each.
    let next = average(ask.down);
    let lands = mine.iter().filter(|c| d.facts[**c as usize].land).count();
    let mut reasons = vec![format!("{lands} land{}", if lands == 1 { "" } else { "s" })];
    let colors = mine.iter().filter(|c| d.facts[**c as usize].land).fold(0, |a, c| a | d.facts[*c as usize].makes_mask() | if d.facts[*c as usize].text.contains("any color") || d.facts[*c as usize].text.contains("search your library") { 31 } else { 0 });
    let id = deck.identity(d);
    let lost: Vec<&str> = (0..5).filter(|k| id >> k & 1 == 1 && colors >> k & 1 == 0).map(|k| ["white", "blue", "black", "red", "green"][k]).collect();
    if lands > 0 && !lost.is_empty() {
        reasons.push(format!("No {} mana yet", lost.join(" or ")));
    }
    let early = mine.iter().filter(|c| !d.facts[**c as usize].land && d.cards[**c as usize].v <= 3.0).count();
    reasons.push(format!("{early} play{} for the first three turns", if early == 1 { "" } else { "s" }));
    if mine.iter().any(|c| m.role_bits[*c as usize] >> ramp & 1 == 1 && !d.facts[*c as usize].land) {
        reasons.push("Has ramp".into());
    }
    if mine.iter().any(|c| m.role_bits[*c as usize] >> draw & 1 == 1 && !d.facts[*c as usize].land) {
        reasons.push("Has card draw".into());
    }
    Hand { keep: value >= next * 0.94, hand: mine, library: shown, value, usual, next, reasons }
}

impl crate::data::Facts {
    pub fn makes_mask(&self) -> u8 {
        (0..5).filter(|k| self.makes[*k]).map(|k| 1 << k).sum()
    }
}

#[derive(Deserialize)]
pub struct HuntAsk {
    pub deck: Deck,
    /// Look for partners for these; empty means every card in the deck.
    #[serde(default)]
    pub cards: Vec<u32>,
    /// Partners from every legal card in the deck's colours, not only from the deck.
    #[serde(default)]
    pub all: bool,
    #[serde(default = "twenty")]
    pub take: usize,
}

/// Pairs worth giving to the combo lab: each one feeds the other. The flag says Spellbook has it.
pub fn hunt(d: &Data, m: &Model, co: Option<&Combos>, ask: &HuntAsk) -> Vec<(u32, u32, f32, bool)> {
    let open = ask.deck.open(d);
    let mine: Vec<u32> = ask.deck.all().map(|c| c.0).filter(|c| !d.facts[*c as usize].basic).collect();
    let from = if ask.cards.is_empty() { mine.clone() } else { ask.cards.clone() };
    let to: Vec<u32> = if ask.all {
        (0..d.cards.len() as u32).filter(|i| !d.cards[*i as usize].ban && !d.facts[*i as usize].basic && d.facts[*i as usize].identity & !open == 0).collect()
    } else {
        mine
    };
    let known: HashSet<(u32, u32)> = co
        .iter()
        .flat_map(|c| &c.rows)
        .filter(|r| r.1.len() == 2 && r.2.is_empty())
        .map(|r| (r.1[0].0.min(r.1[1].0), r.1[0].0.max(r.1[1].0)))
        .collect();
    let mut seen = HashSet::new();
    let mut out = vec![];
    let mut links = vec![];
    for a in &from {
        for b in &to {
            let (x, y) = (*a as usize, *b as usize);
            if a == b || m.makes[x] & m.wants[y] == 0 || m.makes[y] & m.wants[x] == 0 || !seen.insert((*a.min(b), *a.max(b))) {
                continue;
            }
            links.clear();
            m.links(*a, *b, &mut links);
            let one: f32 = links.iter().filter(|l| l.kind != "clash").map(|l| l.s).sum();
            links.clear();
            m.links(*b, *a, &mut links);
            let two: f32 = links.iter().filter(|l| l.kind != "clash").map(|l| l.s).sum();
            // Repeatable text is what loops are made of.
            let busy = |i: usize| d.facts[i].text.matches(':').count().min(2) as f32 * 0.2 + d.facts[i].text.matches("whenever").count().min(2) as f32 * 0.25;
            out.push((*a, *b, one.min(two) * 2.0 + one.max(two) * 0.3 + busy(x) + busy(y), known.contains(&(*a.min(b), *a.max(b)))));
        }
    }
    out.sort_by(|a, b| b.2.total_cmp(&a.2).then((a.0, a.1).cmp(&(b.0, b.1))));
    out.truncate(ask.take);
    out
}
