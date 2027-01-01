//! Looks for a loop among a few cards.
//!
//! The cards are set up on an otherwise empty table and every legal line of
//! play is tried, up to a limit. When the table comes back to where it was
//! with something gained, the same plays are repeated twice more. Only a loop
//! that repeats is called proven. Running out of room is never called "no".

use engine::ai_support::legal_actions;
use engine::analysis::loop_check::{LoopCertificate, WinKind};
use engine::analysis::resource::{ResourceAxis, ResourceVector};
use engine::analysis::sim::accumulate_events;
use engine::database::card_db::CardDatabase;
use engine::game::effects::attach::attach_to;
use engine::game::mana_abilities::is_mana_ability;
use engine::game::scenario::GameScenario;
use engine::game::scenario_db::GameScenarioDbExt;
use engine::types::ability::AbilityKind;
use engine::types::actions::GameAction;
use engine::types::card_type::CoreType;
use engine::types::counter::CounterType;
use engine::types::game_state::{CastPaymentMode, GameState, LoopDetectionMode, WaitingFor};
use engine::types::identifiers::ObjectId;
use engine::types::mana::{ManaColor, ManaType, ManaUnit};
use engine::types::phase::Phase;
use engine::types::player::PlayerId;
use engine::types::zones::Zone;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

const ME: PlayerId = PlayerId(0);
const THEM: PlayerId = PlayerId(1);

#[derive(Deserialize, Clone)]
pub struct Piece {
    pub name: String,
    /// battlefield, hand, graveyard, command, library or exile.
    /// Left out, permanents start on the battlefield and spells in hand.
    #[serde(default)]
    pub zone: Option<String>,
}

#[derive(Deserialize, Clone)]
pub struct Request {
    pub cards: Vec<Piece>,
    /// The deck's commander, for cards that make mana in its colours.
    #[serde(default)]
    pub commander: Option<String>,
    /// Permanents the opponent has, to see whether they stop the loop.
    #[serde(default)]
    pub against: Vec<String>,
    /// How many moves may be tried in total.
    #[serde(default = "budget")]
    pub budget: usize,
}
fn budget() -> usize {
    12000
}

#[derive(Serialize, Clone, Debug)]
pub struct Step {
    pub does: String,
    pub card: String,
    pub text: String,
    pub targets: Vec<String>,
}

#[derive(Serialize, Debug, Default)]
pub struct Answer {
    /// "proven", "possible", "wins" (ends the game without a loop),
    /// "not_found", or "unsupported" (the engine cannot read a card).
    pub verdict: String,
    pub gains: Vec<String>,
    pub win: Option<String>,
    pub steps: Vec<Step>,
    pub setup: String,
    pub tried: usize,
    /// True when every line was tried within the length limit.
    pub exhausted: bool,
    pub problem_cards: Vec<String>,
}

struct Setup {
    label: &'static str,
    mana: u32,
    lands: usize,
    all_in_hand: bool,
    /// Adds a few one-shot spells to set off a loop that waits for a first push.
    nudge: Option<usize>,
    body: bool,
    /// Other creatures, artifacts and enchantments, for cards that count them.
    crowd: bool,
    /// Goes through combat as well.
    fight: bool,
}

/// Cards the lab uses besides the ones asked about.
pub const HELPERS: &[&str] = &[
    "Island", "Swamp", "Forest", "Mountain", "Plains", "Wastes", "Lightning Helix", "Opt", "Raise the Alarm",
    "Scar", "Mons's Goblin Raiders", "Woodland Changeling", "Nyxborn Courser", "Wall of Wood", "Ornithopter",
];
const NUDGES: &[&str] = &["Lightning Helix", "Opt", "Raise the Alarm", "Scar"];
/// A plain 1/1 for spells that need a creature to start from.
const BODY: &str = "Mons's Goblin Raiders";

/// Plain creatures: every creature type, enchantments, defenders and artifacts, three of each.
const CROWD: &[&str] = &["Woodland Changeling", "Nyxborn Courser", "Wall of Wood", "Ornithopter"];

const PLAIN: Setup = Setup { label: "", mana: 0, lands: 0, all_in_hand: false, nudge: None, body: false, crowd: false, fight: false };
const SETUPS: &[Setup] = &[
    Setup { label: "No spare mana", ..PLAIN },
    Setup { label: "A few spare mana of each colour", mana: 4, ..PLAIN },
    Setup { label: "A first push: one damage and life", mana: 3, nudge: Some(0), ..PLAIN },
    Setup { label: "A first push: a card drawn", mana: 3, nudge: Some(1), ..PLAIN },
    Setup { label: "A first push: creatures enter", mana: 3, nudge: Some(2), ..PLAIN },
    Setup { label: "A first push: a -1/-1 counter", mana: 3, nudge: Some(3), body: true, ..PLAIN },
    Setup { label: "Another creature and spare mana", mana: 3, body: true, ..PLAIN },
    Setup { label: "Seven lands", mana: 1, lands: 7, ..PLAIN },
    Setup { label: "Cards start in hand, with plenty of mana", mana: 8, all_in_hand: true, ..PLAIN },
    Setup { label: "Cards start in hand, with lands and mana", mana: 4, lands: 7, all_in_hand: true, ..PLAIN },
    Setup { label: "A full table of plain creatures, and spare mana", mana: 3, crowd: true, ..PLAIN },
    Setup { label: "Cards start in hand, with another creature and plenty of mana", mana: 8, all_in_hand: true, body: true, ..PLAIN },
    Setup { label: "On the attack, with six lands", lands: 6, body: true, fight: true, ..PLAIN },
];

pub fn prove(db: &CardDatabase, request: &Request) -> Answer {
    let problem_cards: Vec<String> = request
        .cards
        .iter()
        .map(|c| &c.name)
        .chain(&request.against)
        .map(|n| n.as_str())
        .chain(HELPERS.iter().copied())
        .filter(|n| db.get_face_by_name(n).is_none())
        .map(String::from)
        .collect();
    if !problem_cards.is_empty() {
        return Answer { verdict: "unsupported".into(), problem_cards, ..Default::default() };
    }
    let mut best = Answer { verdict: "not_found".into(), exhausted: true, ..Default::default() };
    let mut tried = 0;
    // Short lines first over every set-up, then longer ones.
    for (depth, share) in [(6usize, 8usize), (10, 5), (15, 3), (22, 2), (40, 1)] {
        for setup in SETUPS {
            let Some(state) = lay_out(db, request, setup) else { continue };
            let room = (request.budget.saturating_sub(tried) / (share * SETUPS.len())).max(150);
            let mut search = Search {
                left: room,
                depth,
                seen: HashMap::new(),
                fight: setup.fight,
                path: vec![],
                found: None,
                cut: false,
            };
            search.go(state);
            tried += room - search.left;
            best.exhausted &= !search.cut;
            if let Some(mut answer) = search.found {
                answer.setup = setup.label.into();
                let better = rank(&answer.verdict) > rank(&best.verdict);
                if better {
                    answer.exhausted = false;
                    best = answer;
                }
                if best.verdict == "proven" {
                    best.tried = tried;
                    return best;
                }
            }
            if tried >= request.budget {
                best.tried = tried;
                best.exhausted = false;
                return best;
            }
        }
        if best.exhausted {
            break;
        }
        if depth != 40 {
            best.exhausted = true;
        }
    }
    best.tried = tried;
    best
}

fn rank(v: &str) -> u8 {
    match v {
        "proven" => 4,
        "wins" => 3,
        "possible" => 2,
        "draw" => 1,
        _ => 0,
    }
}

fn zone_of(text: &str) -> Zone {
    match text {
        "hand" => Zone::Hand,
        "graveyard" => Zone::Graveyard,
        "command" => Zone::Command,
        "library" => Zone::Library,
        "exile" => Zone::Exile,
        _ => Zone::Battlefield,
    }
}

fn lay_out(db: &CardDatabase, request: &Request, setup: &Setup) -> Option<GameState> {
    let mut sc = GameScenario::new();
    sc.at_phase(Phase::PreCombatMain);
    sc.with_life(ME, 40);
    sc.with_life(THEM, 40);
    for seat in [ME, THEM] {
        for _ in 0..40 {
            sc.add_real_card(seat, "Island", Zone::Library, db);
        }
    }
    let mut auras = vec![];
    let mut moved = false;
    if setup.fight && !request.cards.iter().any(|c| {
        let text = db.get_face_by_name(&c.name).and_then(|f| f.oracle_text.clone()).unwrap_or_default().to_lowercase();
        text.contains("combat") || text.contains("attack")
    }) {
        return None;
    }
    for piece in &request.cards {
        let face = db.get_face_by_name(&piece.name)?;
        let types = &face.card_type.core_types;
        let spell = types.iter().any(|t| matches!(t, CoreType::Instant | CoreType::Sorcery));
        let aura = face.card_type.subtypes.iter().any(|s| s == "Aura" || s == "Equipment");
        let mut zone = match &piece.zone {
            Some(z) => zone_of(z),
            None if spell => Zone::Hand,
            None => Zone::Battlefield,
        };
        if zone == Zone::Battlefield && setup.all_in_hand && piece.zone.is_none() {
            zone = Zone::Hand;
            moved = true;
        }
        if zone == Zone::Command {
            let id = sc.add_real_card(ME, &piece.name, Zone::Hand, db);
            sc.with_commander(id);
            continue;
        }
        if zone == Zone::Battlefield && aura {
            auras.push(sc.add_real_card(ME, &piece.name, Zone::Hand, db));
            continue;
        }
        sc.add_real_card(ME, &piece.name, zone, db);
    }
    let asks = |n: &str| db.get_face_by_name(n).and_then(|f| f.oracle_text.as_deref()).is_some_and(|t| t.contains("commander"));
    if let Some(boss) = request.commander.as_ref().filter(|b| db.get_face_by_name(b).is_some() && !request.cards.iter().any(|c| c.name == **b)) {
        if request.cards.iter().any(|c| asks(&c.name)) {
            let id = sc.add_real_card(ME, boss, Zone::Hand, db);
            sc.with_commander(id);
        }
    }
    if setup.all_in_hand && !moved {
        return None;
    }
    if setup.body {
        sc.add_real_card(ME, BODY, Zone::Battlefield, db);
    }
    if setup.crowd {
        for name in CROWD.iter().flat_map(|n| [n; 3]) {
            sc.add_real_card(ME, name, Zone::Battlefield, db);
        }
    }
    if let Some(n) = setup.nudge {
        sc.add_real_card(ME, NUDGES[n], Zone::Hand, db);
    }
    for name in &request.against {
        sc.add_real_card(THEM, name, Zone::Battlefield, db);
    }
    // One kind of land keeps the number of choices small; spare mana covers the rest.
    let wanted = |c: ManaColor| request.cards.iter().filter_map(|p| db.get_face_by_name(&p.name)).filter(|f| format!("{:?}", f.mana_cost).contains(&format!("{c:?}"))).count();
    let land = [
        (ManaColor::Blue, "Island"), (ManaColor::Black, "Swamp"), (ManaColor::Green, "Forest"),
        (ManaColor::Red, "Mountain"), (ManaColor::White, "Plains"),
    ].into_iter().max_by_key(|(c, _)| wanted(*c)).map_or("Island", |x| x.1);
    for i in 0..setup.lands {
        let _ = i;
        sc.add_real_card(ME, land, Zone::Battlefield, db);
    }
    if setup.mana > 0 {
        let mut mana = vec![];
        for kind in [
            ManaType::White, ManaType::Blue, ManaType::Black,
            ManaType::Red, ManaType::Green, ManaType::Colorless,
        ] {
            for _ in 0..setup.mana {
                mana.push(ManaUnit::new(kind, ObjectId(0), false, vec![]));
            }
        }
        sc.with_mana_pool(ME, mana);
    }
    let mut runner = sc.build();
    let state = runner.state_mut();
    state.loop_detection = LoopDetectionMode::Interactive;
    for id in auras {
        // An Aura or Equipment starts on the first other piece it can sit on.
        let host = state.battlefield.iter().copied().find(|o| {
            let o = &state.objects[o];
            o.controller == ME && o.card_types.core_types.contains(&CoreType::Creature)
        });
        if let Some(host) = host {
            engine::game::zones::move_to_zone(state, id, Zone::Battlefield, &mut vec![]);
            attach_to(state, id, host);
        }
    }
    let mine: Vec<ObjectId> = state.battlefield.iter().copied().filter(|o| state.objects[o].controller == ME).collect();
    for id in &mine {
        let face = db.get_face_by_name(&state.objects[id].name);
        let text = face.and_then(|f| f.oracle_text.clone()).unwrap_or_default();
        if text.contains("Soulbond") {
            let pair = mine.iter().copied().find(|o| o != id && state.objects[o].card_types.core_types.contains(&CoreType::Creature));
            if let Some(pair) = pair {
                state.objects.get_mut(id).unwrap().paired_with = Some(pair);
                state.objects.get_mut(&pair).unwrap().paired_with = Some(*id);
            }
        }
        if text.contains("enters with X +1/+1 counters") {
            state.objects.get_mut(id).unwrap().counters_mut(engine::game::object_reads::Reader::Outside).insert(CounterType::Plus1Plus1, 3);
        }
    }
    let turn = state.turn_number;
    let ids: Vec<ObjectId> = state.battlefield.iter().copied().collect();
    for id in ids {
        if let Some(o) = state.objects.get_mut(&id) {
            o.summoning_sick = false;
            o.entered_battlefield_turn = Some(turn.saturating_sub(1));
        }
    }
    engine::game::layers::mark_layers_full(state);
    engine::game::public_state::finalize_public_state(state);
    Some(state.clone())
}

fn is_nudge(signature: &str) -> bool {
    NUDGES.iter().any(|n| signature.contains(n))
}

struct Mark {
    state: GameState,
    /// Events counted from this mark up to the next one on the path.
    since: ResourceVector,
    /// The plays made from this mark up to the next one.
    plays: Vec<(GameAction, String, Step)>,
}

struct Search {
    left: usize,
    depth: usize,
    /// Fewest plays it took to reach a state. Reached again in fewer: worth another look.
    seen: HashMap<u64, usize>,
    path: Vec<Mark>,
    found: Option<Answer>,
    fight: bool,
    cut: bool,
}

impl Search {
    /// True when the search should stop.
    fn go(&mut self, state: GameState) -> bool {
        match &state.waiting_for {
            WaitingFor::LoopShortcut { certificate, .. } => {
                // phase itself replayed this loop before offering it. An offer with nothing
                // growing only says the plays fit a few more times, so it proves nothing.
                let grows = certificate.unbounded.iter().any(|a| axis_name(a).is_some());
                let kills = certificate.win_kind.as_ref().is_some_and(|w| *w != WinKind::Advantage);
                let ours = self.path.iter().flat_map(|m| &m.plays).rev().take(1).any(|p| is_nudge(&p.1));
                if (grows || kills) && !ours {
                    let steps = self.recent_steps();
                    let verdict = if grows { "proven" } else { "wins" };
                    let a = answer(verdict, certificate, steps);
                    if self.found.as_ref().is_none_or(|f| rank(&a.verdict) > rank(&f.verdict)) {
                        self.found = Some(a);
                    }
                    if grows {
                        return true;
                    }
                }
                let mut next = state.clone();
                return match engine::game::engine::apply_as_current(&mut next, GameAction::DeclineShortcut) {
                    Ok(_) => self.go(next),
                    Err(_) => false,
                };
            }
            WaitingFor::GameOver { winner } => {
                if *winner == Some(ME) {
                    let endless = state.unbounded_resources.get(&ME).is_some_and(|r| !r.is_empty());
                    let steps = self.recent_steps();
                    let a = Answer {
                        verdict: if endless { "proven" } else { "wins" }.into(),
                        gains: state
                            .unbounded_resources
                            .get(&ME)
                            .into_iter()
                            .flatten()
                            .filter_map(axis_name)
                            .collect(),
                        win: Some("The opponent loses the game".into()),
                        steps,
                        ..Default::default()
                    };
                    if self.found.as_ref().is_none_or(|f| rank(&a.verdict) > rank(&f.verdict)) {
                        self.found = Some(a);
                    }
                    return endless;
                }
                if winner.is_none() && self.found.is_none() {
                    // A loop nobody can stop that changes nothing ends the game.
                    let steps = self.recent_steps();
                    self.found = Some(Answer { verdict: "draw".into(), steps, ..Default::default() });
                }
                return false;
            }
            _ => {}
        }
        let plays = || self.path.iter().flat_map(|m| &m.plays);
        let made = plays().filter(|p| p.2.does != "resolve" && p.2.does != "land").count();
        if made >= self.depth || plays().count() >= self.depth * 4 || self.left == 0 {
            self.cut = true;
            return self.left == 0;
        }
        let mine = state.waiting_for.acting_player() == Some(ME);
        let at_priority = matches!(state.waiting_for, WaitingFor::Priority { player } if player == ME);
        if at_priority && self.check_back(&state) {
            return true;
        }
        // In the middle of a play, what was chosen so far is part of where we are.
        let here = if at_priority { key(&state) } else {
            use std::hash::{Hash, Hasher};
            let mut h = std::collections::hash_map::DefaultHasher::new();
            key(&state).hash(&mut h);
            self.path.last().into_iter().flat_map(|m| &m.plays).for_each(|p| p.1.hash(&mut h));
            h.finish()
        };
        let before = self.seen.entry(here).or_insert(usize::MAX);
        if *before <= made {
            return false;
        }
        *before = made;
        let marked = at_priority || self.path.is_empty();
        if marked {
            self.path.push(Mark {
                state: state.clone(),
                since: ResourceVector::default(),
                plays: vec![],
            });
        }
        let mut stop = false;
        let options = match basic_land(&state) {
            // A basic land has one use, and mana stays until the phase ends: no need to choose.
            Some(tap) if at_priority && !self.fight => vec![tap],
            _ if mine => choices(&state, self.fight),
            _ => vec![reply(&state)],
        };
        for action in options {
            if self.left == 0 {
                self.cut = true;
                stop = true;
                break;
            }
            self.left -= 1;
            let mut next = state.clone();
            let result = match engine::game::engine::apply_as_current(&mut next, action.clone()) {
                Ok(r) => r,
                Err(e) => {
                    trace(|| format!("refused {} {e:?}", signature(&state, &action)));
                    continue;
                }
            };
            trace(|| format!("{}{} -> {}", " ".repeat(self.path.iter().map(|m| m.plays.len()).sum()), signature(&state, &action), format!("{:?}", next.waiting_for).chars().take(110).collect::<String>()));
            let here = self.path.last_mut().unwrap();
            let before = here.since.clone();
            accumulate_events(&mut here.since, &next, &result.events);
            here.plays.push((action.clone(), signature(&state, &action), describe(&state, &action)));
            let at = self.path.len();
            stop = self.go(next);
            self.path.truncate(at);
            let here = self.path.last_mut().unwrap();
            here.plays.pop();
            here.since = before;
            if stop {
                break;
            }
        }
        if marked {
            self.path.pop();
        }
        stop
    }

    fn recent_steps(&self) -> Vec<Step> {
        let all: Vec<Step> = self.path.iter().flat_map(|m| m.plays.iter().map(|p| p.2.clone())).collect();
        tidy(all.into_iter().rev().take(24).collect::<Vec<_>>().into_iter().rev().collect())
    }

    fn check_back(&mut self, now: &GameState) -> bool {
        let mut events = ResourceVector::default();
        let mut plays: Vec<(GameAction, String, Step)> = vec![];
        'marks: for at in (0..self.path.len()).rev() {
            let mark = &self.path[at];
            add_events(&mut events, &mark.since);
            plays.splice(0..0, mark.plays.iter().cloned());
            if mark.state.stack.len() != now.stack.len() {
                continue;
            }
            let Some(gains) = grew(&mark.state, now, &events) else { continue };
            let steps = tidy(plays.iter().map(|p| p.2.clone()).collect());
            let signatures: Vec<&String> = plays.iter().map(|p| &p.1).collect();
            if signatures.iter().any(|s| is_nudge(s)) {
                // The push is ours, not part of the combo.
                continue;
            }
            let mut state = now.clone();
            let mut sure = true;
            for n in 0..3 {
                match again(&state, &plays, &gains) {
                    Some(next) => state = next,
                    // Something was used up: not a loop at all.
                    None if n == 0 => continue 'marks,
                    None => {
                        sure = false;
                        break;
                    }
                }
            }
            let a = Answer {
                verdict: if sure { "proven" } else { "possible" }.into(),
                win: gains.iter().any(|g| g.contains("loss for opp")).then(|| "Opponents lose all their life".into()),
                gains,
                steps,
                ..Default::default()
            };
            if self.found.as_ref().is_none_or(|f| rank(&a.verdict) > rank(&f.verdict)) {
                self.found = Some(a);
            }
            if sure {
                return true;
            }
        }
        false
    }
}

/// What is on the table, as countable things. Equal keys mean interchangeable things.
struct Table {
    things: std::collections::HashMap<String, i64>,
    counters: i64,
    mana: [i64; 6],
    life: i64,
    their_life: i64,
    their_library: i64,
    stack: Vec<String>,
}

fn table(state: &GameState) -> Table {
    use engine::game::object_reads::Reader;
    let mut things = std::collections::HashMap::new();
    let mut counters = 0;
    for id in &state.battlefield {
        let o = &state.objects[id];
        counters += o.counters(Reader::Outside).values().map(|n| *n as i64).sum::<i64>();
        let host = match &o.attached_to {
            Some(h) => format!("{h:?}").chars().filter(|c| !c.is_ascii_digit()).collect(),
            None => String::new(),
        };
        let bare = format!("{}|{}|{}|{}|{}|{host}", o.name, o.is_token, o.tapped, o.summoning_sick, o.controller.0);
        *things.entry(bare).or_insert(0) += 1;
    }
    for p in &state.players {
        for (place, list) in [("hand", &p.hand), ("grave", &p.graveyard)] {
            for id in list {
                *things.entry(format!("{place}{}{}", p.id.0, state.objects[id].name)).or_insert(0) += 1;
            }
        }
    }
    let of = |who: PlayerId| state.players.iter().find(|p| p.id == who).unwrap();
    Table {
        things,
        counters,
        mana: [ManaType::White, ManaType::Blue, ManaType::Black, ManaType::Red, ManaType::Green, ManaType::Colorless]
            .map(|k| of(ME).mana_pool.count_color(k) as i64),
        life: of(ME).life as i64,
        their_life: of(THEM).life as i64,
        their_library: of(THEM).library.len() as i64,
        stack: state.stack.iter().map(|s| state.objects.get(&s.source_id).map(|o| o.name.clone()).unwrap_or_default()).collect(),
    }
}

/// What grew, when everything that was there at the start is still there. A card that went to the
/// graveyard, a tapped permanent or spent mana all make this fail. Repeating the plays is the
/// real test; this only says what to repeat.
fn grew(before: &GameState, after: &GameState, events: &ResourceVector) -> Option<Vec<String>> {
    if before.phase != after.phase || before.turn_number != after.turn_number {
        return None;
    }
    let (a, b) = (table(before), table(after));
    let kept = a.things.iter().all(|(k, n)| b.things.get(k).copied().unwrap_or(0) >= *n);
    if !kept || a.stack != b.stack || b.life < a.life || b.counters < a.counters || (0..6).any(|k| b.mana[k] < a.mana[k]) {
        return None;
    }
    let mut out = vec![];
    for (k, name) in ["white", "blue", "black", "red", "green", "colourless"].iter().enumerate() {
        if b.mana[k] > a.mana[k] {
            out.push(format!("Endless {name} mana"));
        }
    }
    let count = |t: &Table| t.things.iter().filter(|(k, _)| k.contains("|true|")).map(|x| x.1).sum::<i64>();
    for (yes, name) in [
        (b.life > a.life, "Endless life"),
        (b.their_life < a.their_life, "Endless life loss for opponents"),
        (b.their_library < a.their_library, "Endless mill"),
        (b.counters > a.counters, "Endless counters"),
        (count(&b) > count(&a), "Endless tokens"),
        (events.cards_drawn > 0, "Endless card draw"),
        (events.casts_this_step > 0, "Endless spell casts"),
        (events.death_triggers > 0, "Endless deaths"),
        (events.etb_triggers > 0, "Endless things entering"),
        (events.extra_turns > 0, "Endless turns"),
    ] {
        if yes {
            out.push(name.into());
        }
    }
    (!out.is_empty()).then_some(out)
}

/// Plays the same plays once more and checks that the same things grow.
fn again(from: &GameState, plays: &[(GameAction, String, Step)], first: &[String]) -> Option<GameState> {
    let mut state = from.clone();
    state.loop_detection = LoopDetectionMode::Off;
    let start = state.clone();
    let mut events = ResourceVector::default();
    for (_, want, _) in plays {
        let options = if state.waiting_for.acting_player() == Some(ME) {
            choices(&state, true)
        } else {
            vec![reply(&state)]
        };
        // Of several things with that name, the first one that works; untapped ones sort first.
        let mut next = None;
        for action in options.into_iter().filter(|a| signature(&state, a) == *want) {
            let mut s = state.clone();
            if let Ok(r) = engine::game::engine::apply_as_current(&mut s, action) {
                next = Some((s, r));
                break;
            }
        }
        let (s, result) = next?;
        state = s;
        accumulate_events(&mut events, &state, &result.events);
    }
    let second = grew(&start, &state, &events)?;
    first.iter().all(|g| second.contains(g)).then_some(state)
}

fn add_events(to: &mut ResourceVector, from: &ResourceVector) {
    for (k, v) in &from.damage_dealt {
        *to.damage_dealt.entry(*k).or_insert(0) += v;
    }
    for (k, v) in &from.tokens_created {
        *to.tokens_created.entry(*k).or_insert(0) += v;
    }
    for (k, v) in &from.generic_triggers {
        *to.generic_triggers.entry(*k).or_insert(0) += v;
    }
    to.cards_drawn += from.cards_drawn;
    to.casts_this_step += from.casts_this_step;
    to.landfall_triggers += from.landfall_triggers;
    to.extra_turns += from.extra_turns;
    to.death_triggers += from.death_triggers;
    to.etb_triggers += from.etb_triggers;
    to.ltb_triggers += from.ltb_triggers;
    to.sac_triggers += from.sac_triggers;
}

fn basic_land(state: &GameState) -> Option<GameAction> {
    let id = state.battlefield.iter().find(|id| {
        let o = &state.objects[id];
        o.controller == ME && !o.tapped && LANDS.contains(&o.name.as_str())
    })?;
    Some(GameAction::ActivateAbility { source_id: *id, ability_index: 0, payment_mode: CastPaymentMode::Auto })
}
const LANDS: [&str; 6] = ["Island", "Swamp", "Forest", "Mountain", "Plains", "Wastes"];

/// The opponent does nothing unless the rules make them choose.
fn reply(state: &GameState) -> GameAction {
    match &state.waiting_for {
        WaitingFor::Priority { .. } => GameAction::PassPriority,
        WaitingFor::DeclareAttackers { .. } => GameAction::DeclareAttackers { attacks: vec![], bands: vec![] },
        WaitingFor::DeclareBlockers { .. } => GameAction::DeclareBlockers { assignments: vec![] },
        _ => legal_actions(state).into_iter().next().unwrap_or(GameAction::PassPriority),
    }
}

/// My options, without duplicates: two identical tokens count as one choice.
fn choices(state: &GameState, fight: bool) -> Vec<GameAction> {
    if let WaitingFor::OrderTriggers { triggers, .. } = &state.waiting_for {
        let n = triggers.len();
        return vec![
            GameAction::OrderTriggers { order: (0..n).collect() },
            GameAction::OrderTriggers { order: (0..n).rev().collect() },
        ];
    }
    let priority = matches!(state.waiting_for, WaitingFor::Priority { .. });
    let mut out: Vec<GameAction> = vec![];
    if priority {
        for id in &state.battlefield {
            let o = &state.objects[id];
            if o.controller != ME {
                continue;
            }
            for (ability_index, ability) in o.abilities.iter().enumerate() {
                if ability.kind == AbilityKind::Activated && is_mana_ability(ability) {
                    out.push(GameAction::ActivateAbility {
                        source_id: *id,
                        ability_index,
                        payment_mode: CastPaymentMode::Auto,
                    });
                }
            }
        }
    }
    let flat = legal_actions(state);
    // Real plays before mana, so short lines are met first.
    let mana = std::mem::take(&mut out);
    out.extend(flat.into_iter().filter(|a| {
        !matches!(
            a,
            GameAction::PassPriority
                | GameAction::CancelCast
                | GameAction::DeclineShortcut
                | GameAction::DeclareShortcut { .. }
                | GameAction::DecideOptionalEffectAndRemember { .. }
                | GameAction::UntapLandForMana { .. }
                | GameAction::UnspendPoolMana { .. }
                | GameAction::BackToManaPayment
                | GameAction::Concede { .. }
        )
    }));
    out.extend(mana);
    if priority && !state.stack.is_empty() {
        // Letting the stack resolve is usually the way forward.
        out.insert(0, GameAction::PassPriority);
    } else if priority && fight {
        out.push(GameAction::PassPriority);
    } else if out.is_empty() && !priority {
        out.push(GameAction::PassPriority);
    }
    // Extra land drops only matter to cards that care about lands.
    let lands = state.objects.values().any(|o| o.controller == ME && o.zone == Zone::Battlefield && o.abilities.iter().any(|a| a.description.as_deref().unwrap_or("").to_lowercase().contains("land")));
    if !lands {
        out.retain(|a| !matches!(a, GameAction::PlayLand { .. }));
    }
    if let WaitingFor::EffectZoneChoice { cards, count, up_to: true, .. } = &state.waiting_for {
        // The engine offers small picks only; "up to five lands" usually means five.
        let mut all = cards.clone();
        all.sort_by_key(|id| state.objects.get(id).is_none_or(|o| !o.tapped));
        all.truncate(*count);
        out.insert(0, GameAction::SelectCards { cards: all });
    }
    // Aim at the opponent first; then untapped things before tapped ones.
    out.sort_by_key(|a| {
        let many = if priority { 0 } else { mentioned(state, a).len() };
        (!signature(state, a).contains("\"Player\":1"), std::cmp::Reverse(many))
    });
    let mut known = HashSet::new();
    out.retain(|a| known.insert(format!("{}{}", signature(state, a), shape(state, a))));
    out.truncate(24);
    out
}

/// An action with object numbers replaced by card names.
fn signature(state: &GameState, action: &GameAction) -> String {
    let mut v = serde_json::to_value(action).unwrap_or(Value::Null);
    rename(state, &mut v, "");
    v.to_string()
}

fn names_object(key: &str) -> bool {
    key == "Object" || key.ends_with("_id") || matches!(key, "cards" | "objects" | "id" | "target" | "targets" | "source" | "permanents")
}

fn rename(state: &GameState, v: &mut Value, key: &str) {
    match v {
        Value::Object(m) => {
            m.remove("card_id");
            for (k, x) in m.iter_mut() {
                let k = k.clone();
                rename(state, x, &k);
            }
        }
        Value::Array(a) => a.iter_mut().for_each(|x| rename(state, x, key)),
        Value::Number(n) if names_object(key) => {
            if let Some(o) = n.as_u64().and_then(|n| state.objects.get(&ObjectId(n))) {
                let token = if o.is_token { " token" } else { "" };
                *v = Value::String(format!("{}{token}", o.name));
            }
        }
        _ => {}
    }
}

fn mentioned(state: &GameState, action: &GameAction) -> Vec<ObjectId> {
    fn walk(v: &Value, key: &str, out: &mut Vec<ObjectId>) {
        match v {
            Value::Object(m) => m.iter().filter(|(k, _)| *k != "card_id").for_each(|(k, x)| walk(x, k, out)),
            Value::Array(a) => a.iter().for_each(|x| walk(x, key, out)),
            Value::Number(n) if names_object(key) => out.extend(n.as_u64().map(ObjectId)),
            _ => {}
        }
    }
    let mut out = vec![];
    walk(&serde_json::to_value(action).unwrap_or(Value::Null), "", &mut out);
    out.retain(|id| state.objects.contains_key(id));
    out
}

/// What tells two permanents with the same name apart.
fn shape(state: &GameState, action: &GameAction) -> String {
    mentioned(state, action)
        .iter()
        .map(|id| object_key(state, *id))
        .collect::<Vec<_>>()
        .join("|")
}

fn object_key(state: &GameState, id: ObjectId) -> String {
    let o = &state.objects[&id];
    format!(
        "{}{}{}{:?}{:?}{:?}{}",
        o.name, o.tapped as u8, o.summoning_sick as u8, o.zone, o.power(engine::game::object_reads::Reader::Outside), o.attached_to.is_some(), o.controller.0
    )
}

/// Two states with the same key are not both explored.
fn key(state: &GameState) -> u64 {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    let mut things: Vec<String> = state
        .battlefield
        .iter()
        .map(|id| {
            let o = &state.objects[id];
            format!("{}{:?}", object_key(state, *id), o.counters_for_key())
        })
        .collect();
    things.sort();
    things.hash(&mut h);
    for p in &state.players {
        p.life.hash(&mut h);
        p.library.len().hash(&mut h);
        for list in [&p.hand, &p.graveyard] {
            let mut names: Vec<&str> = list.iter().map(|id| state.objects[id].name.as_str()).collect();
            names.sort();
            names.hash(&mut h);
        }
        for kind in [
            ManaType::White, ManaType::Blue, ManaType::Black,
            ManaType::Red, ManaType::Green, ManaType::Colorless,
        ] {
            p.mana_pool.count_color(kind).hash(&mut h);
        }
    }
    state.stack.len().hash(&mut h);
    for s in &state.stack {
        state.objects.get(&s.source_id).map(|o| o.name.clone()).hash(&mut h);
    }
    format!("{:?}{:?}", state.phase, state.waiting_for.acting_player()).hash(&mut h);
    // The question being asked, without the object numbers that always change.
    let question: String = format!("{:?}", state.waiting_for).chars().filter(|c| !c.is_ascii_digit()).take(1500).collect();
    question.hash(&mut h);
    h.finish()
}

trait CounterKey {
    fn counters_for_key(&self) -> String;
}
impl CounterKey for engine::game::game_object::GameObject {
    fn counters_for_key(&self) -> String {
        use engine::game::object_reads::Reader;
        format!("{:?}", self.counters(Reader::Outside))
    }
}

fn describe(state: &GameState, action: &GameAction) -> Step {
    let ids = mentioned(state, action);
    let mut names = ids.iter().map(|id| state.objects[id].name.clone());
    let mut step = Step { does: "choose".into(), card: String::new(), text: String::new(), targets: vec![] };
    match action {
        GameAction::PassPriority => step.does = "resolve".into(),
        GameAction::ActivateAbility { source_id, ability_index, .. } => {
            step.does = "activate".into();
            if let Some(o) = state.objects.get(source_id) {
                if LANDS.contains(&o.name.as_str()) {
                    step.does = "land".into();
                }
                step.card = o.name.clone();
                step.text = o.abilities.get(*ability_index).and_then(|a| a.description.clone()).unwrap_or_default();
            }
        }
        GameAction::CastSpell { object_id, .. } => {
            step.does = "cast".into();
            step.card = state.objects.get(object_id).map(|o| o.name.clone()).unwrap_or_default();
        }
        GameAction::OrderTriggers { .. } => step.does = "order".into(),
        GameAction::DecideOptionalEffect { accept } => {
            step.does = if *accept { "accept" } else { "decline" }.into();
        }
        _ => step.targets = names.by_ref().collect(),
    }
    step
}

/// Joins choices to the play they belong to and drops bookkeeping.
fn tidy(steps: Vec<Step>) -> Vec<Step> {
    let mut out: Vec<Step> = vec![];
    for s in steps {
        match s.does.as_str() {
            "order" | "accept" => {}
            "land" if out.last().is_some_and(|l| l.does == "land") => {}
            "choose" => match out.last_mut() {
                Some(last) if !s.targets.is_empty() => last.targets.extend(s.targets),
                _ => {}
            },
            "resolve" if out.last().is_some_and(|l| l.does == "resolve" && l.targets.is_empty()) => {}
            _ => out.push(s),
        }
    }
    out
}

fn answer(verdict: &str, c: &LoopCertificate, steps: Vec<Step>) -> Answer {
    let mut gains: Vec<String> = c.unbounded.iter().filter_map(axis_name).collect();
    gains.dedup();
    Answer {
        verdict: verdict.into(),
        gains,
        win: c.win_kind.as_ref().and_then(|w| {
            Some(match w {
                WinKind::LethalDamage => "Opponents lose all their life",
                WinKind::PoisonLoss => "Opponents get ten poison counters",
                WinKind::Decking => "Opponents run out of cards",
                WinKind::ImmediateWin => "Wins on the spot",
                WinKind::ExtraTurns => "Takes every turn from here on",
                WinKind::Advantage => return None,
            }.to_string())
        }),
        steps,
        ..Default::default()
    }
}

fn axis_name(a: &ResourceAxis) -> Option<String> {
    Some(match a {
        ResourceAxis::Mana(p, kind) if *p == ME => format!("Endless {} mana", format!("{kind:?}").to_lowercase()),
        ResourceAxis::Life(p) if *p == ME => "Endless life".into(),
        ResourceAxis::Life(_) => "Endless life loss for opponents".into(),
        ResourceAxis::DamageDealt(p) if *p != ME => "Endless damage".into(),
        ResourceAxis::LibraryDelta(p) if *p != ME => "Endless mill".into(),
        ResourceAxis::Counter(..) => "Endless counters".into(),
        ResourceAxis::TokensCreated => "Endless tokens".into(),
        ResourceAxis::CardsDrawn => "Endless card draw".into(),
        ResourceAxis::Casts => "Endless spell casts".into(),
        ResourceAxis::LandfallTriggers => "Endless landfall".into(),
        ResourceAxis::CombatPhases => "Endless combats".into(),
        ResourceAxis::ExtraTurns => "Endless turns".into(),
        ResourceAxis::DeathTriggers => "Endless deaths".into(),
        ResourceAxis::EtbTriggers => "Endless things entering".into(),
        ResourceAxis::LtbTriggers => "Endless things leaving".into(),
        ResourceAxis::SacTriggers => "Endless sacrifices".into(),
        ResourceAxis::Poison(p) if *p != ME => "Endless poison".into(),
        ResourceAxis::Energy(p) if *p == ME => "Endless energy".into(),
        ResourceAxis::Trigger(_) => "Endless triggers".into(),
        _ => return None,
    })
}

/// Set BREWERS_TRACE to see every move tried.
fn trace(f: impl FnOnce() -> String) {
    if cfg!(not(target_arch = "wasm32")) && std::env::var_os("BREWERS_TRACE").is_some() {
        eprintln!("{}", f());
    }
}
