//! Big models stay inside the time limit: joining a drawing's line pieces is near-linear and stops at the limit, and moving
//! or deleting doors and windows doesn't go over the whole model for each one.
use serde_json::{json, Value};
use sketchcraft::live::Live;
use sketchcraft::policy::{Caller, Workspace};
use sketchcraft::Engine;
use sketchcraft::clock::Instant;
use sketchcraft::deadline;
use sketchcraft::draft::ir::{PathPrim, Pen, Prim, Seg, BLACK};
use sketchcraft::draft::join::{join_lines, JOIN_GAP_MM, JOIN_OFFSET_MM};
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::time::Duration;

fn piece(a: [f64; 2], b: [f64; 2], pen: &Pen) -> Prim {
    Prim::Path(PathPrim { segs: vec![Seg::M(a), Seg::L(b)], pen: Some(pen.clone()), fill: None, prov: None })
}

fn ends(p: &Prim) -> ([f64; 2], [f64; 2]) {
    let Prim::Path(PathPrim { segs, .. }) = p else { panic!("not a path") };
    let (Seg::M(a), Seg::L(b)) = (segs[0], segs[1]) else { panic!("not a line") };
    (a, b)
}

/// One line split in `n` pieces that overlap a little, so they join back into the whole.
fn split_line(a: [f64; 2], b: [f64; 2], n: usize, pen: &Pen) -> Vec<Prim> {
    let at = |t: f64| [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    (0..n).map(|k| piece(at(k as f64 / n as f64), at(((k + 1) as f64 / n as f64 + 0.01).min(1.0)), pen)).collect()
}

#[test]
fn many_lines_each_in_pieces_join_to_one_line_each() {
    let pen = Pen::new(0.25, BLACK);
    let mut items = Vec::new();
    let mut whole = Vec::new();
    // a few thousand lines across a 60 m drawing: horizontal, vertical, diagonal, and just off the axes
    for k in 0..3000 {
        let off = k as f64 * 7.0;
        let (a, b) = match k % 4 {
            0 => ([0.0, off], [50_000.0, off]),
            1 => ([off, 0.0], [off, 50_000.0]),
            2 => ([off, 0.0], [off + 20_000.0, 20_000.0]),
            _ => ([0.0, off], [50_000.0, off + 25.0]),
        };
        items.extend(split_line(a, b, 5, &pen));
        whole.push((a, b));
    }
    let out = join_lines(&items, JOIN_OFFSET_MM, JOIN_GAP_MM);
    assert_eq!(out.len(), whole.len());
    for (a, b) in whole {
        assert!(out.iter().any(|p| ends(p) == (a, b)), "the line {a:?} to {b:?} came out whole");
    }
}

#[test]
fn lines_on_different_pens_or_apart_stay_apart() {
    let (thin, thick) = (Pen::new(0.1, BLACK), Pen::new(0.5, BLACK));
    let items = vec![
        piece([0.0, 0.0], [100.0, 0.0], &thin),
        piece([100.0, 0.0], [200.0, 0.0], &thick),
        piece([300.0, 0.0], [400.0, 0.0], &thin),
        piece([0.0, 5.0], [400.0, 5.0], &thin),
    ];
    assert_eq!(join_lines(&items, JOIN_OFFSET_MM, JOIN_GAP_MM).len(), 4);
}

/// How long joining many parallel lines may take: comparing each with all the others takes longer than this.
const JOIN_LIMIT: Duration = Duration::from_secs(4);

#[test]
fn fifty_thousand_parallel_lines_are_joined_within_the_limit() {
    let pen = Pen::new(0.1, BLACK);
    let items: Vec<Prim> = (0..50_000).map(|k| piece([k as f64, 0.0], [k as f64, 1.0], &pen)).collect();
    deadline::adopt(Some(Instant::now() + JOIN_LIMIT));
    let r = catch_unwind(AssertUnwindSafe(|| join_lines(&items, JOIN_OFFSET_MM, JOIN_GAP_MM)));
    let late = deadline::over();
    deadline::adopt(None);
    assert!(!late, "the join took longer than its limit");
    assert_eq!(r.expect("the join ran past its limit").len(), 50_000);
}

#[test]
fn joining_stops_at_the_time_limit() {
    let pen = Pen::new(0.1, BLACK);
    let items: Vec<Prim> = (0..2000).map(|k| piece([k as f64, 0.0], [k as f64, 1.0], &pen)).collect();
    // a limit that has already passed: the first poll unwinds
    deadline::adopt(Some(Instant::now()));
    let r = catch_unwind(AssertUnwindSafe(|| join_lines(&items, JOIN_OFFSET_MM, JOIN_GAP_MM)));
    deadline::adopt(None);
    assert!(r.is_err_and(|p| deadline::is_exceeded(&*p)), "the join ran past its limit");
}

// ---- doors and windows in a big model --------------------------------------------------------------------------------

const WINDOWS: usize = 40;
/// What deleting them in the big model may take: the whole-model scans it used to make per window took longer than this.
const DELETE_LIMIT: Duration = Duration::from_secs(4);
/// The pieces round the ring and the tube: 256 x 128 faces each, three of them (98,304 faces) far from the wall.
const RING_PIECES: u32 = 256;
const TUBE_PIECES: u32 = 128;
const RINGS: usize = 3;

fn agent() -> Caller {
    Caller::Mcp(Workspace::anywhere())
}

fn ok(live: &mut Live, cmd: Value) -> Value {
    let r = live.exec_as(&Caller::Ui, &cmd);
    assert_eq!(r["ok"], true, "{cmd} -> {r}");
    r
}

/// A long wall with `WINDOWS` windows in it, and then (so placing the windows stays cheap) a lot of geometry elsewhere.
fn wall_with_windows_and_a_big_model() -> (Live, Vec<u64>) {
    let mut live = Live::memory(Engine::new());
    let group = ok(&mut live, json!({"cmd": "begin_group", "name": "Wall"}))["group"].as_u64().unwrap();
    let face = ok(&mut live, json!({"cmd": "rect", "from": [0, 0, 0], "to": [120, 0.2, 0]}))["face"].as_u64().unwrap();
    ok(&mut live, json!({"cmd": "pushpull", "face": face, "distance": 2.7, "toward": [0, 0, 1]}));
    ok(&mut live, json!({"cmd": "end_group"}));
    let front = *live.engine.model.faces.iter().find(|(&k, f)| f.group == Some(group as u32) && live.engine.model.normal(k).y < -0.99).unwrap().0;
    let windows = (0..WINDOWS)
        .map(|k| {
            let at = [1.5 + 2.4 * k as f64, 0.0, 1.5];
            ok(&mut live, json!({"cmd": "opening", "kind": "window", "host": front, "at": at, "width": 1.0, "height": 1.2, "sill": 0.9}))["instance"].as_u64().unwrap()
        })
        .collect();
    for k in 0..RINGS {
        ok(&mut live, json!({"cmd": "torus", "center": [10.0 + 20.0 * k as f64, 30, 0], "major": 5.0, "minor": 1.0, "segments": RING_PIECES, "tube_segments": TUBE_PIECES}));
    }
    assert!(live.engine.model.faces.len() > (RINGS as u32 * RING_PIECES * TUBE_PIECES) as usize);
    (live, windows)
}

/// What a person would see of the wall: how many faces it has.
fn wall_faces(live: &Live) -> usize {
    live.engine.model.faces.values().filter(|f| f.group.is_some_and(|g| live.engine.model.groups[&g].name == "Wall")).count()
}

#[test]
fn deleting_windows_in_a_big_model_fills_their_holes_within_an_agents_limit() {
    let (mut live, windows) = wall_with_windows_and_a_big_model();
    let with_holes = wall_faces(&live);
    deadline::set_limits_for_tests(Some(DELETE_LIMIT), None);
    let r = live.exec_as(&agent(), &json!({"cmd": "delete", "ids": windows}));
    deadline::set_limits_for_tests(None, None);
    assert_eq!(r["ok"], true, "{r}");
    assert!(wall_faces(&live) < with_holes, "the holes are filled");
    assert_eq!(wall_faces(&live), 6, "and the wall is the plain box again");
}

#[test]
fn a_command_over_its_limit_is_stopped_and_the_wall_is_left_as_it_was() {
    let (mut live, windows) = wall_with_windows_and_a_big_model();
    let before = wall_faces(&live);
    deadline::set_limits_for_tests(Some(Duration::from_millis(1)), None);
    let r = live.exec_as(&agent(), &json!({"cmd": "delete", "ids": windows}));
    deadline::set_limits_for_tests(None, None);
    assert_eq!(r["ok"], false, "{r}");
    assert_eq!(wall_faces(&live), before, "nothing was changed");
    assert_eq!(live.engine.model.instances.len(), WINDOWS, "the windows are still there");
}
