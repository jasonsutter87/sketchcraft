//! The Ring / Torus primitive (#358): a closed solid group, whole or partial, that SubD can smooth.

use serde_json::{json, Value};
use sketchcraft::Engine;
use std::f64::consts::PI;

fn run(e: &mut Engine, v: Value) -> Value {
    e.exec_json(&v.to_string())
}

fn ok(e: &mut Engine, v: Value) -> Value {
    let r = run(e, v.clone());
    assert_eq!(r["ok"], true, "{v} -> {r}");
    r
}

fn group(r: &Value) -> u64 {
    r["group"].as_u64().unwrap()
}

fn volume(e: &mut Engine, g: u64) -> f64 {
    let r = ok(e, json!({"cmd": "volume", "id": g}));
    assert_eq!(r["solid"], true, "{r}");
    r["volume"].as_f64().unwrap()
}

fn closed(e: &mut Engine, g: u64) -> bool {
    ok(e, json!({"cmd": "check_solid", "ids": [g]}))["solid"] == true
}

#[test]
fn a_whole_ring_is_a_closed_solid_group_with_the_right_volume() {
    let mut e = Engine::new();
    let r = ok(&mut e, json!({"cmd": "torus", "center": [0, 0, 0], "major": 1.0, "minor": 0.25, "segments": 96, "tube_segments": 48}));
    assert_eq!(r["solid"], true);
    assert_eq!(r["faces"], 96 * 48);
    let g = group(&r);
    assert!(closed(&mut e, g));
    // a torus holds 2 pi^2 R r^2; a polygonal one a little less
    let exact = 2.0 * PI * PI * 1.0 * 0.25 * 0.25;
    let v = volume(&mut e, g);
    assert!(v < exact && v > exact * 0.99, "{v} vs {exact}");
}

#[test]
fn defaults_make_a_ring_and_undo_takes_it_back_in_one_step() {
    let mut e = Engine::new();
    let r = ok(&mut e, json!({"cmd": "torus", "center": [2, 3, 0], "major": 0.5, "minor": 0.1}));
    assert_eq!(r["faces"], 32 * 16);
    assert!(closed(&mut e, group(&r)));
    ok(&mut e, json!({"cmd": "undo"}));
    assert!(e.model.faces.is_empty());
}

#[test]
fn a_partial_ring_is_shut_with_end_caps() {
    let mut e = Engine::new();
    let r = ok(&mut e, json!({"cmd": "torus", "center": [0, 0, 0], "major": 1.0, "minor": 0.2, "segments": 48, "tube_segments": 24, "sweep": 180}));
    // 48 steps of 24 quads, and a cap at each end
    assert_eq!(r["faces"], 48 * 24 + 2);
    let g = group(&r);
    assert!(closed(&mut e, g));
    let half = PI * PI * 1.0 * 0.2 * 0.2;
    let v = volume(&mut e, g);
    assert!(v < half && v > half * 0.98, "{v} vs {half}");
}

#[test]
fn the_ring_turns_about_the_normal() {
    let mut e = Engine::new();
    let r = ok(&mut e, json!({"cmd": "torus", "center": [0, 0, 0], "normal": [1, 0, 0], "major": 1.0, "minor": 0.2}));
    let xs: Vec<f64> = e.model.vertices.values().map(|v| v.p.x).collect();
    // lying in the y-z plane: the tube is the only thing off it
    assert!(xs.iter().all(|x| x.abs() <= 0.2 + 1e-9));
    assert!(closed(&mut e, group(&r)));
}

#[test]
fn a_ring_can_be_smoothed_with_subd() {
    let mut e = Engine::new();
    let g = group(&ok(&mut e, json!({"cmd": "torus", "center": [0, 0, 0], "major": 1.0, "minor": 0.25, "segments": 16, "tube_segments": 8})));
    let before = e.model.faces.len();
    let r = ok(&mut e, json!({"cmd": "subdivide", "id": g, "levels": 1}));
    let s = group(&r);
    assert!(e.model.faces.len() > before);
    assert!(closed(&mut e, s));
    // smoothing pulls the corners in, so it holds a little less than the cage
    assert!(volume(&mut e, s) > 0.0);
}

#[test]
fn a_partial_ring_can_be_smoothed_too() {
    let mut e = Engine::new();
    let g = group(&ok(&mut e, json!({"cmd": "torus", "center": [0, 0, 0], "major": 1.0, "minor": 0.25, "segments": 12, "tube_segments": 8, "sweep": 270})));
    let s = group(&ok(&mut e, json!({"cmd": "subdivide", "id": g, "levels": 1})));
    assert!(closed(&mut e, s));
}

#[test]
fn bad_input_is_refused_with_nothing_made() {
    let mut e = Engine::new();
    let bad = |e: &mut Engine, extra: Value| {
        let mut c = json!({"cmd": "torus", "center": [0, 0, 0], "major": 1.0, "minor": 0.25});
        for (k, v) in extra.as_object().unwrap() {
            c[k] = v.clone();
        }
        let r = run(e, c.clone());
        assert_eq!(r["ok"], false, "{c} -> {r}");
        assert!(e.model.faces.is_empty(), "{c} left faces behind");
    };
    bad(&mut e, json!({"major": 0.0}));
    bad(&mut e, json!({"major": -1.0}));
    bad(&mut e, json!({"minor": 0.0}));
    bad(&mut e, json!({"minor": 1.0}));
    bad(&mut e, json!({"minor": 2.0}));
    bad(&mut e, json!({"segments": 2}));
    bad(&mut e, json!({"segments": 257}));
    bad(&mut e, json!({"tube_segments": 2}));
    bad(&mut e, json!({"tube_segments": 129}));
    bad(&mut e, json!({"sweep": 0}));
    bad(&mut e, json!({"sweep": -90}));
    bad(&mut e, json!({"sweep": 361}));
    // a sliver of a sweep puts every piece on the same spot
    bad(&mut e, json!({"sweep": 1e-9}));
    bad(&mut e, json!({"sweep": 0.009}));
    bad(&mut e, json!({"normal": [0, 0, 0]}));
    bad(&mut e, json!({"center": [1e12, 0, 0]}));
}

#[test]
fn the_least_sweep_makes_a_ring() {
    let mut e = Engine::new();
    ok(&mut e, json!({"cmd": "torus", "center": [0, 0, 0], "major": 1.0, "minor": 0.25, "segments": 4, "tube_segments": 4, "sweep": sketchcraft::shapes::TORUS_MIN_SWEEP}));
    assert!(!e.model.faces.is_empty());
}

#[test]
fn the_edges_of_a_ring_are_soft_so_it_shades_smooth() {
    let mut e = Engine::new();
    ok(&mut e, json!({"cmd": "torus", "center": [0, 0, 0], "major": 1.0, "minor": 0.25, "segments": 48, "tube_segments": 24}));
    let soft = e.model.edges.values().filter(|x| x.soft).count();
    assert!(soft * 2 > e.model.edges.len(), "{soft} of {}", e.model.edges.len());
}
