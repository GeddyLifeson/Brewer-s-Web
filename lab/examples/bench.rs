//! Plays many games at once, outside the browser, to compare decks and levels of play.
//!
//!   cargo run --profile quick --example bench -- card-data.json decks.json GAMES LEVEL,LEVEL[,..] [SEED] [THREADS] [DECK]
//!
//! Every game deals random decks, and the first level's player takes each seat order in turn.
//! Each level should win about one game in as many as there are seats; better players win more.
//! DECK is a file with one deck. It then takes the first seat in every game, and who goes first is random.
use brewers_lab::games::{Request, Run, Seat};
use engine::database::card_db::CardDatabase;
use rand::seq::IndexedRandom;
use rand::SeedableRng;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};

fn main() {
    let a: Vec<String> = std::env::args().collect();
    let db = Arc::new(CardDatabase::from_export(std::path::Path::new(&a[1])).expect("cards"));
    let decks: Vec<Seat> = serde_json::from_str(&std::fs::read_to_string(&a[2]).unwrap()).unwrap();
    let games: u64 = a[3].parse().unwrap();
    let levels: Vec<String> = a[4].split(',').map(String::from).collect();
    let seed: u64 = a.get(5).map_or(1, |s| s.parse().unwrap());
    let threads: usize = a.get(6).map_or(2, |s| s.parse().unwrap());
    let own: Option<Seat> = a.get(7).map(|f| serde_json::from_str(&std::fs::read_to_string(f).unwrap()).unwrap());
    // Another side of the same game teaches nothing when one deck keeps its seat.
    let sides = if own.is_some() { 1 } else { levels.len() as u64 };
    let next = AtomicU64::new(0);
    let wins = Mutex::new((vec![0u32; levels.len()], std::collections::BTreeMap::<String, u32>::new(), 0u32, 0f64, 0f64));
    std::thread::scope(|s| {
        for _ in 0..threads {
            std::thread::Builder::new().stack_size(64 << 20).spawn_scoped(s, || loop {
                let n = next.fetch_add(1, Ordering::Relaxed);
                if n >= games {
                    break;
                }
                let mut rng = rand_chacha::ChaCha8Rng::seed_from_u64(seed * 1_000_003 + n / sides);
                let mut seats: Vec<Seat> = (0..levels.len()).map(|_| decks.choose(&mut rng).unwrap().clone()).collect();
                // The same decks are played once from every side, so a strong deck helps nobody.
                let turn = (n % levels.len() as u64) as usize;
                for (k, seat) in seats.iter_mut().enumerate() {
                    seat.level = levels[(k + turn) % levels.len()].clone();
                }
                if let Some(d) = &own {
                    seats[0] = Seat { level: levels[0].clone(), ..d.clone() };
                }
                let begun = std::time::Instant::now();
                let mut run = match Run::new(&db, Request { seats, seed: seed + n / sides, max_turns: 80, first: if own.is_some() { None } else { Some(0) } }) {
                    Ok(r) => r,
                    Err(e) => {
                        println!("game {n}: {e}");
                        continue;
                    }
                };
                let out = loop {
                    let r = run.step(200);
                    if r.done {
                        break r.clone();
                    }
                };
                let took = begun.elapsed().as_secs_f64();
                let end = if out.winner.is_some() { "finished".to_string() } else { out.end.clone() };
                println!("game {n}: {end} turn {} moves {} {took:.1}s lives {:?}", out.turn, out.actions, out.lives);
                if let Some(d) = &own {
                    println!("  won by {:?}, commander cast {:?}", out.winner, d.commander.iter().map(|c| out.first_cast.get(c)).collect::<Vec<_>>());
                    println!("  lands {} cast {:?} left in hand {:?}", out.lands, out.first_cast, out.stuck_in_hand);
                }
                let mut w = wins.lock().unwrap();
                if let Some(p) = out.winner {
                    w.0[(p as usize + turn) % levels.len()] += 1;
                }
                *w.1.entry(end).or_default() += 1;
                w.2 += out.turn;
                w.3 += took;
                w.4 += out.actions as f64;
            }).unwrap();
        }
    });
    let w = wins.into_inner().unwrap();
    println!("\n{:?}\nmean turn {:.1}, mean {:.1}s a game, {:.0} ms a move", w.1, w.2 as f64 / games as f64, w.3 / games as f64, 1000.0 * w.3 / w.4);
    for (l, n) in levels.iter().zip(&w.0) {
        println!("{l}: {n} of {games} ({:.0}%)", 100.0 * *n as f64 / games as f64);
    }
}
