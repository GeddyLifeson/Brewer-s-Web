//! Asks the engine questions on a PC: `ask DATA_DIR < questions`, one `name json` a line.
use std::io::BufRead;
fn main() {
    let dir = std::env::args().nth(1).unwrap();
    let m: serde_json::Value = serde_json::from_slice(&std::fs::read(format!("{dir}/manifest.json")).unwrap()).unwrap();
    let get = |k: &str| std::fs::read(format!("{dir}/{}", m["files"][k]["file"].as_str().unwrap())).unwrap();
    let t = std::time::Instant::now();
    let mut core = brewers_core::Core::new(&get("cards"), &get("tags")).unwrap();
    eprintln!("cards and tags {:?}", t.elapsed());
    core.co = Some(brewers_core::combos::Combos::new(&core.d, &get("combos")).unwrap());
    eprintln!("combos {:?}", t.elapsed());
    for line in std::io::stdin().lock().lines() {
        let line = line.unwrap();
        let (name, json) = line.split_once(' ').unwrap_or((&line, "null"));
        let t = std::time::Instant::now();
        let out = core.call(name, json);
        eprintln!("{name} {:?}", t.elapsed());
        println!("{out}");
    }
}
