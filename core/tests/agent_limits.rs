//! What an agent asked from the AI panel may change: only what is pinned, no deleting without a yes, and every answer can
//! be taken back on its own.

use serde_json::{json, Value};
use sketchcraft::agentscope::{ids, undo_recorded, Limits};
use sketchcraft::live::Live;
use sketchcraft::mcp::{handle_limited_call, Limited};
use sketchcraft::policy::{Caller, Workspace};
use std::path::PathBuf;

struct Room {
    live: Live,
    dir: PathBuf,
}

impl Drop for Room {
    fn drop(&mut self) {
        std::fs::remove_dir_all(&self.dir).ok();
    }
}

fn ok(live: &mut Live, v: Value) -> Value {
    let r = live.exec(&v);
    assert_eq!(r["ok"], true, "{v} -> {r}");
    r
}

/// A box in a group of its own.
fn block(live: &mut Live, name: &str, x: f64) -> u64 {
    let g = ok(live, json!({"cmd": "begin_group", "name": name}))["group"].as_u64().unwrap();
    let f = ok(live, json!({"cmd": "rect", "from": [x, 0, 0], "to": [x + 1.0, 1, 0]}))["face"].clone();
    ok(live, json!({"cmd": "pushpull", "face": f, "distance": 1}));
    ok(live, json!({"cmd": "end_group"}));
    g
}

fn room(name: &str) -> (Room, u64, u64) {
    let dir = std::env::temp_dir().join(format!("sc-limits-{name}-{}", std::process::id()));
    std::fs::remove_dir_all(&dir).ok();
    std::fs::create_dir_all(&dir).unwrap();
    let mut live = Live::open(dir.join("live.sketchcraft"));
    let car = block(&mut live, "Car", 0.0);
    let drive = block(&mut live, "Drive", 5.0);
    live.hold_calls();
    (Room { live, dir }, car, drive)
}

fn limits(live: &Live, only: &[u64], ask: bool, record: Option<PathBuf>) -> Limited {
    Limited::new(Limits { only: only.iter().map(|i| *i as _).collect(), ask_deletes: ask, record }, &live.engine.model)
}

/// (refused, the reply's text)
fn run(r: &mut Room, l: &Limited, cmds: Value) -> (bool, String) {
    let who = Caller::Mcp(Workspace::at(&r.dir));
    let v = handle_limited_call(&mut r.live, &who, &json!({"name": "sketchcraft_run", "arguments": {"commands": cmds}}), l);
    (v["isError"] == true, v["content"][0]["text"].as_str().unwrap().to_string())
}

fn things(text: &str) -> Vec<(String, String)> {
    let v: Value = serde_json::from_str(text.lines().next().unwrap()).unwrap_or_else(|_| panic!("no refusal line in {text}"));
    v["things"].as_array().unwrap().iter().map(|t| (t["kind"].as_str().unwrap().into(), t["name"].as_str().unwrap().into())).collect()
}

fn same(a: &str, b: &str) -> (String, String) {
    (a.into(), b.into())
}

fn model(r: &Room) -> Value {
    let mut v = serde_json::to_value(&r.live.engine.model).unwrap();
    v.as_object_mut().unwrap().remove("next_id");
    v
}

#[test]
fn a_pinned_object_can_be_changed_and_added_to() {
    let (mut r, car, _) = room("inside");
    let l = limits(&r.live, &[car], true, None);
    let (bad, text) = run(&mut r, &l, json!([
        {"cmd": "scale", "ids": [car], "center": [0, 0, 0], "factor": [2, 1, 1]},
        {"cmd": "material", "name": "Dark green", "color": [0.1, 0.3, 0.2]},
        {"cmd": "paint", "ids": [car], "material": "Dark green"},
        {"cmd": "edit", "id": car},
        {"cmd": "begin_group", "name": "Crate"},
        {"cmd": "rect", "from": [0.2, 0.2, 1], "to": [0.6, 0.6, 1], "as": "c"},
        {"cmd": "end_group"},
        {"cmd": "close"}
    ]));
    assert!(!bad, "{text}");
    assert!(r.live.engine.model.groups.values().any(|g| g.name == "Crate" && g.parent == Some(car as _)));
}

#[test]
fn anything_else_is_put_back_and_named() {
    let (mut r, car, drive) = room("outside");
    ok(&mut r.live, json!({"cmd": "material", "name": "Brick", "color": [0.6, 0.2, 0.2]}));
    let l = limits(&r.live, &[car], true, None);
    let was = model(&r);
    let tries: [(Value, Vec<(String, String)>); 6] = [
        (json!([{"cmd": "scale", "ids": [car], "center": [0, 0, 0], "factor": 2}, {"cmd": "move", "ids": [drive], "by": [1, 0, 0]}]), vec![same("object", "Drive")]),
        (json!([{"cmd": "delete", "ids": [drive]}]), vec![same("object", "Drive")]),
        (json!([{"cmd": "rect", "from": [9, 9, 0], "to": [10, 10, 0]}]), vec![same("loose", "")]),
        (json!([{"cmd": "begin_group", "name": "Shed"}, {"cmd": "rect", "from": [9, 9, 0], "to": [10, 10, 0]}, {"cmd": "end_group"}]), vec![same("object", "Shed")]),
        (json!([{"cmd": "material", "name": "Brick", "color": [0, 0, 1]}]), vec![same("material", "Brick")]),
        (json!([{"cmd": "units", "units": "ft"}]), vec![same("setting", "units")]),
    ];
    for (cmds, want) in tries {
        let (bad, text) = run(&mut r, &l, cmds.clone());
        assert!(bad, "{cmds} was let through: {text}");
        assert_eq!(things(&text), want, "{cmds}");
        assert_eq!(model(&r), was, "{cmds} left something behind");
    }
    // the file never held any of it
    let file = Live::open(r.dir.join("live.sketchcraft"));
    assert_eq!(file.engine.model.groups.len(), 2);
}

#[test]
fn copies_of_a_component_do_not_change_with_the_pinned_one() {
    let (mut r, car, _) = room("copies");
    let first = ok(&mut r.live, json!({"cmd": "make_component", "ids": [car], "name": "Chair"}));
    let inst = first["instance"].as_u64().unwrap();
    ok(&mut r.live, json!({"cmd": "place", "component": first["component"], "at": [0, 5, 0]}));
    let l = limits(&r.live, &[inst], true, None);
    let grow = json!([{"cmd": "edit", "id": inst}, {"cmd": "rect", "from": [0.1, 0.1, 2], "to": [0.5, 0.5, 2]}, {"cmd": "close"}]);
    let (bad, text) = run(&mut r, &l, grow.clone());
    assert!(bad && things(&text) == vec![same("copies", "Chair")], "{text}");
    let (bad, text) = run(&mut r, &l, json!([{"cmd": "make_unique", "id": inst}]));
    assert!(!bad, "{text}");
    let (bad, text) = run(&mut r, &l, grow);
    assert!(!bad, "{text}");
}

#[test]
fn deleting_what_was_there_needs_a_yes_and_its_own_work_does_not() {
    let (mut r, _, drive) = room("deletes");
    let l = limits(&r.live, &[], true, None);
    let (bad, text) = run(&mut r, &l, json!([{"cmd": "delete", "ids": [drive]}]));
    assert!(bad && things(&text) == vec![same("object", "Drive")], "{text}");
    assert!(text.lines().next().unwrap().contains("\"delete\""));
    let (bad, text) = run(&mut r, &l, json!([{"cmd": "new"}]));
    assert!(bad && things(&text).len() == 2, "{text}");
    // moving, grouping and what it made itself are its own business
    let (bad, text) = run(&mut r, &l, json!([{"cmd": "begin_group", "name": "Birch"}, {"cmd": "rect", "from": [9, 9, 0], "to": [10, 10, 0]}, {"cmd": "end_group"}, {"cmd": "group", "ids": [drive], "name": "Yard"}]));
    assert!(!bad, "{text}");
    let birch = *r.live.engine.model.groups.iter().find(|(_, g)| g.name == "Birch").unwrap().0;
    let (bad, text) = run(&mut r, &l, json!([{"cmd": "delete", "ids": [birch]}]));
    assert!(!bad, "{text}");
    // pinned is not a yes to deleting it, inside another group too (it has to be opened first there)
    let l = limits(&r.live, &[drive], true, None);
    let yard = *r.live.engine.model.groups.iter().find(|(_, g)| g.name == "Yard").unwrap().0;
    let inside = json!([{"cmd": "edit", "id": yard}, {"cmd": "delete", "ids": [drive]}, {"cmd": "close"}]);
    let (bad, text) = run(&mut r, &l, inside.clone());
    assert!(bad && things(&text).len() == 1 && text.lines().next().unwrap().contains("\"delete\""), "{text}");
    assert!(r.live.engine.model.groups.contains_key(&(drive as _)));
    // with the yes
    let l = limits(&r.live, &[], false, None);
    let (bad, text) = run(&mut r, &l, inside);
    assert!(!bad && !r.live.engine.model.groups.contains_key(&(drive as _)), "{text}");
}

#[test]
fn an_answer_is_taken_back_and_the_persons_work_since_stays() {
    let (mut r, car, drive) = room("undo");
    let was = model(&r);
    let record = r.dir.join("record.jsonl");
    std::fs::write(&record, "").unwrap();
    let l = limits(&r.live, &[car], true, Some(record.clone()));
    for f in [2, 3] {
        let (bad, text) = run(&mut r, &l, json!([{"cmd": "scale", "ids": [car], "center": [0, 0, 0], "factor": f}, {"cmd": "rename", "id": car, "name": format!("Car {f}")}]));
        assert!(!bad, "{text}");
    }
    let lines = std::fs::read_to_string(&record).unwrap();
    assert_eq!(lines.lines().count(), 2);
    let (m, kept) = undo_recorded(&r.live.engine.model, &lines).unwrap();
    assert!(kept.is_empty(), "{kept:?}");
    let mut now = serde_json::to_value(&m).unwrap();
    now.as_object_mut().unwrap().remove("next_id");
    assert_eq!(now["groups"], was["groups"]);
    for (id, v) in was["vertices"].as_object().unwrap() {
        for k in 0..3 {
            let at = |v: &Value| v[k].as_f64().or_else(|| v["p"][k].as_f64()).or_else(|| v["pos"][k].as_f64());
            assert!((at(v).unwrap() - at(&now["vertices"][id]).unwrap()).abs() < 1e-9, "point {id}");
        }
    }
    // the person moved the drive and renamed the car meanwhile: the drive stays moved, and the name is theirs
    ok(&mut r.live, json!({"cmd": "rename", "id": drive, "name": "Path"}));
    ok(&mut r.live, json!({"cmd": "rename", "id": car, "name": "Mine"}));
    let (m, kept) = undo_recorded(&r.live.engine.model, &lines).unwrap();
    assert_eq!(m.groups[&(drive as _)].name, "Path");
    assert_eq!(m.groups[&(car as _)].name, "Mine");
    assert!(!kept.is_empty());
}

#[test]
fn a_bad_pin_is_never_no_pin() {
    assert_eq!(ids("12, 15"), Some(vec![12, 15]));
    for s in ["", "12,", "car", "12;15", "-3"] {
        assert_eq!(ids(s), None, "{s:?}");
    }
}
