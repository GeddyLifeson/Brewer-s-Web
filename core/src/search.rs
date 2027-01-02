//! Scryfall-style filters and plain words, in one box.

use crate::data::{mask, plain, Data};
use std::collections::HashMap;

#[derive(Debug, Clone)]
pub enum Test {
    All(Vec<Test>),
    Any(Vec<Test>),
    Not(Box<Test>),
    Name(String),
    Exact(String),
    Text(String),
    TextPattern(regex_lite::Regex),
    Type(String),
    Keyword(String),
    Tag(Vec<u16>),
    Colors(Op, u8),
    Identity(Op, u8),
    ColorCount(Op, f32, bool),
    Value(Op, f32),
    Power(Op, f32),
    Toughness(Op, f32),
    Rank(Op, f32),
    Year(Op, f32),
    Rarity(Op, u8),
    Set(String),
    Cost(Op, String),
    Makes(String),
    Is(String),
    Nothing,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Op {
    Has,
    Eq,
    Ne,
    Lt,
    Le,
    Gt,
    Ge,
}

impl Op {
    fn cmp(self, a: f32, b: f32) -> bool {
        match self {
            Op::Has | Op::Eq => a == b,
            Op::Ne => a != b,
            Op::Lt => a < b,
            Op::Le => a <= b,
            Op::Gt => a > b,
            Op::Ge => a >= b,
        }
    }
    fn set(self, a: u8, b: u8, has: bool) -> bool {
        match self {
            // c:uw means "at least these"; id:uw means "fits in these".
            Op::Has if has => a & b == b,
            Op::Has | Op::Le => a & !b == 0,
            Op::Eq => a == b,
            Op::Ne => a != b,
            Op::Ge => a & b == b,
            Op::Lt => a & !b == 0 && a != b,
            Op::Gt => a & b == b && a != b,
        }
    }
}

pub struct Query {
    pub test: Test,
    pub words: Vec<String>,
    pub problems: Vec<String>,
}

fn tokens(text: &str) -> Vec<String> {
    let mut out = vec![];
    let mut now = String::new();
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        match c {
            '(' | ')' if now.is_empty() || c == ')' => {
                if !now.is_empty() {
                    out.push(std::mem::take(&mut now));
                }
                out.push(c.to_string());
            }
            '-' if now.is_empty() && chars.peek() == Some(&'(') => out.push("-".into()),
            '"' | '/' if c == '"' || now.ends_with([':', '=']) => {
                now.push(c);
                let mut escaped = false;
                for d in chars.by_ref() {
                    now.push(d);
                    if d == c && !escaped {
                        break;
                    }
                    escaped = d == '\\' && !escaped;
                }
            }
            c if c.is_whitespace() => {
                if !now.is_empty() {
                    out.push(std::mem::take(&mut now));
                }
            }
            c => now.push(c),
        }
    }
    if !now.is_empty() {
        out.push(now);
    }
    out
}

pub fn parse(d: &Data, text: &str) -> Query {
    let t = tokens(text);
    let mut q = Query { test: Test::Nothing, words: vec![], problems: vec![] };
    let mut at = 0;
    q.test = any(d, &t, &mut at, &mut q.words, &mut q.problems);
    q
}

fn any(d: &Data, t: &[String], at: &mut usize, words: &mut Vec<String>, problems: &mut Vec<String>) -> Test {
    let mut options = vec![];
    loop {
        let mut all = vec![];
        while *at < t.len() && t[*at] != ")" && !t[*at].eq_ignore_ascii_case("or") {
            let mut negative = false;
            if t[*at] == "-" {
                negative = true;
                *at += 1;
            }
            let one = if t.get(*at).is_some_and(|x| x == "(") {
                *at += 1;
                let inner = any(d, t, at, words, problems);
                *at += 1;
                Some(inner)
            } else if *at < t.len() {
                let x = t[*at].clone();
                *at += 1;
                if x.eq_ignore_ascii_case("and") {
                    None
                } else {
                    term(d, &x, words, problems)
                }
            } else {
                None
            };
            if let Some(one) = one {
                all.push(if negative { Test::Not(Box::new(one)) } else { one });
            }
        }
        options.push(Test::All(all));
        if *at < t.len() && t[*at].eq_ignore_ascii_case("or") {
            *at += 1;
        } else {
            break;
        }
    }
    if options.len() == 1 {
        options.pop().unwrap()
    } else {
        Test::Any(options)
    }
}

fn color_mask(text: &str) -> Option<u8> {
    let t = text.to_lowercase();
    Some(match t.as_str() {
        "white" => 1, "blue" => 2, "black" => 4, "red" => 8, "green" => 16,
        "azorius" => 3, "dimir" => 6, "rakdos" => 12, "gruul" => 24, "selesnya" => 17,
        "orzhov" => 5, "izzet" => 10, "golgari" => 20, "boros" => 9, "simic" => 18,
        "esper" => 7, "grixis" => 14, "jund" => 28, "naya" => 25, "bant" => 19,
        "abzan" => 21, "jeskai" => 11, "sultai" => 22, "mardu" => 13, "temur" => 26,
        "c" | "colorless" | "colourless" => 0,
        _ if !t.is_empty() && t.chars().all(|c| "wubrg".contains(c)) => mask(&t.to_uppercase()),
        _ => return None,
    })
}

fn term(d: &Data, raw: &str, words: &mut Vec<String>, problems: &mut Vec<String>) -> Option<Test> {
    if let Some(rest) = raw.strip_prefix('-') {
        if !rest.is_empty() {
            let mut none = vec![];
            let inner = term(d, rest, &mut none, problems);
            return Some(Test::Not(Box::new(match inner {
                Some(t) => t,
                None => Test::Text(none.join(" ")),
            })));
        }
    }
    if let Some(name) = raw.strip_prefix('!') {
        return Some(Test::Exact(plain(name)));
    }
    let split = raw.find([':', '=', '<', '>', '!']).filter(|i| *i > 0 && raw[..*i].chars().all(|c| c.is_alphabetic()));
    let Some(i) = split else {
        let w = raw.trim_matches('"');
        if raw.starts_with('"') {
            return Some(Test::Any(vec![Test::Text(w.to_lowercase()), Test::Name(plain(w))]));
        }
        words.push(w.to_lowercase());
        return None;
    };
    let key = raw[..i].to_lowercase();
    let rest = &raw[i..];
    let (op, value) = if let Some(v) = rest.strip_prefix(">=") {
        (Op::Ge, v)
    } else if let Some(v) = rest.strip_prefix("<=") {
        (Op::Le, v)
    } else if let Some(v) = rest.strip_prefix("!=") {
        (Op::Ne, v)
    } else {
        (match &rest[..1] { ">" => Op::Gt, "<" => Op::Lt, "=" => Op::Eq, _ => Op::Has }, &rest[1..])
    };
    let quoted = value.trim_matches('"');
    let low = quoted.to_lowercase();
    let num = || low.parse::<f32>();
    let test = match key.as_str() {
        "o" | "oracle" | "fo" | "fulloracle" if value.starts_with('/') => {
            let body = value.trim_matches('/').replace("\\sc", r"\{[wubrgc]\}").replace("\\sm", r"\{[^}]+\}").replace("\\spt", r"[0-9x*]+/[0-9x*]+");
            regex_lite::RegexBuilder::new(&body).case_insensitive(true).build().map(Test::TextPattern).ok()
        }
        "o" | "oracle" | "fo" | "fulloracle" => Some(Test::Text(low.clone())),
        "t" | "type" => Some(Test::Type(low.clone())),
        "kw" | "keyword" => Some(Test::Keyword(low.clone())),
        "name" => Some(Test::Name(plain(quoted))),
        "otag" | "function" | "oracletag" => {
            let slug = low.replace(' ', "-");
            d.tag(&slug)
                .or_else(|| {
                    d.tags.iter().position(|t| t.a.iter().any(|a| plain(a).replace(' ', "-") == slug)).map(|i| i as u16)
                })
                .map(|t| Test::Tag(vec![t]))
        }
        "c" | "color" | "colors" | "id" | "identity" | "ci" | "commander" => {
            let id = !key.starts_with("co") && key != "c" || key == "commander";
            if let Ok(n) = num() {
                Some(Test::ColorCount(op, n, id))
            } else if low == "m" || low == "multicolor" {
                Some(Test::ColorCount(Op::Ge, 2.0, id))
            } else {
                color_mask(&low).map(|m| {
                    if id {
                        Test::Identity(op, m)
                    } else if m == 0 {
                        Test::Colors(Op::Eq, 0)
                    } else {
                        Test::Colors(op, m)
                    }
                })
            }
        }
        "mv" | "cmc" | "manavalue" => match low.as_str() {
            "even" | "odd" => Some(Test::Is(low.clone())),
            _ => num().ok().map(|n| Test::Value(op, n)),
        },
        "pow" | "power" => num().ok().map(|n| Test::Power(op, n)),
        "tou" | "toughness" => num().ok().map(|n| Test::Toughness(op, n)),
        "rank" | "edhrec" => num().ok().map(|n| Test::Rank(op, n)),
        "year" => num().ok().map(|n| Test::Year(op, n)),
        "r" | "rarity" => rarity(&low).map(|n| Test::Rarity(op, n)),
        "s" | "e" | "set" | "edition" => Some(Test::Set(low.clone())),
        "m" | "mana" => Some(Test::Cost(op, cost(quoted))),
        "produces" => Some(Test::Makes(low.to_uppercase())),
        "is" | "has" => Some(Test::Is(low.clone())),
        "not" => Some(Test::Not(Box::new(Test::Is(low.clone())))),
        "f" | "format" | "legal" | "game" | "lang" | "order" | "unique" | "prefer" | "include" | "dir" => Some(Test::All(vec![])),
        _ => None,
    };
    if test.is_none() {
        problems.push(raw.to_string());
    }
    test
}

fn rarity(s: &str) -> Option<u8> {
    "curm".find(s.chars().next()?).map(|i| i as u8)
}

fn cost(s: &str) -> String {
    if s.contains('{') {
        return s.to_uppercase();
    }
    s.to_uppercase().chars().map(|c| format!("{{{c}}}")).collect()
}

fn symbols(s: &str) -> HashMap<String, i32> {
    let mut m = HashMap::new();
    for x in s.split('{').skip(1) {
        let x = x.split('}').next().unwrap_or("");
        match x.parse::<i32>() {
            Ok(n) => *m.entry("#".into()).or_insert(0) += n,
            Err(_) => *m.entry(x.to_string()).or_insert(0) += 1,
        }
    }
    m.retain(|_, n| *n != 0);
    m
}

pub fn matches(d: &Data, i: u32, test: &Test) -> bool {
    let c = &d.cards[i as usize];
    let f = &d.facts[i as usize];
    match test {
        Test::All(l) => l.iter().all(|t| matches(d, i, t)),
        Test::Any(l) => l.iter().any(|t| matches(d, i, t)),
        Test::Not(t) => !matches(d, i, t),
        Test::Name(s) => plain(&c.n).contains(s.as_str()),
        Test::Exact(s) => plain(&c.n) == *s || c.n.split(" // ").any(|h| plain(h) == *s),
        Test::Text(s) => {
            if s.contains('~') {
                let short = c.n.split(',').next().unwrap_or("").to_lowercase();
                let t = f.text.replace(&c.n.to_lowercase(), "~").replace(&short, "~");
                let t = ["this creature", "this artifact", "this enchantment", "this land", "this permanent"]
                    .iter()
                    .fold(t, |t, w| t.replace(w, "~"));
                t.contains(s.as_str())
            } else {
                f.text.contains(s.as_str())
            }
        }
        Test::TextPattern(r) => r.is_match(&f.text),
        Test::Type(s) => f.types.contains(s.as_str()),
        Test::Keyword(s) => c.k.iter().any(|k| k.to_lowercase() == *s),
        Test::Tag(l) => l.iter().any(|t| d.has(i, *t)),
        Test::Colors(op, m) => op.set(f.colors, *m, true),
        Test::Identity(op, m) => op.set(f.identity, *m, false),
        Test::ColorCount(op, n, id) => op.cmp(if *id { f.identity } else { f.colors }.count_ones() as f32, *n),
        Test::Value(op, n) => op.cmp(c.v, *n),
        Test::Power(op, n) => f.power.is_some_and(|p| op.cmp(p, *n)),
        Test::Toughness(op, n) => f.toughness.is_some_and(|p| op.cmp(p, *n)),
        Test::Rank(op, n) => c.pr.is_some_and(|p| op.cmp(p as f32, *n)),
        Test::Year(op, n) => c.e.get(..4).and_then(|y| y.parse().ok()).is_some_and(|y: f32| op.cmp(y, *n)),
        Test::Rarity(op, n) => rarity(&c.r).is_some_and(|r| op.cmp(r as f32, *n as f32)),
        Test::Set(s) => c.s == *s,
        Test::Cost(op, s) => {
            let (have, want) = (symbols(&c.m), symbols(s));
            let covers = |a: &HashMap<String, i32>, b: &HashMap<String, i32>| b.iter().all(|(k, n)| a.get(k).unwrap_or(&0) >= n);
            match op {
                Op::Eq => have == want,
                Op::Ne => have != want,
                Op::Has | Op::Ge => covers(&have, &want),
                Op::Gt => covers(&have, &want) && have != want,
                Op::Le => covers(&want, &have),
                Op::Lt => covers(&want, &have) && have != want,
            }
        }
        Test::Makes(s) => s.chars().all(|k| c.pm.contains(k)),
        Test::Is(s) => match s.as_str() {
            "commander" => f.commander,
            "gamechanger" | "gc" => c.gc,
            "banned" => c.ban,
            "permanent" => f.permanent,
            "spell" => !f.land,
            "creature" => f.creature,
            "dfc" | "mdfc" | "transform" | "split" => c.f.len() > 1,
            "vanilla" => f.creature && f.text.is_empty(),
            "historic" => f.types.contains("legendary") || f.types.contains("artifact") || f.types.contains("saga"),
            "even" => c.v as i32 % 2 == 0,
            "odd" => c.v as i32 % 2 == 1,
            "partner" => c.k.iter().any(|k| k.starts_with("Partner")),
            "fetchland" | "filterland" | "painland" | "tapland" | "manland" | "creatureland" => {
                d.has_slug(i, if s == "manland" { "creatureland" } else { s })
            }
            _ => false,
        },
        Test::Nothing => false,
    }
}

/// Everyday words and the tags they mean. Longest phrases first at load.
const SAYINGS: &str = include_str!("../rules/sayings.txt");

pub struct Words {
    index: HashMap<String, Vec<(u32, u8)>>,
    tag_words: HashMap<String, Vec<(u16, f32)>>,
    sayings: Vec<(Vec<String>, String)>,
    kinds: std::collections::HashSet<String>,
}

const SKIP: &[&str] = &[
    "a", "an", "the", "of", "to", "that", "and", "in", "on", "for", "with", "my", "is", "it", "card", "cards", "which",
    "i", "me", "you", "your", "some", "any", "can", "want", "things", "stuff", "thing", "something", "are",
    "be", "from", "this", "its", "at", "by", "as", "who", "get", "good", "best", "ways", "way", "them", "into", "or", "if", "each", "all", "every", "more", "lot", "lots", "give", "giv", "giving", "has", "hav", "do", "does", "someon", "how", "like", "play", "us", "whil", "than", "onto", "using", "one",
];

fn little(w: &str) -> bool {
    w.is_empty() || SKIP.contains(&w)
}

pub fn stem(w: &str) -> String {
    let w = w.trim_matches(|c: char| !c.is_alphanumeric() && c != '+' && c != '/');
    if w.len() <= 3 {
        return w.to_string();
    }
    for (end, to) in [("lves", "lf"), ("arves", "arf"), ("ifies", "ify"), ("ies", "y"), ("sses", "ss"), ("shes", "sh"), ("ches", "ch"), ("ing", ""), ("ers", "er"), ("ed", ""), ("s", "")] {
        if let Some(b) = w.strip_suffix(end) {
            if (b.len() >= 3 || end == "lves" || end == "arves") && !(end == "s" && (b.ends_with('s') || b.ends_with('u'))) {
                let mut b = format!("{b}{to}");
                let n = b.len();
                if matches!(end, "ing" | "ed") && n > 3 && b.as_bytes()[n - 1] == b.as_bytes()[n - 2] && !b.ends_with('l') {
                    b.pop();
                }
                return b.trim_end_matches('e').to_string();
            }
        }
    }
    w.trim_end_matches('e').to_string()
}

impl Words {
    pub fn new(d: &Data) -> Words {
        let mut index: HashMap<String, Vec<(u32, u8)>> = HashMap::new();
        for (i, c) in d.cards.iter().enumerate() {
            let f = &d.facts[i];
            let mut mine: HashMap<String, u8> = HashMap::new();
            for (text, weight) in [(f.text.as_str(), 1u8), (f.types.as_str(), 3), (&plain(&c.n), 4)] {
                for w in text.split(|c: char| !(c.is_alphanumeric() || c == '+' || c == '/' || c == '\'')) {
                    if w.is_empty() {
                        continue;
                    }
                    let e = mine.entry(stem(w)).or_insert(0);
                    *e = (*e).max(weight);
                }
            }
            for (w, weight) in mine {
                index.entry(w).or_default().push((i as u32, weight));
            }
        }
        let mut tag_words: HashMap<String, Vec<(u16, f32)>> = HashMap::new();
        for (i, t) in d.tags.iter().enumerate() {
            if t.c.len() < 3 || t.s.contains("cycle") || t.s.contains("set-s") {
                continue;
            }
            let n: Vec<String> = t.s.split('-').map(stem).collect();
            for w in &n {
                tag_words.entry(w.clone()).or_default().push((i as u16, 1.0 / n.len() as f32));
            }
        }
        let mut sayings: Vec<(Vec<String>, String)> = SAYINGS
            .lines()
            .filter(|l| !l.starts_with('#') && l.contains('='))
            .flat_map(|l| {
                let (says, means) = l.split_once(" = ").unwrap();
                says.split('|').map(|s| (s.split_whitespace().map(stem).filter(|w| !little(w)).collect(), means.trim().to_string())).collect::<Vec<_>>()
            })
            .collect();
        // Longest first; of two equally long ones, the later line wins.
        sayings.reverse();
        sayings.sort_by_key(|(s, _)| std::cmp::Reverse(s.len()));
        let mut count: HashMap<String, u32> = HashMap::new();
        for f in d.facts.iter().filter(|f| f.creature) {
            for s in f.types.split('—').nth(1).unwrap_or("").split_whitespace() {
                *count.entry(stem(s)).or_insert(0) += 1;
            }
        }
        // "wall", "shade" and the like mean too many other things.
        let kinds = count.into_iter().filter(|(k, n)| *n >= 15 && !["wall", "army", "scout", "guid", "time", "role", "drone"].contains(&k.as_str())).map(|x| x.0).collect();
        Words { index, tag_words, sayings, kinds }
    }

    /// Scores every card for plain words. Filters found in the words come back too.
    pub fn score(&self, d: &Data, words: &[String]) -> (HashMap<u32, f32>, Vec<Test>, Vec<String>, Vec<String>) {
        let mut stems: Vec<String> = words.iter().flat_map(|w| w.split_whitespace()).map(stem).filter(|w| !little(w)).collect();
        let mut filters = vec![];
        let mut groups: Vec<HashMap<u32, f32>> = vec![];
        let mut read = vec![];
        let mut ignored = vec![];
        // "That spares elves": one-sided, or it says "non-Elf" itself.
        if let Some(at) = stems.windows(2).position(|w| ["spar", "except", "not", "without"].contains(&w[0].as_str()) && self.kinds.contains(&w[1])) {
            let kind = stems[at + 1].clone();
            stems.drain(at..at + 2);
            let means = format!("(otag:sweeper-one-sided or o:non-{kind})");
            filters.push(parse(d, &means).test);
            read.push(format!("spares {kind} = {means}"));
        }
        for (say, means) in &self.sayings {
            let Some(at) = stems.windows(say.len().max(1)).position(|w| w == say.as_slice()) else { continue };
            stems.drain(at..at + say.len());
            if means.starts_with('~') && !read.is_empty() {
                continue;
            }
            let means = means.trim_start_matches('~');
            let q = parse(d, means.trim_start_matches('?').trim());
            if means.starts_with('?') {
                // A soft meaning lifts cards but does not rule others out.
                let hits = (0..d.cards.len() as u32).filter(|i| matches(d, *i, &q.test)).map(|i| (i, 5.0)).collect();
                groups.push(hits);
            } else {
                filters.push(q.test);
            }
            read.push(format!("{} = {}", say.join(" "), means.trim_start_matches('?').trim()));
        }
        let all = d.cards.len() as f32;
        let mut typed = false;
        for s in stems.iter().filter(|s| !s.starts_with("when")) {
            let mut g: HashMap<u32, f32> = HashMap::new();
            if let Some(l) = self.index.get(s) {
                let rare = (all / l.len() as f32).ln().max(0.3);
                for (i, w) in l {
                    let e = g.entry(*i).or_insert(0.0);
                    *e = e.max(rare * (0.6 + *w as f32 * 0.35));
                }
            }
            // A creature type means cards of that type first, then cards that name it.
            if self.kinds.contains(s) && !typed {
                typed = true;
                filters.push(Test::Any(vec![Test::Type(s.clone()), Test::Text(s.clone())]));
                read.push(format!("{s} = t:{s} or o:{s}"));
                for (i, w) in self.index.get(s).into_iter().flatten() {
                    if *w >= 3 {
                        g.insert(*i, if d.facts[*i as usize].types.contains(s.as_str()) { 7.0 } else { 3.0 });
                    }
                }
            }
            if let Some(l) = self.tag_words.get(s) {
                for (t, share) in l {
                    let tag = &d.tags[*t as usize];
                    let rare = (all / tag.c.len() as f32).ln().max(0.3);
                    for i in &tag.c {
                        let e = g.entry(*i).or_insert(0.0);
                        *e = e.max(rare * share * 1.3);
                    }
                }
            }
            if !g.is_empty() {
                groups.push(g);
            } else if let Some(w) = words.iter().flat_map(|w| w.split_whitespace()).find(|w| stem(w) == *s) {
                ignored.push(w.to_string());
            }
        }
        let mut out: HashMap<u32, f32> = HashMap::new();
        let mut found: HashMap<u32, u32> = HashMap::new();
        let n = groups.len() as f32;
        for g in groups {
            for (i, s) in g {
                *out.entry(i).or_insert(0.0) += s;
                *found.entry(i).or_insert(0) += 1;
            }
        }
        for (i, s) in out.iter_mut() {
            let share = found[i] as f32 / n;
            *s *= share * share;
        }
        (out, filters, read, ignored)
    }
}

#[derive(serde::Serialize)]
pub struct Found {
    pub cards: Vec<u32>,
    pub total: usize,
    pub problems: Vec<String>,
    pub read: Vec<String>,
    /// Words that no card, tag or meaning answers to.
    pub ignored: Vec<String>,
}

/// `sort`: best, gems, staples, cheap, new, name.
pub fn search(d: &Data, w: &Words, text: &str, within: Option<u8>, sort: &str, skip: usize, take: usize) -> Found {
    let q = parse(d, text);
    let typed = plain(text);
    // Somebody who types a whole card name means that card, in any colour and banned or not.
    let exact = d.names.get(&typed).copied();
    if let (Some(c), true) = (exact, text.trim().contains(' ')) {
        let mut cards: Vec<u32> = (0..d.cards.len() as u32).filter(|i| *i != c && plain(&d.cards[*i as usize].n).contains(&typed) && within.is_none_or(|m| d.facts[*i as usize].identity & !m == 0)).collect();
        cards.insert(0, c);
        return Found { total: cards.len(), cards: cards.into_iter().skip(skip).take(take).collect(), problems: vec![], read: vec![], ignored: vec![] };
    }
    let (scores, filters, read, ignored) = if q.words.is_empty() { Default::default() } else { w.score(d, &q.words) };
    let wordy = !q.words.is_empty() && !(scores.is_empty() && !filters.is_empty());
    // Half a name is enough: every typed word starts a word of the name.
    let said = plain(&q.words.join(" "));
    let half: Vec<&str> = said.split_whitespace().collect();
    let begins = |i: u32| {
        filters.is_empty() && said.len() >= 3 && {
            let name = plain(&d.cards[i as usize].n);
            half.iter().all(|h| name.split_whitespace().any(|w| w.starts_with(h)))
        }
    };
    let mut list: Vec<(f32, u32)> = (0..d.cards.len() as u32)
        .filter(|i| exact == Some(*i) || within.is_none_or(|m| d.facts[*i as usize].identity & !m == 0))
        .filter(|i| !wordy || !filters.is_empty() || scores.contains_key(i) || d.names.get(&typed) == Some(i) || begins(*i))
        .filter(|i| (q.words.is_empty() || !matches!(&q.test, Test::All(l) if l.is_empty())) && matches(d, *i, &q.test) || (!q.words.is_empty() && matches!(&q.test, Test::All(l) if l.is_empty())))
        .filter(|i| filters.iter().all(|t| matches(d, *i, t)) || d.names.get(&typed) == Some(i))
        .map(|i| {
            let f = &d.facts[i as usize];
            let c = &d.cards[i as usize];
            let fit = scores.get(&i).copied().unwrap_or(0.0);
            let name = plain(&c.n);
            let named = if name == typed { 1000.0 } else if typed.len() > 2 && name.starts_with(&typed) { 60.0 } else if typed.len() > 3 && name.contains(&typed) { 25.0 } else if !half.is_empty() && begins(i) { if name.starts_with(&said) { 60.0 } else { 25.0 } } else { 0.0 };
            let s = match sort {
                "gems" => fit * 1.0 + gem(d, i) * 6.0,
                "staples" => fit * 0.3 + f.popularity * 20.0,
                "cheap" => fit * 0.1 - c.v,
                "new" => c.e.replace('-', "").parse::<f32>().unwrap_or(0.0),
                "name" => 0.0,
                // A card that does little else is a better answer than one that does it in passing.
                _ => fit + f.popularity * 8.0 + if filters.is_empty() { 0.0 } else { 3.0 * (1.0 - f.text.len() as f32 / 260.0).clamp(0.0, 0.8) },
            };
            (s + named, i)
        })
        .collect();
    let best = list.iter().map(|x| x.0).fold(0.0, f32::max);
    if wordy && filters.is_empty() && sort != "name" && best < 900.0 {
        // Drop the long tail of weak matches.
        let top = scores.values().copied().fold(0.0, f32::max);
        list.retain(|(s, i)| *s > 20.0 || scores.get(i).copied().unwrap_or(0.0) >= top * 0.22);
    }
    if sort == "name" {
        list.sort_by(|a, b| d.cards[a.1 as usize].n.cmp(&d.cards[b.1 as usize].n));
    } else {
        list.sort_by(|a, b| b.0.total_cmp(&a.0).then(a.1.cmp(&b.1)));
    }
    Found { total: list.len(), cards: list.into_iter().skip(skip).take(take).map(|x| x.1).collect(), problems: q.problems, read, ignored }
}

/// How much of a hidden gem a card is: seldom played, old, or cheap for what it does.
pub fn gem(d: &Data, i: u32) -> f32 {
    let (c, f) = (&d.cards[i as usize], &d.facts[i as usize]);
    let old = c.e.get(..4).and_then(|y| y.parse::<f32>().ok()).map_or(0.0, |y| ((2015.0 - y) / 20.0).clamp(0.0, 1.0));
    (1.0 - f.popularity) * 0.75 + old * 0.15 + if c.v <= 2.0 { 0.1 } else { 0.0 }
}
