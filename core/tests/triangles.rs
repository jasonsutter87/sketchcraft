//! `triangles` (#547): the shown faces of picked groups and component placements as world-space triangles, for a
//! plugin that needs their shape (Cloth drape's colliders). A group's nested groups count; a placement's faces are
//! where it is placed; hidden faces and unpicked things don't; nothing changes.

use serde_json::{json, Value};
use sketchcraft::Engine;

fn ok(e: &mut Engine, v: Value) -> Value {
    let r = e.exec_json(&v.to_string());
    assert_eq!(r["ok"], true, "{v} -> {r}");
    r
}

/// a 1 m box from (x, y, 0), in its own group
fn cube(e: &mut Engine, name: &str, x: f64, y: f64) -> u64 {
    let g = ok(e, json!({"cmd": "begin_group", "name": name}))["group"].as_u64().unwrap();
    let f = ok(e, json!({"cmd": "rect", "from": [x, y, 0], "to": [x + 1.0, y + 1.0, 0]}))["face"].clone();
    ok(e, json!({"cmd": "pushpull", "face": f, "distance": 1}));
    ok(e, json!({"cmd": "end_group"}));
    g
}

fn tris(e: &mut Engine, ids: Vec<u64>) -> Vec<Vec<f64>> {
    let r = ok(e, json!({"cmd": "triangles", "ids": ids}));
    assert_eq!(r["truncated"], false);
    serde_json::from_value(r["triangles"].clone()).unwrap()
}

/// the bounds of some triangles: [min x, min y, min z, max x, max y, max z]
fn bounds(t: &[Vec<f64>]) -> [f64; 6] {
    let mut b = [f64::MAX, f64::MAX, f64::MAX, f64::MIN, f64::MIN, f64::MIN];
    for p in t.iter().flat_map(|t| t.chunks(3)) {
        for i in 0..3 {
            b[i] = b[i].min(p[i]);
            b[i + 3] = b[i + 3].max(p[i]);
        }
    }
    b
}

#[test]
fn a_group_with_a_group_inside_gives_both_and_nothing_else() {
    let mut e = Engine::new();
    let outer = ok(&mut e, json!({"cmd": "begin_group", "name": "Table"}))["group"].as_u64().unwrap();
    cube(&mut e, "Leg", 0.0, 0.0);
    ok(&mut e, json!({"cmd": "end_group"}));
    cube(&mut e, "Chair", 5.0, 0.0);
    let before = ok(&mut e, json!({"cmd": "info"}));
    let t = tris(&mut e, vec![outer]);
    // a cube: 6 squares, 2 triangles each
    assert_eq!(t.len(), 12);
    assert_eq!(bounds(&t), [0.0, 0.0, 0.0, 1.0, 1.0, 1.0]);
    // read only
    assert_eq!(ok(&mut e, json!({"cmd": "info"})), before);
    assert!(!sketchcraft::commands::Command::Triangles { ids: vec![] }.mutates());
}

#[test]
fn a_placement_gives_its_faces_where_it_is_placed() {
    let mut e = Engine::new();
    let g = cube(&mut e, "Box", 0.0, 0.0);
    let c = ok(&mut e, json!({"cmd": "make_component", "ids": [g], "name": "Box"}));
    let placed = ok(&mut e, json!({"cmd": "place", "component": c["component"], "at": [10, 0, 2]}))["instance"].as_u64().unwrap();
    let t = tris(&mut e, vec![placed]);
    assert_eq!(t.len(), 12);
    assert_eq!(bounds(&t), [10.0, 0.0, 2.0, 11.0, 1.0, 3.0]);
    // the first placement is its own
    assert_eq!(bounds(&tris(&mut e, vec![c["instance"].as_u64().unwrap()])), [0.0, 0.0, 0.0, 1.0, 1.0, 1.0]);
}

#[test]
fn hidden_and_unknown_give_nothing_and_too_many_ids_is_refused() {
    let mut e = Engine::new();
    let g = cube(&mut e, "Box", 0.0, 0.0);
    ok(&mut e, json!({"cmd": "hide", "ids": [g]}));
    assert!(tris(&mut e, vec![g]).is_empty());
    assert!(tris(&mut e, vec![99_999]).is_empty());
    let r = e.exec_json(&json!({"cmd": "triangles", "ids": (1..=1001).collect::<Vec<u64>>()}).to_string());
    assert_eq!(r["ok"], false);
}

#[test]
fn its_points_are_kept_to_a_micrometre() {
    // found by the 0.3.18 gate (R0318-E04): one call answered 30 MB
    let mut e = Engine::new();
    let g = ok(&mut e, json!({"cmd": "begin_group", "name": "Ball"}))["group"].as_u64().unwrap();
    let c = ok(&mut e, json!({"cmd": "circle", "center": [0.1234567891, 0, 0], "radius": 1.0, "segments": 7}));
    let f = c["face"].clone();
    ok(&mut e, json!({"cmd": "pushpull", "face": f, "distance": 1.0}));
    ok(&mut e, json!({"cmd": "end_group"}));
    for t in tris(&mut e, vec![g]) {
        for v in t {
            assert!(((v * 1e6).round() / 1e6 - v).abs() < 1e-12, "{v} carries more than micrometres");
        }
    }
}
