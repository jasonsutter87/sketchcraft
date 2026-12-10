//! Per-action timing on a big model (#559): for each action the engine's command, the scene the viewport would be sent
//! next (as a delta from the scene it holds) and the bytes of it. Driven by hand or from `tools/bench/big-models.mjs`.
//!
//!   cargo run --release -p sketchcraft-core --example big_actions -- interior-220k
//!   cargo run --release -p sketchcraft-core --example big_actions -- --skp FILE.skp   (a private file, measured only)

use serde_json::{json, Value};
use sketchcraft::live::Live;
use sketchcraft::Engine;
use std::time::Instant;

fn ms(t: Instant) -> f64 {
    (t.elapsed().as_secs_f64() * 10_000.0).round() / 10.0
}

/// the `srev` of a scene's bytes
fn srev(buf: &[u8]) -> u64 {
    let hlen = u32::from_le_bytes(buf[4..8].try_into().unwrap()) as usize;
    let h: Value = serde_json::from_slice(&buf[8..8 + hlen]).unwrap();
    h["scene"]["srev"].as_u64().unwrap()
}

/// One action: the command, then the scene after it, each timed. Returns the new scene number.
fn step(live: &mut Live, seq: u64, label: &str, cmd: Value, out: &mut Vec<Value>) -> u64 {
    let t = Instant::now();
    let r = live.exec(&cmd);
    let cmd_ms = ms(t);
    let t = Instant::now();
    let buf = live.scene_binary_since(Some(seq));
    let scene_ms = ms(t);
    out.push(json!({"action": label, "ok": r["ok"], "error": r["error"], "command_ms": cmd_ms, "scene_ms": scene_ms, "scene_bytes": buf.len()}));
    srev(&buf)
}

fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let skp = args.iter().position(|a| a == "--skp").and_then(|i| args.get(i + 1).cloned());
    let mut e = Engine::new();
    let t = Instant::now();
    match &skp {
        Some(p) => {
            let r = e.exec_json(&json!({"cmd": "import_skp", "path": p, "top_level": true}).to_string());
            assert_eq!(r["ok"], true, "{r}");
        }
        None => e.model = sketchcraft::bigfix::by_name(args.first().map(String::as_str).unwrap_or("interior-220k"), 1).expect("no such model"),
    }
    let load_ms = ms(t);
    let mut live = Live::memory(e);
    let t = Instant::now();
    let first = live.scene_binary_since(None);
    let first_ms = ms(t);
    let mut seq = srev(&first);
    let m = &live.engine.model;
    let mut counts: std::collections::HashMap<u32, usize> = Default::default();
    for f in m.faces.values() {
        if let Some(g) = f.group {
            *counts.entry(g).or_default() += 1;
        }
    }
    let mut by_size: Vec<(u32, usize)> = m.groups.keys().map(|g| (*g, counts.get(g).copied().unwrap_or(0))).collect();
    by_size.sort_by_key(|(_, n)| std::cmp::Reverse(*n));
    let summary = json!({"load_ms": load_ms, "first_scene_ms": first_ms, "first_scene_bytes": first.len(), "faces": m.faces.len(), "groups": m.groups.len(), "definitions": m.definitions.len(), "instances": m.instances.len(), "tags": m.tags.len()});
    let (big, small) = (by_size.first().map(|g| g.0), by_size.iter().rev().find(|g| g.1 > 0).map(|g| g.0));
    let tag = m.groups.values().filter_map(|g| g.tag.clone()).next().or_else(|| m.tags.keys().next().cloned());
    let mut out = vec![];
    if let Some(g) = small {
        seq = step(&mut live, seq, "edit small group", json!({"cmd": "edit", "id": g}), &mut out);
        seq = step(&mut live, seq, "close", json!({"cmd": "close"}), &mut out);
    }
    if let Some(g) = big {
        seq = step(&mut live, seq, "edit biggest group", json!({"cmd": "edit", "id": g}), &mut out);
        seq = step(&mut live, seq, "draw a rect in the open group", json!({"cmd": "rect", "from": [0, 0, 0], "to": [1, 1, 0]}), &mut out);
        seq = step(&mut live, seq, "undo", json!({"cmd": "undo"}), &mut out);
        seq = step(&mut live, seq, "close", json!({"cmd": "close"}), &mut out);
    }
    seq = step(&mut live, seq, "draw a rect at top level", json!({"cmd": "rect", "from": [50, 50, 0], "to": [51, 51, 0]}), &mut out);
    seq = step(&mut live, seq, "undo", json!({"cmd": "undo"}), &mut out);
    seq = step(&mut live, seq, "redo", json!({"cmd": "redo"}), &mut out);
    seq = step(&mut live, seq, "undo", json!({"cmd": "undo"}), &mut out);
    if let Some(t) = tag {
        seq = step(&mut live, seq, "tag off", json!({"cmd": "tag_visible", "tag": t, "visible": false}), &mut out);
        seq = step(&mut live, seq, "tag on", json!({"cmd": "tag_visible", "tag": t, "visible": true}), &mut out);
    }
    if let Some(i) = live.engine.model.instances.keys().next().copied() {
        seq = step(&mut live, seq, "explode a component", json!({"cmd": "explode", "id": i}), &mut out);
        seq = step(&mut live, seq, "undo", json!({"cmd": "undo"}), &mut out);
    }
    if let Some(g) = big {
        seq = step(&mut live, seq, "ungroup (explode) biggest group", json!({"cmd": "ungroup", "id": g}), &mut out);
        step(&mut live, seq, "undo", json!({"cmd": "undo"}), &mut out);
    }
    println!("{}", json!({"model": summary, "actions": out}));
}
