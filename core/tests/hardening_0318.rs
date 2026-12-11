//! The 0.3.18 security pass: a locked group or tag stays locked through every command that edits what is in it, the
//! web page and plugin library commands are the person's alone, and a locked wall keeps its holes.
use serde_json::{json, Value};
use sketchcraft::policy::{permits, Caller, Workspace};
use sketchcraft::Engine;

fn run(e: &mut Engine, v: Value) -> Value {
    e.exec_json(&v.to_string())
}
fn ok(e: &mut Engine, v: Value) -> Value {
    let r = run(e, v.clone());
    assert_eq!(r["ok"], true, "{v} -> {r}");
    r
}

/// A 1 m box in a group named "Wall"; returns (engine, group, one of its faces, one of its edges).
fn boxed() -> (Engine, u64, u64, u64) {
    let mut e = Engine::new();
    ok(&mut e, json!({"cmd": "new"}));
    let g = ok(&mut e, json!({"cmd": "begin_group", "name": "Wall"}))["group"].as_u64().unwrap();
    let f = ok(&mut e, json!({"cmd": "rect", "from": [0, 0, 0], "to": [1, 1, 0]}))["face"].as_u64().unwrap();
    ok(&mut e, json!({"cmd": "pushpull", "face": f, "distance": 1}));
    ok(&mut e, json!({"cmd": "end_group"}));
    let face = *e.model.faces.iter().find(|(_, f)| f.group == Some(g as _)).unwrap().0 as u64;
    let edge = *e.model.edges.iter().find(|(_, x)| x.group == Some(g as _)).unwrap().0 as u64;
    (e, g, face, edge)
}

/// Every command that changes what is inside a group or component, aimed at it.
fn edits(g: u64, face: u64, edge: u64) -> Vec<Value> {
    vec![
        json!({"cmd": "pushpull", "face": face, "distance": 0.5}),
        json!({"cmd": "offset", "face": face, "distance": 0.1}),
        json!({"cmd": "reverse", "ids": [face]}),
        json!({"cmd": "paint", "ids": [face], "color": [1, 0, 0]}),
        json!({"cmd": "paint", "ids": [g], "color": [1, 0, 0]}),
        json!({"cmd": "soften", "ids": [edge], "soft": true}),
        json!({"cmd": "divide", "edge": edge, "count": 2}),
        json!({"cmd": "group", "ids": [g], "name": "Around"}),
        json!({"cmd": "edit", "id": g}),
        json!({"cmd": "move", "ids": [g], "by": [1, 0, 0]}),
        json!({"cmd": "delete", "ids": [g]}),
        // found by the 0.3.18 gate (R0318-E01): the whole model's resize, walls raised from it, its name
        json!({"cmd": "resize", "factor": 3}),
        json!({"cmd": "raise_walls", "group": g}),
        json!({"cmd": "rename", "id": g, "name": "x"}),
    ]
}

fn assert_all_refused(e: &mut Engine, list: Vec<Value>) {
    for c in list {
        let before = serde_json::to_string(&e.model).unwrap();
        let r = run(e, c.clone());
        assert_eq!(r["ok"], false, "{c} went through on locked geometry");
        assert!(r["error"].as_str().unwrap().contains("lock"), "{c}: {r}");
        assert_eq!(before, serde_json::to_string(&e.model).unwrap(), "{c} changed the model");
    }
}

#[test]
fn a_locked_group_refuses_every_edit() {
    let (mut e, g, face, edge) = boxed();
    ok(&mut e, json!({"cmd": "lock", "ids": [g], "locked": true}));
    assert_all_refused(&mut e, edits(g, face, edge));
    ok(&mut e, json!({"cmd": "lock", "ids": [g], "locked": false}));
    ok(&mut e, json!({"cmd": "pushpull", "face": face, "distance": 0.5}));
}

#[test]
fn a_locked_tag_refuses_every_edit() {
    let (mut e, g, face, edge) = boxed();
    ok(&mut e, json!({"cmd": "tag", "ids": [g], "tag": "T"}));
    ok(&mut e, json!({"cmd": "tag_lock", "tag": "T", "locked": true}));
    assert_all_refused(&mut e, edits(g, face, edge));
    ok(&mut e, json!({"cmd": "tag_lock", "tag": "T", "locked": false}));
    ok(&mut e, json!({"cmd": "edit", "id": g}));
    ok(&mut e, json!({"cmd": "pushpull", "face": face, "distance": 0.5}));
}

#[test]
fn a_locked_component_cannot_be_exploded_or_opened() {
    let (mut e, g, _, _) = boxed();
    let c = ok(&mut e, json!({"cmd": "make_component", "ids": [g], "name": "C"}));
    let inst = c["instance"].as_u64().or(c["id"].as_u64()).unwrap();
    ok(&mut e, json!({"cmd": "tag", "ids": [inst], "tag": "T"}));
    ok(&mut e, json!({"cmd": "tag_lock", "tag": "T", "locked": true}));
    assert_all_refused(&mut e, vec![json!({"cmd": "explode", "id": inst}), json!({"cmd": "edit", "id": inst}), json!({"cmd": "move", "ids": [inst], "by": [1, 0, 0]}), json!({"cmd": "make_unique", "id": inst}), json!({"cmd": "rename", "id": inst, "name": "x"}), json!({"cmd": "resize", "factor": 2})]);
    ok(&mut e, json!({"cmd": "tag_lock", "tag": "T", "locked": false}));
    ok(&mut e, json!({"cmd": "explode", "id": inst}));
}

#[test]
fn a_door_cannot_be_moved_out_of_a_locked_wall() {
    let mut e = Engine::new();
    let wall = ok(&mut e, json!({"cmd": "wall", "points": [[0, 0, 0], [8, 0, 0]]}))["group"].as_u64().unwrap();
    let face = *e.model.faces.iter().filter(|(_, f)| f.group == Some(wall as _)).map(|(id, _)| id).find(|id| e.model.normal(**id).y < -0.9).unwrap();
    let w = ok(&mut e, json!({"cmd": "opening", "kind": "window", "host": face, "at": [2, 0, 1.5], "width": 1.0, "height": 1.2, "sill": 0.9}))["instance"].as_u64().unwrap();
    ok(&mut e, json!({"cmd": "lock", "ids": [wall], "locked": true}));
    let before = serde_json::to_string(&e.model).unwrap();
    let r = run(&mut e, json!({"cmd": "move", "ids": [w], "by": [1.0, 0, 0]}));
    assert_eq!(r["ok"], false, "{r}");
    assert!(r["error"].as_str().unwrap().contains("locked"), "{r}");
    assert_eq!(before, serde_json::to_string(&e.model).unwrap());
    ok(&mut e, json!({"cmd": "lock", "ids": [wall], "locked": false}));
    ok(&mut e, json!({"cmd": "move", "ids": [w], "by": [1.0, 0, 0]}));
}

#[test]
fn the_page_and_library_commands_are_the_persons_alone() {
    let agent = Caller::Mcp(Workspace::anywhere());
    for c in ["export_web", "plugin_library", "plugin_library_install", "plugin_library_picture", "warehouse", "warehouse_get", "warehouse_picture", "install_plugin", "plugin_network"] {
        assert!(!permits(&Caller::Plugin, c) && !permits(&agent, c), "{c}");
        assert!(permits(&Caller::Ui, c), "{c}");
    }
}
