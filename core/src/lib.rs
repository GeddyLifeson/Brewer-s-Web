//! Brewer's Web's always-on engine: everything except playing real games.

pub mod combos;
pub mod data;
pub mod deck;
pub mod model;
pub mod numbers;
pub mod search;
pub mod suggest;

use data::Data;
use serde::{de::DeserializeOwned, Deserialize, Serialize};

pub struct Core {
    pub d: Data,
    pub w: search::Words,
    pub m: model::Model,
    pub co: Option<combos::Combos>,
}

#[derive(Deserialize)]
struct SearchAsk {
    text: String,
    #[serde(default)]
    within: Option<u8>,
    #[serde(default)]
    sort: String,
    #[serde(default)]
    skip: usize,
    #[serde(default = "sixty")]
    take: usize,
}
fn sixty() -> usize {
    60
}

#[derive(Deserialize)]
struct AnalyzeAsk {
    deck: deck::Deck,
    #[serde(default)]
    away: usize,
    #[serde(default = "games")]
    games: u32,
}
fn games() -> u32 {
    400
}

#[derive(Serialize)]
struct Shown<'a> {
    i: u32,
    #[serde(flatten)]
    card: Picture<'a>,
    roles: Vec<&'a str>,
    engines: Vec<&'a str>,
    rare: String,
    boss: bool,
}

/// A card as the screens want it; `i` inside the file is the picture id.
#[derive(Serialize)]
struct Picture<'a> {
    id: &'a str,
    n: &'a str,
    m: &'a str,
    y: &'a str,
    x: &'a str,
    p: &'a Option<String>,
    t: &'a Option<String>,
    v: f32,
    c: &'a str,
    pic: &'a str,
    it: u64,
    ib: bool,
    gc: bool,
    ban: bool,
    e: &'a str,
    s: &'a str,
    f: &'a [data::Face],
}

fn ask<T: DeserializeOwned, R: Serialize>(text: &str, f: impl FnOnce(T) -> R) -> String {
    match serde_json::from_str(text) {
        Ok(t) => serde_json::to_string(&f(t)).unwrap(),
        Err(e) => serde_json::json!({ "error": e.to_string() }).to_string(),
    }
}

impl Core {
    pub fn new(cards: &[u8], tags: &[u8]) -> Result<Core, String> {
        let d = Data::new(cards, tags)?;
        let w = search::Words::new(&d);
        let (m, bad) = model::Model::new(&d);
        if !bad.is_empty() {
            return Err(format!("rules not understood: {}", bad.join(", ")));
        }
        Ok(Core { d, w, m, co: None })
    }

    /// `name` picks the question, `json` holds its details.
    pub fn call(&self, name: &str, json: &str) -> String {
        let (d, m, co) = (&self.d, &self.m, self.co.as_ref());
        match name {
            "search" => ask(json, |a: SearchAsk| search::search(d, &self.w, &a.text, a.within, &a.sort, a.skip, a.take)),
            "import" => ask(json, |t: String| deck::import(d, &t)),
            "analyze" => ask(json, |a: AnalyzeAsk| suggest::analyze(d, m, co, &a.deck, a.away, a.games)),
            "ideas" => ask(json, |a: suggest::Ask| suggest::ideas(d, m, co, &a)),
            "commanders" => ask(json, |a: suggest::Wish| suggest::commanders(d, m, co, &a)),
            "hunt" => ask(json, |a: suggest::HuntAsk| suggest::hunt(d, m, co, &a)),
            "ids" => ask(json, |l: Vec<u32>| l.iter().filter_map(|i| d.cards.get(*i as usize)).map(|c| c.id.as_str()).collect::<Vec<_>>()),
            "manabase" => ask(json, |a: deck::Deck| suggest::mana_base(d, m, &a)),
            "hand" => ask(json, |a: suggest::HandAsk| suggest::hand(d, m, &a)),
            "similar" => ask(json, |(c, w, n): (u32, Option<u8>, usize)| suggest::similar(d, c, w, n)),
            "resolve" => ask(json, |ids: Vec<String>| ids.iter().map(|i| d.by_id.get(i).copied()).collect::<Vec<_>>()),
            "guess" => ask(json, |n: String| d.find(&n).map(|c| vec![c]).unwrap_or_else(|| d.guess(&n, 6))),
            "engines" => {
                let e: Vec<_> = m.engines.iter().map(|e| (&e.id, &e.name, &e.maker, &e.wanter)).collect();
                let r: Vec<_> = m.roles.iter().map(|r| (&r.id, &r.name)).collect();
                serde_json::json!({ "engines": e, "kinds": m.kinds, "roles": r }).to_string()
            }
            "about" => ask(json, |c: u32| self.about(c)),
            "pairs" => ask(json, |list: Vec<u32>| {
                let mut links = vec![];
                for a in &list {
                    for b in &list {
                        m.links(*a, *b, &mut links);
                    }
                }
                links.iter().map(|l| (l.a, l.b, l.kind, m.say(l).0)).collect::<Vec<_>>()
            }),
            "cards" => ask(json, |list: Vec<u32>| {
                list.iter().filter(|i| (**i as usize) < d.cards.len()).map(|i| self.show(*i)).collect::<Vec<_>>()
            }),
            _ => r#"{"error":"unknown question"}"#.into(),
        }
    }

    fn show(&self, i: u32) -> Shown<'_> {
        let c = &self.d.cards[i as usize];
        let bits = self.m.makes[i as usize] | self.m.wants[i as usize];
        Shown {
            i,
            card: Picture { id: &c.id, n: &c.n, m: &c.m, y: &c.y, x: &c.x, p: &c.p, t: &c.t, v: c.v, c: &c.c, pic: &c.i, it: c.it, ib: c.ib, gc: c.gc, ban: c.ban, e: &c.e, s: &c.s, f: &c.f },
            roles: self.m.role_ids(i).map(|r| self.m.roles[r].id.as_str()).collect(),
            engines: (0..self.m.engines.len()).filter(|e| bits >> e & 1 == 1).map(|e| self.m.engines[e].id.as_str()).collect(),
            rare: suggest::how_rare(&self.d, i),
            boss: self.d.facts[i as usize].commander,
        }
    }

    fn about(&self, c: u32) -> serde_json::Value {
        let (d, m) = (&self.d, &self.m);
        let i = c as usize;
        let wish = suggest::Wish { card: Some(c), take: 12, ..Default::default() };
        let combos: Vec<_> = self.co.iter().flat_map(|co| {
            co.with(c, 12).into_iter().map(|k| {
                let r = &co.rows[k as usize];
                serde_json::json!({
                    "i": k, "id": r.0, "cards": r.1.iter().map(|x| x.0).collect::<Vec<_>>(),
                    "needs": r.2.iter().map(|n| co.needs[n.0 as usize].0.as_str()).collect::<Vec<_>>(),
                    "gives": r.3.iter().map(|g| co.results[*g as usize].as_str()).collect::<Vec<_>>(),
                    "popularity": r.6,
                })
            }).collect::<Vec<_>>()
        }).collect();
        let side = |bits: u64| (0..m.engines.len()).filter(|e| bits >> e & 1 == 1).map(|e| (&m.engines[e].id, &m.engines[e].name)).collect::<Vec<_>>();
        serde_json::json!({
            "commanders": suggest::commanders(d, m, self.co.as_ref(), &wish),
            "similar": suggest::similar(d, c, None, 12),
            "combos": combos,
            "makes": side(m.makes[i]),
            "wants": side(m.wants[i]),
            "kinds": m.kind_wanted[i].iter().take(6).map(|k| m.kinds[*k as usize].as_str()).collect::<Vec<_>>(),
            "tags": d.card_tags[i].iter().map(|t| (&d.tags[*t as usize].s, &d.tags[*t as usize].n)).take(40).collect::<Vec<_>>(),
        })
    }
}

#[cfg(target_arch = "wasm32")]
mod web {
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    pub struct Engine(super::Core);

    #[wasm_bindgen]
    impl Engine {
        #[wasm_bindgen(constructor)]
        pub fn new(cards: &[u8], tags: &[u8]) -> Result<Engine, JsValue> {
            super::Core::new(cards, tags).map(Engine).map_err(|e| JsValue::from_str(&e))
        }
        pub fn load_combos(&mut self, json: &[u8]) -> Result<(), JsValue> {
            self.0.co = Some(super::combos::Combos::new(&self.0.d, json).map_err(|e| JsValue::from_str(&e))?);
            Ok(())
        }
        pub fn call(&self, name: &str, json: &str) -> String {
            self.0.call(name, json)
        }
    }
}
