//! #1069: Make group with a loose line ending on one of the grouped corners, then delete the group (or Subtract with
//! it as the cutter). The line used to be left pointing at a point that was gone, and the file wouldn't open again.

use serde_json::{json, Value};
use sketchcraft::Engine;

fn run(e: &mut Engine, v: Value) -> Value {
    let r = e.exec_json(&v.to_string());
    assert_eq!(r["ok"], true, "{v} -> {r}");
    r
}

fn consistent(e: &Engine) {
    let broken = e.model.broken_refs(true);
    assert!(broken.is_empty(), "{broken:?}");
}

/// A face at the top level, a loose line from its corner (0,0,0) out to P = (3,0,0), and a box whose corner is P,
/// grouped from its faces only. Returns the box group.
fn setup(e: &mut Engine) -> u64 {
    run(e, json!({"cmd":"new"}));
    run(e, json!({"cmd":"rect","from":[-2,-2,0],"to":[0,0,0]}));
    run(e, json!({"cmd":"line","points":[[0,0,0],[3,0,0]]}));
    let before: Vec<u64> = e.model.faces.keys().map(|k| *k as u64).collect();
    let f = run(e, json!({"cmd":"rect","from":[3,0,0],"to":[4,1,0]}))["face"].clone();
    run(e, json!({"cmd":"pushpull","face":f,"distance":1,"toward":[0,0,1]}));
    let boxf: Vec<u64> = e.model.faces.keys().map(|k| *k as u64).filter(|k| !before.contains(k)).collect();
    let g = run(e, json!({"cmd":"group","ids":boxf,"name":"Box"}))["group"].as_u64().unwrap();
    consistent(e);
    g
}

#[test]
fn a_loose_line_keeps_its_own_corner_when_the_box_is_grouped() {
    let mut e = Engine::default();
    let g = setup(&mut e);
    // no top-level line ends on a point the group owns
    for ed in e.model.edges.values().filter(|ed| ed.group.is_none()) {
        for v in [ed.a, ed.b] {
            assert_eq!(e.model.vertices[&v].group, None, "a top-level line ends on a point of group {g}");
        }
    }
}

#[test]
fn deleting_the_group_leaves_a_consistent_model() {
    let mut e = Engine::default();
    let g = setup(&mut e);
    run(&mut e, json!({"cmd":"delete","ids":[g]}));
    consistent(&e);
    // the loose line is still there, whole
    assert!(e.model.edges.values().any(|ed| ed.group.is_none() && {
        let (a, b) = (e.model.p(ed.a), e.model.p(ed.b));
        (a.x - 3.0).abs() + (b.x - 3.0).abs() > 2.9 && a.y.abs() + b.y.abs() < 1e-9
    }));
}

#[test]
fn subtract_with_the_group_as_cutter_leaves_a_consistent_model() {
    let mut e = Engine::default();
    let cutter = setup(&mut e);
    let f = run(&mut e, json!({"cmd":"rect","from":[3.5,0.5,0.5],"to":[5,2,0.5]}))["face"].clone();
    run(&mut e, json!({"cmd":"pushpull","face":f,"distance":1,"toward":[0,0,1]}));
    let loose: Vec<u64> = e.model.faces.iter().filter(|(_, x)| x.group.is_none() && e.model.faces.len() > 0).map(|(k, _)| *k as u64).collect();
    // the second box: its faces only (the first face and the line stay top level)
    let target_faces: Vec<u64> = loose.into_iter().filter(|k| e.model.faces[&(*k as u32)].outer.iter().all(|v| e.model.p(*v).x > 3.4)).collect();
    let target = run(&mut e, json!({"cmd":"group","ids":target_faces,"name":"Holder"}))["group"].as_u64().unwrap();
    run(&mut e, json!({"cmd":"solid","op":"subtract","ids":[cutter, target]}));
    consistent(&e);
}

#[test]
fn a_file_with_a_dangling_loose_line_opens_without_it() {
    // the damaged file the report had: a loose line naming a point that is gone
    let mut e = Engine::default();
    setup(&mut e);
    let mut m = e.model.clone();
    let lone = m.edges.iter().find(|(_, ed)| ed.group.is_none() && m.faces.values().all(|f| !f.loops().flatten().any(|v| *v == ed.a && *v == ed.b))).map(|(k, _)| *k).unwrap();
    let gone = m.edges[&lone].b;
    m.vertices.remove(&gone);
    // keep only the breakage in the loose line: faces using that point would be a different damage
    m.faces.retain(|_, f| !f.loops().flatten().any(|v| *v == gone));
    m.edges.retain(|k, ed| *k == lone || (ed.a != gone && ed.b != gone));
    assert!(!m.broken_refs(false).is_empty());
    let dir = std::env::temp_dir().join(format!("sc-1069-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("damaged.sketchcraft");
    std::fs::write(&path, serde_json::to_string(&m).unwrap()).unwrap();
    let mut e2 = Engine::default();
    run(&mut e2, json!({"cmd":"open","path":path}));
    consistent(&e2);
    std::fs::remove_dir_all(&dir).ok();
}
