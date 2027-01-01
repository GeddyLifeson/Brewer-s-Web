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

#[derive(Deserialize)]
pub struct Request {
    pub commander: Vec<String>,
    pub main: Vec<String>,
    /// Empty: the other seat holds only basic lands and never acts.
    #[serde(default)]
    pub other: Vec<String>,
    #[serde(default)]
    pub other_commander: Vec<String>,
    pub seed: u64,
    #[serde(default = "turns")]
    pub max_turns: u32,
}
fn turns() -> u32 {
    24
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
    pub missing: Vec<String>,
}

pub struct Run {
    state: GameState,
    seats: HashSet<PlayerId>,
    configs: HashMap<PlayerId, AiConfig>,
    rng: ChaCha8Rng,
    session: Arc<AiSession>,
    max_turns: u32,
    quiet: u32,
    report: Report,
}

const ME: PlayerId = PlayerId(0);
const MOST_ACTIONS: usize = 4000;

impl Run {
    pub fn new(db: &Arc<CardDatabase>, r: Request) -> Result<Run, String> {
        let known = |n: &String| db.get_face_by_name(n).is_some();
        let missing: Vec<String> = r.main.iter().chain(&r.commander).filter(|n| !known(n)).cloned().collect();
        let list = |main: Vec<String>, commander: Vec<String>| -> PlayerDeckList {
            let value = serde_json::json!({ "main_deck": main, "commander": commander });
            serde_json::from_value(value).unwrap()
        };
        let mine = list(
            r.main.iter().filter(|n| known(n)).cloned().collect(),
            r.commander.iter().filter(|n| known(n)).cloned().collect(),
        );
        let theirs = if r.other.is_empty() {
            list(vec!["Wastes".to_string(); 99], vec![])
        } else {
            list(
                r.other.into_iter().filter(|n| known(n)).collect(),
                r.other_commander.into_iter().filter(|n| known(n)).collect(),
            )
        };
        let decks: DeckList = serde_json::from_value(serde_json::json!({ "player": mine, "opponent": theirs }))
            .map_err(|e| e.to_string())?;
        let mut state = GameState::new(FormatConfig::commander(), 2, r.seed);
        let payload = resolve_deck_list(db, &Default::default(), &decks);
        load_and_hydrate_decks(&mut state, &payload, Some(db));
        state.all_card_names = db.card_names();
        engine::game::install_card_db(&mut state, Arc::clone(db));
        if !state.seats_with_empty_library().is_empty() {
            return Err("a deck has no cards the engine can play".into());
        }
        engine::game::engine::start_game(&mut state);
        let seats: HashSet<PlayerId> = [ME, PlayerId(1)].into();
        let configs = seats
            .iter()
            .map(|p| (*p, create_config_for_players(AiDifficulty::Easy, Platform::Wasm, 2).into_measurement(r.seed)))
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
            WaitingFor::GameOver { winner } => Some(match winner {
                Some(ME) => "won",
                Some(_) => "lost",
                None => "draw",
            }),
            _ if self.state.turn_number > self.max_turns => Some("turn_limit"),
            _ if did == 0 || self.quiet > 900 => Some("stalled"),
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
        r.their_life = s.players[1].life;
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
