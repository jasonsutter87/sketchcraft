//! #558: a locked tag freezes what is on it (groups and components), the same way a locked group is frozen.
use serde_json::{json, Value};
use sketchcraft::{Engine, Model};

fn run(e: &mut Engine, v: Value) -> Value {
    e.exec_json(&v.to_string())
}
fn ok(e: &mut Engine, v: Value) -> Value {
    let r = run(e, v.clone());
    assert_eq!(r["ok"], true, "{v} -> {r}");
    r
}
fn bad(e: &mut Engine, v: Value, why: &str) {
    let r = run(e, v.clone());
    assert_eq!(r["ok"], false, "{v} -> {r}");
    assert!(r["error"].as_str().unwrap().contains(why), "{r}");
}

/// A 1 m box in a group named "Wall" on the tag "Walls"; returns the group.
fn tagged_box(e: &mut Engine) -> u64 {
    ok(e, json!({"cmd": "new"}));
    let g = ok(e, json!({"cmd": "begin_group", "name": "Wall"}))["group"].as_u64().unwrap();
    let f = ok(e, json!({"cmd": "rect", "from": [0, 0, 0], "to": [1, 1, 0]}))["face"].as_u64().unwrap();
    ok(e, json!({"cmd": "pushpull", "face": f, "distance": 1}));
    ok(e, json!({"cmd": "end_group"}));
    ok(e, json!({"cmd": "tag", "ids": [g], "tag": "Walls"}));
    g
}

#[test]
fn a_locked_tag_refuses_moving_and_deleting_what_is_on_it() {
    let mut e = Engine::new();
    let g = tagged_box(&mut e);
    ok(&mut e, json!({"cmd": "move", "ids": [g], "by": [1, 0, 0]}));
    ok(&mut e, json!({"cmd": "tag_lock", "tag": "Walls", "locked": true}));
    bad(&mut e, json!({"cmd": "move", "ids": [g], "by": [1, 0, 0]}), "locked");
    bad(&mut e, json!({"cmd": "delete", "ids": [g]}), "locked");
    // other tags are not affected
    ok(&mut e, json!({"cmd": "tag", "ids": [g], "tag": "Floors"}));
    ok(&mut e, json!({"cmd": "move", "ids": [g], "by": [1, 0, 0]}));
}

#[test]
fn unlocking_the_tag_frees_it_again() {
    let mut e = Engine::new();
    let g = tagged_box(&mut e);
    ok(&mut e, json!({"cmd": "tag_lock", "tag": "Walls", "locked": true}));
    ok(&mut e, json!({"cmd": "tag_lock", "tag": "Walls", "locked": false}));
    ok(&mut e, json!({"cmd": "move", "ids": [g], "by": [1, 0, 0]}));
    assert!(e.model.locked_tags.is_empty());
}

#[test]
fn the_lock_is_one_undo_step_and_follows_a_rename() {
    let mut e = Engine::new();
    let g = tagged_box(&mut e);
    ok(&mut e, json!({"cmd": "tag_lock", "tag": "Walls", "locked": true}));
    ok(&mut e, json!({"cmd": "undo"}));
    assert!(e.model.locked_tags.is_empty(), "one Undo takes the lock back");
    ok(&mut e, json!({"cmd": "redo"}));
    assert!(e.model.locked_tags.contains("Walls"));
    bad(&mut e, json!({"cmd": "move", "ids": [g], "by": [1, 0, 0]}), "locked");
    ok(&mut e, json!({"cmd": "rename_tag", "tag": "Walls", "to": "Partitions"}));
    bad(&mut e, json!({"cmd": "move", "ids": [g], "by": [1, 0, 0]}), "locked");
    assert!(e.model.locked_tags.contains("Partitions") && !e.model.locked_tags.contains("Walls"));
}

#[test]
fn the_lock_is_saved_and_a_model_without_one_saves_no_key() {
    let mut e = Engine::new();
    let g = tagged_box(&mut e);
    let plain: Value = serde_json::to_value(&e.model).unwrap();
    assert!(plain.get("locked_tags").is_none(), "no lock, no key (older builds still open it)");
    ok(&mut e, json!({"cmd": "tag_lock", "tag": "Walls", "locked": true}));
    let saved = serde_json::to_string(&e.model).unwrap();
    let back: Model = serde_json::from_str(&saved).unwrap();
    assert!(back.locked_tags.contains("Walls"));
    assert!(back.locked_by(Some(g as _)).is_some());
    // the format guard knows the key, so this build does not call its own file "newer"
    assert!(sketchcraft::format::KNOWN_KEYS.contains(&"locked_tags"));
}
