//! `check prove cards.json requests.json` or `check games cards.json requests.json`.
//! Runs each request and prints one answer a line. For tests on a PC.
use std::io::Write;

fn main() {
    std::thread::Builder::new().stack_size(64 << 20).spawn(run).unwrap().join().unwrap();
}

fn run() {
    let a: Vec<String> = std::env::args().collect();
    let mut lab = brewers_lab::Lab::new(std::fs::read(&a[2]).unwrap()).unwrap();
    let list: Vec<serde_json::Value> = serde_json::from_slice(&std::fs::read(&a[3]).unwrap()).unwrap();
    for r in list {
        let t = std::time::Instant::now();
        let text = r.to_string();
        let out = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            if a[1] == "prove" {
                return lab.prove(&text);
            }
            let started = lab.start_game(&text);
            if started != "{}" {
                return started;
            }
            loop {
                let s = lab.step_game(50);
                let v: serde_json::Value = serde_json::from_str(&s).unwrap();
                if v["done"] == true || t.elapsed().as_secs() > 60 {
                    return s;
                }
            }
        }))
        .unwrap_or_else(|_| r#"{"verdict":"crashed"}"#.into());
        println!("{}\t{}\t{}", t.elapsed().as_millis(), r["id"], out);
        std::io::stdout().flush().unwrap();
    }
}
