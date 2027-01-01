//! Brewer's Web lab: a thin layer over the phase rules engine.
//!
//! Two jobs: look for a loop among a few cards (`prove`), and let a basic
//! computer player run a deck for a few turns (`games`). Every rule decision
//! is made by phase; this crate only chooses what to try.

pub mod games;
pub mod prove;

use engine::database::card_db::CardDatabase;
use std::sync::Arc;

pub struct Lab {
    pub db: Arc<CardDatabase>,
    run: Option<games::Run>,
}

impl Lab {
    /// `cards` is phase's card export, or any part of it, as one JSON object.
    pub fn new(cards: Vec<u8>) -> Result<Lab, String> {
        let db = CardDatabase::from_export_bytes(cards).map_err(|e| e.to_string())?;
        Ok(Lab { db: Arc::new(db), run: None })
    }

    pub fn prove(&self, request: &str) -> String {
        match serde_json::from_str::<prove::Request>(request) {
            Ok(r) => serde_json::to_string(&prove::prove(&self.db, &r)).unwrap(),
            Err(e) => serde_json::json!({ "error": e.to_string() }).to_string(),
        }
    }

    pub fn start_game(&mut self, request: &str) -> String {
        let answer = serde_json::from_str::<games::Request>(request)
            .map_err(|e| e.to_string())
            .and_then(|r| games::Run::new(&self.db, r));
        match answer {
            Ok(run) => {
                self.run = Some(run);
                "{}".into()
            }
            Err(e) => serde_json::json!({ "error": e }).to_string(),
        }
    }

    /// Plays at most `actions` more actions and returns what is known so far.
    pub fn step_game(&mut self, actions: usize) -> String {
        match &mut self.run {
            Some(run) => serde_json::to_string(run.step(actions)).unwrap(),
            None => r#"{"error":"no game started"}"#.into(),
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod web {
    use wasm_bindgen::prelude::*;

    #[wasm_bindgen]
    pub struct LabEngine(super::Lab);

    #[wasm_bindgen]
    impl LabEngine {
        #[wasm_bindgen(constructor)]
        pub fn new(cards: Vec<u8>) -> Result<LabEngine, JsValue> {
            console_error_panic_hook::set_once();
            super::Lab::new(cards).map(LabEngine).map_err(|e| JsValue::from_str(&e))
        }
        pub fn prove(&self, request: &str) -> String {
            self.0.prove(request)
        }
        pub fn start_game(&mut self, request: &str) -> String {
            self.0.start_game(request)
        }
        pub fn step_game(&mut self, actions: usize) -> String {
            self.0.step_game(actions)
        }
    }
}
