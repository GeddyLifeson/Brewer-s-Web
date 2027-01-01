//! Plays a deck with phase's basic computer player and notes what happened.

use engine::database::card_db::CardDatabase;
use engine::game::deck_loading::{load_and_hydrate_decks, resolve_deck_list, DeckList, PlayerDeckList};
use engine::types::events::GameEvent;
use engine::types::format::FormatConfig;
use engine::types::game_state::{GameState, WaitingFor};
use engine::types::player::PlayerId;
use phase_ai::auto_play::run_ai_actions_bounded_headless;
use phase_ai::config::{create_config_for_players, AiConfig, AiDifficulty, Platform};
use phase_ai::session::AiSession;
use rand::SeedableRng;
use rand_chacha::ChaCha8Rng;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::Arc;

/// One deck at the table and how well its computer player plays.
#[derive(Deserialize, Clone)]
pub struct Seat {
    #[serde(default)]
    pub commander: Vec<String>,
    pub main: Vec<String>,
    /// phase's names: VeryEasy, Easy, Medium, Hard, VeryHard.
    #[serde(default = "level")]
    pub level: String,
}
fn level() -> String {
    "Easy".into()
}

#[derive(Deserialize)]
pub struct Request {
    /// Two to four seats. The first is the deck being tested.
    pub seats: Vec<Seat>,
    pub seed: u64,
    #[serde(default = "turns")]
    pub max_turns: u32,
    /// Who goes first: a seat number, or nobody in particular.
    #[serde(default)]
    pub first: Option<u8>,
}
fn turns() -> u32 {
    60
}

#[derive(Serialize, Default, Clone)]
pub struct Report {
    pub done: bool,
    /// "won", "lost", "draw", "turn_limit", "stalled" or "action_limit".
    pub end: String,
    pub turn: u32,
    pub actions: usize,
    pub cast: BTreeMap<String, u32>,
    pub first_cast: BTreeMap<String, u32>,
    pub drawn: BTreeMap<String, u32>,
    pub damage: BTreeMap<String, i64>,
    pub stuck_in_hand: Vec<String>,
    pub lands: usize,
    pub their_life: i32,
    pub my_life: i32,
    /// Everybody's life, in seat order, and who won.
    pub lives: Vec<i32>,
    pub winner: Option<u8>,
    /// Commander casts by the tested deck.
    pub commander_casts: u32,
    pub missing: Vec<String>,
}

/// A level by name, with changes after it for trying things out: "Medium heat=0.2 nodes=60".
/// `worlds` makes a bot guess at hidden cards that many times; at 0 it sees them.
fn config(level: &str, seats: u8) -> AiConfig {
    let mut parts = level.split_whitespace();
    let base = match parts.next().unwrap_or("") {
        "VeryEasy" => AiDifficulty::VeryEasy,
        "Medium" => AiDifficulty::Medium,
        "Hard" => AiDifficulty::Hard,
        "VeryHard" => AiDifficulty::VeryHard,
        "CEDH" => AiDifficulty::CEDH,
        _ => AiDifficulty::Easy,
    };
    let mut c = create_config_for_players(base, Platform::Wasm, seats);
    for (key, value) in parts.filter_map(|p| p.split_once('=')) {
        let Ok(v) = value.parse::<f64>() else { continue };
        match key {
            "heat" => c.temperature = v,
            "nodes" => c.search.max_nodes = v as u32,
            "depth" => c.search.max_depth = v as u32,
            "wide" => c.search.max_branching = v as u32,
            "rollout" => c.search.rollout_depth = v as u32,
            "samples" => c.search.rollout_samples = v as u32,
            "worlds" => c.search.determinization_samples = v as u32,
            "patience" => c.profile.interaction_patience = v,
            "risk" => c.profile.risk_tolerance = v,
            "combat" => c.combat_lookahead = v > 0.0,
            "search" => c.search.enabled = v > 0.0,
            _ => {}
        }
    }
    c
}

pub struct Run {
    state: GameState,
    seats: HashSet<PlayerId>,
    configs: HashMap<PlayerId, AiConfig>,
    rng: ChaCha8Rng,
    session: Arc<AiSession>,
    max_turns: u32,
    quiet: u32,
    commanders: Vec<String>,
    report: Report,
}

const ME: PlayerId = PlayerId(0);
const MOST_ACTIONS: usize = 12000;

impl Run {
    pub fn new(db: &Arc<CardDatabase>, r: Request) -> Result<Run, String> {
        let count = r.seats.len();
        if !(2..=4).contains(&count) {
            return Err("a table has two to four seats".into());
        }
        let known = |n: &String| db.get_face_by_name(n).is_some();
        let mine = &r.seats[0];
        let missing: Vec<String> = mine.main.iter().chain(&mine.commander).filter(|n| !known(n)).cloned().collect();
        let commanders = mine.commander.clone();
        let list = |seat: &Seat| -> PlayerDeckList {
            let keep = |l: &Vec<String>| l.iter().filter(|n| known(n)).cloned().collect::<Vec<_>>();
            let value = serde_json::json!({ "main_deck": keep(&seat.main), "commander": keep(&seat.commander) });
            serde_json::from_value(value).unwrap()
        };
        let decks: DeckList = serde_json::from_value(serde_json::json!({
            "player": list(mine),
            "opponent": list(&r.seats[1]),
            "ai_decks": r.seats[2..].iter().map(list).collect::<Vec<_>>(),
        }))
        .map_err(|e| e.to_string())?;
        let mut state = GameState::new(FormatConfig::commander(), count as u8, r.seed);
        let payload = resolve_deck_list(db, &Default::default(), &decks);
        load_and_hydrate_decks(&mut state, &payload, Some(db));
        state.all_card_names = db.card_names();
        engine::game::install_card_db(&mut state, Arc::clone(db));
        if !state.seats_with_empty_library().is_empty() {
            return Err("a deck has no cards the engine can play".into());
        }
        match r.first {
            Some(p) => engine::game::engine::start_game_with_starting_player(&mut state, PlayerId(p % count as u8)),
            None => engine::game::engine::start_game(&mut state),
        };
        let seats: HashSet<PlayerId> = (0..count as u8).map(PlayerId).collect();
        let configs = r
            .seats
            .iter()
            .enumerate()
            .map(|(k, seat)| {
                (PlayerId(k as u8), config(&seat.level, count as u8).into_measurement(r.seed))
            })
            .collect();
        let session = AiSession::arc_from_game(&state);
        Ok(Run {
            state,
            seats,
            configs,
            rng: ChaCha8Rng::seed_from_u64(r.seed),
            session,
            max_turns: r.max_turns,
            quiet: 0,
            commanders,
            report: Report { missing, ..Default::default() },
        })
    }

    pub fn step(&mut self, actions: usize) -> &Report {
        if self.report.done {
            return &self.report;
        }
        let before = self.state.turn_number;
        let run = run_ai_actions_bounded_headless(
            &mut self.state,
            &self.seats,
            &self.configs,
            &mut self.rng,
            &self.session,
            actions.max(1),
        );
        let did = run.len();
        for one in run.iter() {
            for event in &one.events {
                self.note(event);
            }
        }
        self.report.actions += did;
        self.report.turn = self.state.turn_number;
        self.quiet = if self.state.turn_number == before { self.quiet + did as u32 } else { 0 };
        let end = match &self.state.waiting_for {
            WaitingFor::GameOver { winner } => {
                self.report.winner = winner.map(|p| p.0);
                Some(match winner {
                    Some(ME) => "won",
                    Some(_) => "lost",
                    None => "draw",
                })
            }
            _ if self.state.turn_number > self.max_turns => Some("turn_limit"),
            _ if did == 0 || self.quiet > 2500 => Some("stalled"),
            _ if self.report.actions >= MOST_ACTIONS => Some("action_limit"),
            _ => None,
        };
        if let Some(end) = end {
            self.finish(end);
        }
        &self.report
    }

    fn finish(&mut self, end: &str) {
        let r = &mut self.report;
        r.done = true;
        r.end = end.into();
        let s = &self.state;
        r.stuck_in_hand = s.players[0].hand.iter().map(|id| s.objects[id].name.clone()).collect();
        r.my_life = s.players[0].life;
        r.lives = s.players.iter().map(|p| p.life).collect();
        r.their_life = r.lives[1..].iter().copied().max().unwrap_or(0);
        r.lands = s
            .battlefield
            .iter()
            .filter(|id| {
                let o = &s.objects[*id];
                o.controller == ME && o.card_types.core_types.contains(&engine::types::card_type::CoreType::Land)
            })
            .count();
    }

    fn note(&mut self, event: &GameEvent) {
        let name = |s: &GameState, id| s.objects.get(&id).map(|o| o.name.clone());
        match event {
            GameEvent::SpellCast { controller, object_id, .. } if *controller == ME => {
                if let Some(n) = name(&self.state, *object_id) {
                    let turn = self.state.turn_number;
                    *self.report.cast.entry(n.clone()).or_insert(0) += 1;
                    if self.commanders.contains(&n) {
                        self.report.commander_casts += 1;
                    }
                    self.report.first_cast.entry(n).or_insert(turn);
                }
            }
            GameEvent::CardDrawn { player_id, object_id, .. } if *player_id == ME => {
                if let Some(n) = name(&self.state, *object_id) {
                    *self.report.drawn.entry(n).or_insert(0) += 1;
                }
            }
            GameEvent::CombatDamageDealtToPlayer { player_id, source_amounts, .. } if *player_id != ME => {
                for (id, amount) in source_amounts {
                    if let Some(n) = name(&self.state, *id) {
                        *self.report.damage.entry(n).or_insert(0) += *amount as i64;
                    }
                }
            }
            GameEvent::DamageDealt {
                source_id,
                target: engine::types::ability::TargetRef::Player(p),
                amount,
                is_combat: false,
                ..
            } if *p != ME => {
                if let Some(n) = name(&self.state, *source_id) {
                    *self.report.damage.entry(n).or_insert(0) += *amount as i64;
                }
            }
            _ => {}
        }
    }
}
