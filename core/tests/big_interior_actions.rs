//! #559: on a big interior (rooms in groups, furniture in groups in them, components all over, tags), the actions the tester
//! found slow cost what they change: Edit and Close of a group are no undo steps and copy nothing, and a tag turned off, a
//! group taken apart and an undo of either are sent to the page as what changed, not as the whole model again. The model is
//! made from code (`bigfix::interior_sized`); the budgets are loose (a slow build machine passes), the ratios are what count.

use serde_json::{json, Value};
use sketchcraft::live::Live;
use sketchcraft::Engine;
use std::time::Instant;

/// rooms and boxes per part of the test's interior: about 5,000 faces, 25 groups, 180 components placed 2,000 times
const ROOMS: usize = 2;
const BOXES: usize = 30;
/// Edit and Close together may cost at most this share of one command that changes the model (which copies it for Undo)
const MOVE_ONLY_SHARE: f64 = 0.25;
/// a delta of a tag may be at most this share of the whole scene's bytes
const DELTA_SHARE: usize = 3;

fn run(live: &mut Live, cmd: Value) -> Value {
    let r = live.exec(&cmd);
    assert_eq!(r["ok"], true, "{cmd} -> {r}");
    r
}

fn interior() -> Live {
    let mut e = Engine::new();
    e.model = sketchcraft::bigfix::interior_sized(1, ROOMS, BOXES);
    Live::memory(e)
}

fn srev(buf: &[u8]) -> u64 {
    let hlen = u32::from_le_bytes(buf[4..8].try_into().unwrap()) as usize;
    let h: Value = serde_json::from_slice(&buf[8..8 + hlen]).unwrap();
    h["scene"]["srev"].as_u64().unwrap()
}

fn is_delta(buf: &[u8]) -> bool {
    let hlen = u32::from_le_bytes(buf[4..8].try_into().unwrap()) as usize;
    let h: Value = serde_json::from_slice(&buf[8..8 + hlen]).unwrap();
    h["scene"].get("delta").is_some()
}

#[test]
fn edit_and_close_are_no_undo_steps_and_copy_nothing() {
    let mut live = interior();
    let group = *live.engine.model.groups.keys().next().unwrap();
    let depth = live.engine.undo_depth();
    // the cost of a command that does change the model, for scale
    let t = Instant::now();
    run(&mut live, json!({"cmd": "rect", "from": [200, 200, 0], "to": [201, 201, 0]}));
    let change = t.elapsed();
    assert_eq!(live.engine.undo_depth(), depth + 1);
    let t = Instant::now();
    run(&mut live, json!({"cmd": "edit", "id": group}));
    run(&mut live, json!({"cmd": "close"}));
    let moved = t.elapsed();
    assert_eq!(live.engine.undo_depth(), depth + 1, "going into a group and out is no step to undo");
    assert!(moved.as_secs_f64() < change.as_secs_f64() * MOVE_ONLY_SHARE, "edit and close took {moved:?}, a change took {change:?}");
    // the first Undo takes back the rect, not the visit to the group
    let before = live.engine.model.faces.len();
    run(&mut live, json!({"cmd": "undo"}));
    assert_eq!(live.engine.model.faces.len(), before - 1);
    // and a visit does not end the steps that can be redone
    run(&mut live, json!({"cmd": "edit", "id": group}));
    run(&mut live, json!({"cmd": "redo"}));
    assert_eq!(live.engine.model.faces.len(), before);
}

#[test]
fn a_tag_turned_off_or_a_group_taken_apart_is_sent_as_what_changed() {
    let mut live = interior();
    let whole = live.scene_binary_since(None);
    let mut seq = srev(&whole);
    let group = *live.engine.model.groups.keys().next().unwrap();
    for (what, cmd) in [
        ("a tag turned off", json!({"cmd": "tag_visible", "tag": "Walls", "visible": false})),
        ("a tag turned on", json!({"cmd": "tag_visible", "tag": "Walls", "visible": true})),
        ("a group taken apart", json!({"cmd": "ungroup", "id": group})),
        ("its undo", json!({"cmd": "undo"})),
    ] {
        run(&mut live, cmd);
        let b = live.scene_binary_since(Some(seq));
        assert!(is_delta(&b), "{what} is sent as a delta");
        assert!(b.len() * DELTA_SHARE < whole.len(), "{what}: {} bytes against {} for the whole scene", b.len(), whole.len());
        seq = srev(&b);
    }
}
