//! #34: after an edit the viewport can be sent what changed (a delta) instead of the whole scene. The two must meet at
//! the same picture: this applies each delta the way the page does (the ops on the lists) and compares the result with
//! the scene a fresh engine makes of the same model, triangle by triangle and segment by segment.

use serde_json::{json, Value};
use sketchcraft::live::Live;
use std::collections::BTreeMap;

fn column(buf: &[u8], base: usize, a: &Value) -> Vec<f64> {
    let (at, n) = (base + a["offset"].as_u64().unwrap() as usize, a["length"].as_u64().unwrap() as usize);
    let size = match a["type"].as_str().unwrap() {
        "f64" => 8,
        "f32" | "u32" | "i32" => 4,
        "u16" => 2,
        _ => 1,
    };
    (0..n)
        .map(|i| {
            let c = &buf[at + i * size..at + (i + 1) * size];
            match a["type"].as_str().unwrap() {
                "f64" => f64::from_le_bytes(c.try_into().unwrap()),
                "f32" => f32::from_le_bytes(c.try_into().unwrap()) as f64,
                "u32" => u32::from_le_bytes(c.try_into().unwrap()) as f64,
                "i32" => i32::from_le_bytes(c.try_into().unwrap()) as f64,
                "u16" => u16::from_le_bytes(c.try_into().unwrap()) as f64,
                _ => c[0] as f64,
            }
        })
        .collect()
}

struct Read {
    scene: Value,
    cols: BTreeMap<String, Vec<f64>>,
}

fn read(buf: &[u8]) -> Read {
    assert_eq!(&buf[..4], b"SCN1");
    let hlen = u32::from_le_bytes(buf[4..8].try_into().unwrap()) as usize;
    let head: Value = serde_json::from_slice(&buf[8..8 + hlen]).unwrap();
    let base = (8 + hlen).div_ceil(8) * 8;
    let cols = head["arrays"].as_array().unwrap().iter().map(|a| (a["name"].as_str().unwrap().to_string(), column(buf, base, a))).collect();
    Read { scene: head["scene"].clone(), cols }
}

/// the page's `spliceList`, plainly: one op at a time
fn splice(list: &mut Vec<f64>, stride: usize, ops: &[Value], add: &[f64]) {
    let mut k = 0;
    for op in ops {
        let (at, rem, ins) = (op[0].as_u64().unwrap() as usize, op[1].as_u64().unwrap() as usize, op[2].as_u64().unwrap() as usize);
        assert!(at + rem <= list.len() / stride, "op {op} fits");
        list.splice(at * stride..(at + rem) * stride, add[k * stride..(k + ins) * stride].iter().copied());
        k += ins;
    }
    assert_eq!(k * stride, add.len(), "every inserted entry is used");
}

#[derive(Clone)]
struct Held {
    seq: u64,
    lists: BTreeMap<String, Vec<f64>>,
    faces: Vec<u64>,
    textures: Vec<String>,
}

fn textures(r: &Read) -> Vec<String> {
    r.scene["textures"].as_array().unwrap().iter().map(|t| t.as_str().unwrap().to_string()).collect()
}

const TRI: [(&str, usize); 6] = [("positions", 9), ("colors", 3), ("backColors", 3), ("pbr", 2), ("triFace", 1), ("triTex", 1)];

fn whole(r: &Read) -> Held {
    let mut lists = BTreeMap::new();
    for n in ["positions", "colors", "backColors", "pbr", "triFace", "triTex", "edges", "edgeIds", "softEdges", "uvs", "triUv", "solid", "ghostEdges"] {
        lists.insert(n.to_string(), r.cols[n].clone());
    }
    Held { seq: r.scene["srev"].as_u64().unwrap(), lists, faces: r.cols["faces:id"].iter().map(|x| *x as u64).collect(), textures: textures(r) }
}

fn follow(h: &mut Held, r: &Read) {
    let d = &r.scene["delta"];
    assert_eq!(d["base"].as_u64().unwrap(), h.seq, "the delta follows the scene held");
    for (n, stride) in TRI {
        splice(h.lists.get_mut(n).unwrap(), stride, d["tris"].as_array().unwrap(), &r.cols[n]);
    }
    // these only follow a scene that has them; the hidden things' lines come whole, when they changed
    for (n, stride) in [("uvs", 6), ("triUv", 1), ("solid", 1)] {
        assert_eq!(r.cols.contains_key(n), !h.lists[n].is_empty(), "{n} comes when the scene has it");
        if let Some(add) = r.cols.get(n) {
            splice(h.lists.get_mut(n).unwrap(), stride, d["tris"].as_array().unwrap(), add);
        }
    }
    if let Some(g) = r.cols.get("ghostEdges") {
        h.lists.insert("ghostEdges".into(), g.clone());
    }
    h.textures = textures(r);
    splice(h.lists.get_mut("edges").unwrap(), 6, d["edges"].as_array().unwrap(), &r.cols["edges"]);
    splice(h.lists.get_mut("edgeIds").unwrap(), 1, d["edges"].as_array().unwrap(), &r.cols["edgeIds"]);
    splice(h.lists.get_mut("softEdges").unwrap(), 6, d["soft"].as_array().unwrap(), &r.cols["softEdges"]);
    let gone: Vec<u64> = d["removeFaces"].as_array().unwrap().iter().map(|x| x.as_u64().unwrap()).collect();
    h.faces.retain(|f| !gone.contains(f));
    h.faces.extend(r.cols["faces:id"].iter().map(|x| *x as u64));
    h.faces.sort();
    h.seq = r.scene["srev"].as_u64().unwrap();
}

/// the triangles as sorted rows: owner, then the 9 numbers (and the colours), so the order of chunks doesn't matter
fn triangles(h: &Held) -> Vec<Vec<i64>> {
    let l = &h.lists;
    let mut rows: Vec<Vec<i64>> = (0..l["triFace"].len())
        .map(|t| {
            let mut row = vec![l["triFace"][t] as i64];
            row.extend(l["positions"][t * 9..t * 9 + 9].iter().map(|x| (x * 1e4).round() as i64));
            row.extend(l["colors"][t * 3..t * 3 + 3].iter().map(|x| (x * 1e3).round() as i64));
            row.extend(l["backColors"][t * 3..t * 3 + 3].iter().map(|x| (x * 1e3).round() as i64));
            row.extend(l["pbr"][t * 2..t * 2 + 2].iter().map(|x| (x * 1e2).round() as i64));
            // the picture by its name (the numbers may differ), and where it sits
            let tex = l["triTex"][t] as i64;
            row.push(if tex < 0 { -1 } else { h.textures[tex as usize].bytes().fold(7, |a: i64, b| a.wrapping_mul(31).wrapping_add(b as i64)) });
            // (a list that is not there says: solid, and no coordinates of its own)
            row.push(l["solid"].get(t).map_or(100, |x| (x * 100.0).round() as i64));
            let own = l["triUv"].get(t).map_or(0, |x| *x as i64);
            row.push(own);
            if tex >= 0 || own > 0 {
                row.extend(l["uvs"][t * 6..t * 6 + 6].iter().map(|x| (x * 1e3).round() as i64));
            }
            row
        })
        .collect();
    rows.sort();
    rows
}

fn segments(h: &Held, list: &str, ids: Option<&str>) -> Vec<Vec<i64>> {
    let l = &h.lists;
    let mut rows: Vec<Vec<i64>> = (0..l[list].len() / 6)
        .map(|s| {
            let mut row: Vec<i64> = ids.map(|i| vec![l[i][s] as i64]).unwrap_or_default();
            row.extend(l[list][s * 6..s * 6 + 6].iter().map(|x| (x * 1e4).round() as i64));
            row
        })
        .collect();
    rows.sort();
    rows
}

/// A fresh engine on a copy of the model: the whole scene it makes.
fn fresh(live: &Live) -> Held {
    let mut e = sketchcraft::Engine::new();
    e.model = live.engine.model.clone();
    whole(&read(&Live::memory(e).scene_binary()))
}

fn same(h: &Held, live: &Live, what: &str) {
    let f = fresh(live);
    assert_eq!(triangles(h), triangles(&f), "{what}: triangles");
    assert_eq!(segments(h, "edges", Some("edgeIds")), segments(&f, "edges", Some("edgeIds")), "{what}: edges");
    assert_eq!(segments(h, "softEdges", None), segments(&f, "softEdges", None), "{what}: soft edges");
    assert_eq!(segments(h, "ghostEdges", None), segments(&f, "ghostEdges", None), "{what}: hidden lines");
    assert_eq!(h.faces, f.faces, "{what}: faces");
}

fn run(live: &mut Live, cmd: Value) -> Value {
    let r = live.exec(&cmd);
    assert_eq!(r["ok"], true, "{cmd} -> {r}");
    r
}

/// the step the held scene takes to the live one: Some(delta) or None for a whole scene
fn step(h: &mut Held, live: &Live) -> bool {
    let r = read(&live.scene_binary_since(Some(h.seq)));
    if r.scene.get("delta").is_some() {
        follow(h, &r);
        true
    } else {
        *h = whole(&r);
        false
    }
}

fn model() -> Live {
    let mut e = sketchcraft::Engine::new();
    e.model = sketchcraft::bigfix::by_name("nested-small", 1).unwrap();
    let mut live = Live::memory(e);
    // a few loose faces of the model's own, in two blocks of ids
    run(&mut live, json!({"cmd": "rect", "from": [-5, -5, 0], "to": [-3, -2, 0]}));
    run(&mut live, json!({"cmd": "rect", "from": [-9, -5, 0], "to": [-7, -2, 0]}));
    live
}

#[test]
fn a_delta_ends_at_the_same_scene_as_the_whole() {
    let mut live = model();
    let mut h = whole(&read(&live.scene_binary_since(None)));
    same(&h, &live, "the whole scene");
    let some_instance = *live.engine.model.instances.keys().nth(3).unwrap();

    // a placement moved: the same size, in place
    run(&mut live, json!({"cmd": "move", "ids": [some_instance], "by": [1.0, 2.0, 0.5]}));
    let (tris, edges) = (h.lists["triFace"].len(), h.lists["edges"].len());
    assert!(step(&mut h, &live), "a move is sent as a delta");
    assert_eq!((h.lists["triFace"].len(), h.lists["edges"].len()), (tris, edges));
    same(&h, &live, "after a move");

    // a new shape of the model's own: more triangles, at the end
    run(&mut live, json!({"cmd": "rect", "from": [20, 20, 0], "to": [22, 23, 0]}));
    assert!(step(&mut h, &live), "a new face is sent as a delta");
    assert!(h.lists["triFace"].len() > tris);
    same(&h, &live, "after a rect");

    // a vertex of an old face moved: its faces and edges come again
    let vertex = *live.engine.model.vertices.keys().next().unwrap();
    let _ = vertex;
    let face = *live.engine.model.faces.keys().next().unwrap();
    run(&mut live, json!({"cmd": "move", "ids": [face], "by": [0.0, 0.0, 1.0]}));
    assert!(step(&mut h, &live), "moving a face is sent as a delta");
    same(&h, &live, "after moving a face");

    // delete a placement: fewer triangles, the rest closes up
    let gone = *live.engine.model.instances.keys().nth(5).unwrap();
    run(&mut live, json!({"cmd": "delete", "ids": [gone]}));
    assert!(step(&mut h, &live), "a delete is sent as a delta");
    same(&h, &live, "after a delete");

    // undo, twice
    run(&mut live, json!({"cmd": "undo"}));
    assert!(step(&mut h, &live), "an undo is sent as a delta");
    same(&h, &live, "after undo");
    run(&mut live, json!({"cmd": "undo"}));
    assert!(step(&mut h, &live));
    same(&h, &live, "after a second undo");
    run(&mut live, json!({"cmd": "redo"}));
    assert!(step(&mut h, &live));
    same(&h, &live, "after redo");
}

#[test]
fn a_delta_is_small() {
    let mut live = model();
    let whole_bytes = live.scene_binary_since(None);
    let seq = read(&whole_bytes).scene["srev"].as_u64().unwrap();
    let inst = *live.engine.model.instances.keys().next().unwrap();
    run(&mut live, json!({"cmd": "move", "ids": [inst], "by": [1.0, 0.0, 0.0]}));
    let d = live.scene_binary_since(Some(seq));
    assert!(read(&d).scene.get("delta").is_some());
    assert!(d.len() * 4 < whole_bytes.len(), "{} bytes against {}", d.len(), whole_bytes.len());
}

#[test]
fn what_a_delta_cannot_carry_is_sent_whole() {
    let mut live = model();
    let mut h = whole(&read(&live.scene_binary_since(None)));
    // a stale number, or none, is the whole scene
    assert!(read(&live.scene_binary_since(Some(h.seq + 7))).scene.get("delta").is_none());
    let mut h2 = whole(&read(&live.scene_binary_since(None)));
    let inst = *live.engine.model.instances.keys().next().unwrap();
    run(&mut live, json!({"cmd": "move", "ids": [inst], "by": [0.0, 1.0, 0.0]}));
    assert!(step(&mut h2, &live), "a scene that can be followed is followed");
    same(&h2, &live, "after the move");
    // a placement given a tag draws as it did (the tag is shown): a delta
    run(&mut live, json!({"cmd": "tag", "ids": [inst], "tag": "Furniture"}));
    assert!(step(&mut h2, &live), "a tag on a placement is a delta");
    same(&h2, &live, "after a tag");
    let _ = &mut h;
}

/// rooms (groups) with a loose face each, a tag on two of them, and a placed component in a room: what a tag turned off or a
/// group taken apart redraws
fn rooms() -> (Live, Vec<u64>) {
    let mut live = model();
    let mut groups = vec![];
    for k in 0..4 {
        let g = run(&mut live, json!({"cmd": "begin_group", "name": format!("Room {k}")}))["group"].as_u64().unwrap();
        let x = 40.0 + 10.0 * k as f64;
        run(&mut live, json!({"cmd": "rect", "from": [x, 0, 0], "to": [x + 4.0, 3, 0]}));
        run(&mut live, json!({"cmd": "rect", "from": [x, 0, 0], "to": [x, 3, 2]}));
        run(&mut live, json!({"cmd": "end_group"}));
        groups.push(g);
    }
    run(&mut live, json!({"cmd": "close"}));
    run(&mut live, json!({"cmd": "tag", "ids": [groups[1], groups[3]], "tag": "Walls"}));
    let inst = *live.engine.model.instances.keys().next().unwrap();
    run(&mut live, json!({"cmd": "tag", "ids": [inst], "tag": "Walls"}));
    (live, groups)
}

#[test]
fn a_tag_turned_off_or_on_is_a_delta_that_ends_at_the_whole_scene() {
    let (mut live, _) = rooms();
    let mut h = whole(&read(&live.scene_binary_since(None)));
    let all = h.lists["triFace"].len();
    run(&mut live, json!({"cmd": "tag_visible", "tag": "Walls", "visible": false}));
    assert!(step(&mut h, &live), "a tag turned off is sent as a delta");
    assert!(h.lists["triFace"].len() < all, "what is on the tag is gone from the lists");
    same(&h, &live, "after the tag went off");
    run(&mut live, json!({"cmd": "tag_visible", "tag": "Walls", "visible": true}));
    assert!(step(&mut h, &live), "a tag turned on is sent as a delta");
    assert_eq!(h.lists["triFace"].len(), all);
    same(&h, &live, "after the tag came back");
    // and Undo of a change made while it was off
    run(&mut live, json!({"cmd": "tag_visible", "tag": "Walls", "visible": false}));
    assert!(step(&mut h, &live));
    run(&mut live, json!({"cmd": "rect", "from": [90, 0, 0], "to": [92, 2, 0]}));
    assert!(step(&mut h, &live));
    run(&mut live, json!({"cmd": "undo"}));
    assert!(step(&mut h, &live));
    run(&mut live, json!({"cmd": "undo"}));
    assert!(step(&mut h, &live), "undo of a tag turned off is a delta");
    assert_eq!(h.lists["triFace"].len(), all);
    same(&h, &live, "after undo of the tag");
}

#[test]
fn a_group_hidden_moved_or_taken_apart_is_a_delta_that_ends_at_the_whole_scene() {
    let (mut live, groups) = rooms();
    let mut h = whole(&read(&live.scene_binary_since(None)));
    // a group taken apart (Explode on a group): its faces are the model's own now
    run(&mut live, json!({"cmd": "ungroup", "id": groups[0]}));
    assert!(step(&mut h, &live), "a group taken apart is sent as a delta");
    same(&h, &live, "after ungroup");
    run(&mut live, json!({"cmd": "undo"}));
    assert!(step(&mut h, &live), "undo of it is a delta");
    same(&h, &live, "after undo of the ungroup");
    // a component taken apart
    let inst = *live.engine.model.instances.keys().nth(2).unwrap();
    run(&mut live, json!({"cmd": "explode", "id": inst}));
    assert!(step(&mut h, &live), "a component taken apart is sent as a delta");
    same(&h, &live, "after explode");
    // a tagged group moved into an untagged one, and out again: shown or hidden with the one around it
    run(&mut live, json!({"cmd": "tag_visible", "tag": "Walls", "visible": false}));
    assert!(step(&mut h, &live));
    run(&mut live, json!({"cmd": "set_parent", "ids": [groups[1]], "parent": groups[2]}));
    assert!(step(&mut h, &live), "a group put into another is a delta");
    same(&h, &live, "after set_parent");
}

/// A door or window that takes its hole with it (#608) changes many faces at once: each step is a delta that ends at
/// the same scene as the whole one.
#[test]
fn a_window_moved_copied_and_deleted_is_a_delta_that_ends_at_the_whole_scene() {
    let mut live = Live::memory(sketchcraft::Engine::new());
    run(&mut live, json!({"cmd": "begin_group", "name": "Wall"}));
    let f = run(&mut live, json!({"cmd": "rect", "from": [0, 0, 0], "to": [6, 0.2, 0]}))["face"].as_u64().unwrap();
    run(&mut live, json!({"cmd": "pushpull", "face": f, "distance": 2.7, "toward": [0, 0, 1]}));
    run(&mut live, json!({"cmd": "end_group"}));
    let front = run(&mut live, json!({"cmd": "pick", "at": [3, 0, 1.35], "facing": [0, -1, 0]}))["face"].as_u64().unwrap();
    let window = run(&mut live, json!({"cmd": "opening", "kind": "window", "host": front, "at": [2, 0, 1.5], "width": 1, "height": 1.2, "sill": 0.9}))["instance"].as_u64().unwrap();
    let mut h = whole(&read(&live.scene_binary_since(None)));
    same(&h, &live, "the wall with its window");
    let mut copy = 0;
    // each step is one or more commands between two looks at the scene (the page can ask after several)
    for (what, cmds) in [
        ("moved along", vec![json!({"cmd": "move", "ids": [window], "by": [1.5, 0, 0]})]),
        ("undone", vec![json!({"cmd": "undo"})]),
        ("copied", vec![json!({"cmd": "duplicate", "ids": [window], "by": [2.5, 0, 0]})]),
        ("the copy deleted", vec![json!({"cmd": "delete", "ids": ["copy"]})]),
        ("moved off the wall", vec![json!({"cmd": "move", "ids": [window], "by": [0, -1, 0]})]),
        ("undone and deleted before the next look", vec![json!({"cmd": "undo"}), json!({"cmd": "delete", "ids": [window]})]),
        ("undone last", vec![json!({"cmd": "undo"})]),
    ] {
        for mut cmd in cmds {
            if cmd["ids"] == json!(["copy"]) {
                cmd["ids"] = json!([copy]);
            }
            let r = run(&mut live, cmd);
            if what == "copied" {
                copy = r["ids"][0].as_u64().unwrap();
            }
        }
        step(&mut h, &live);
        same(&h, &live, what);
    }
}

#[test]
fn saved_views_reuse_the_drawing_but_keep_history_and_visibility() {
    let mut live = model();
    let first = read(&live.scene_binary());
    let mut seq = first.scene["srev"].as_u64();
    for x in [2, 4] {
        run(&mut live, json!({"cmd":"save_view","name":"Garden","eye":[x,1,2],"target":[0,0,0]}));
        let saved = read(&live.scene_binary_since(seq));
        assert_eq!(saved.scene["same"], true);
        assert_eq!(saved.scene["views"][0]["eye"][0].as_f64(), Some(x as f64));
        assert_eq!(saved.scene["views"].as_array().unwrap().len(), 1);
        seq = saved.scene["srev"].as_u64();
    }
    let rev = live.engine.revision();
    let depth = live.engine.undo_depth();
    let reply = run(&mut live, json!({"cmd":"show_view","name":"Garden"}));
    assert_eq!(reply["unchanged"], true);
    assert_eq!(live.engine.revision(), rev);
    assert_eq!(live.engine.undo_depth(), depth);
    let shown = read(&live.scene_binary_since(seq));
    assert_eq!(shown.scene["same"], true);
    assert!(shown.scene.get("views").is_none());
    run(&mut live, json!({"cmd":"delete_view","name":"Garden"}));
    let deleted = read(&live.scene_binary_since(shown.scene["srev"].as_u64()));
    assert_eq!(deleted.scene["views"], json!([]));
    run(&mut live, json!({"cmd":"undo"}));
    assert_eq!(live.engine.model.views.len(), 1);

    let id = *live.engine.model.faces.keys().next().unwrap();
    live.engine.model.faces.get_mut(&id).unwrap().hidden = true;
    let hidden = read(&live.scene_binary());
    run(&mut live, json!({"cmd":"show_view","name":"Garden"}));
    assert!(!live.engine.model.faces[&id].hidden);
    assert_ne!(read(&live.scene_binary_since(hidden.scene["srev"].as_u64())).scene["same"], true);
}

/// #978: a model with something hidden in it (most SketchUp files) was sent whole after every edit.
#[test]
fn edits_beside_hidden_things_are_deltas_that_end_at_the_whole_scene() {
    let mut live = model();
    let mut h = whole(&read(&live.scene_binary_since(None)));
    let inst = *live.engine.model.instances.keys().next().unwrap();
    let face = *live.engine.model.faces.keys().next().unwrap();
    let ghosts = |h: &Held| h.lists["ghostEdges"].len() / 6;
    let mut go = |live: &mut Live, h: &mut Held, cmd: Value, what: &str| {
        run(live, cmd);
        assert!(step(h, live), "{what} is a delta");
        same(h, live, what);
    };
    go(&mut live, &mut h, json!({"cmd": "hide", "ids": [inst]}), "hiding a placement");
    let one = ghosts(&h);
    assert!(one > 0);
    go(&mut live, &mut h, json!({"cmd": "hide", "ids": [face]}), "hiding a face");
    assert!(ghosts(&h) >= one);
    // a line on its own: the hidden lines are not worked out, or sent, again
    run(&mut live, json!({"cmd": "line", "points": [[20, 0, 3], [21, 0, 3]]}));
    let r = read(&live.scene_binary_since(Some(h.seq)));
    assert!(r.scene.get("delta").is_some() && !r.cols.contains_key("ghostEdges"), "a line leaves the hidden lines alone");
    follow(&mut h, &r);
    same(&h, &live, "a line");
    // a rectangle in a group, hidden; then a line drawn right over one side: it shows, so that side is no ghost any more
    go(&mut live, &mut h, json!({"cmd": "rect", "from": [40, 0, 0], "to": [41, 1, 0]}), "a rectangle to hide");
    let rect = *live.engine.model.faces.keys().last().unwrap();
    go(&mut live, &mut h, json!({"cmd": "group", "ids": [rect]}), "grouping it");
    let group = *live.engine.model.groups.keys().last().unwrap();
    go(&mut live, &mut h, json!({"cmd": "hide", "ids": [group]}), "hiding the group");
    let before = ghosts(&h);
    go(&mut live, &mut h, json!({"cmd": "line", "points": [[40, 0, 0], [41, 0, 0]]}), "a line over a hidden one");
    assert_eq!(ghosts(&h), before - 1);
    go(&mut live, &mut h, json!({"cmd": "rect", "from": [30, 0, 0], "to": [31, 1, 0]}), "a rectangle");
    go(&mut live, &mut h, json!({"cmd": "move", "ids": [inst], "by": [0.0, 1.0, 0.0]}), "moving what is hidden");
    go(&mut live, &mut h, json!({"cmd": "undo"}), "undo");
    go(&mut live, &mut h, json!({"cmd": "unhide", "ids": [inst]}), "showing the placement");
    go(&mut live, &mut h, json!({"cmd": "unhide", "ids": [face]}), "showing the face");
    go(&mut live, &mut h, json!({"cmd": "unhide", "ids": [group]}), "showing the group");
    assert_eq!(ghosts(&h), 0);
}

/// #978: so was one with a picture on any face
#[test]
fn edits_of_a_model_with_pictures_are_deltas_that_end_at_the_whole_scene() {
    const PIXEL: &str = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    let mut live = model();
    let faces: Vec<u32> = live.engine.model.faces.keys().copied().collect();
    let inst = *live.engine.model.instances.keys().next().unwrap();
    run(&mut live, json!({"cmd": "texture", "name": "Brick", "data": PIXEL, "width": 1.2, "height": 0.6}));
    run(&mut live, json!({"cmd": "texture", "name": "Tile", "data": PIXEL, "width": 0.3, "height": 0.3}));
    let mut h = whole(&read(&live.scene_binary_since(None)));
    // the first picture: the scene held has no texture coordinates to put it beside
    run(&mut live, json!({"cmd": "paint", "ids": [faces[0]], "material": "Brick"}));
    assert!(!step(&mut h, &live), "the first picture is sent whole");
    same(&h, &live, "the first picture");
    let mut go = |cmd: Value, what: &str| {
        run(&mut live, cmd);
        assert!(step(&mut h, &live), "{what} is a delta");
        same(&h, &live, what);
    };
    go(json!({"cmd": "line", "points": [[20, 0, 3], [21, 0, 3]]}), "a line");
    go(json!({"cmd": "paint", "ids": [faces[1]], "material": "Tile"}), "a picture the scene had not named");
    go(json!({"cmd": "move", "ids": [faces[0]], "by": [0.0, 0.0, 0.7]}), "moving a face with a picture");
    go(json!({"cmd": "move", "ids": [inst], "by": [0.0, 1.0, 0.0]}), "moving a placement");
    go(json!({"cmd": "hide", "ids": [faces[1]]}), "hiding a face with a picture");
    go(json!({"cmd": "rect", "from": [30, 0, 0], "to": [31, 1, 0]}), "a rectangle");
    go(json!({"cmd": "delete", "ids": [faces[0]]}), "deleting a face with a picture");
    go(json!({"cmd": "undo"}), "undo");
}

/// #978: a SketchUp file has faces that keep their own texture placement, and usually some glass
#[test]
fn edits_beside_see_through_and_unwrapped_faces_are_deltas_that_end_at_the_whole_scene() {
    let mut live = model();
    let faces: Vec<u32> = live.engine.model.faces.keys().copied().collect();
    let mut h = whole(&read(&live.scene_binary_since(None)));
    run(&mut live, json!({"cmd": "material", "name": "Glass", "color": [0.7, 0.8, 0.9]}));
    run(&mut live, json!({"cmd": "paint", "ids": [faces[0]], "material": "Glass"}));
    assert!(!h.lists["triFace"].is_empty() && !step(&mut h, &live), "the first see-through face is sent whole");
    assert!(!h.lists["solid"].is_empty(), "glass is see-through");
    let f = &live.engine.model.faces[&faces[1]];
    let uv: Vec<[f64; 2]> = f.outer.iter().enumerate().map(|(i, _)| [i as f64 * 0.25, 0.5]).collect();
    run(&mut live, json!({"cmd": "uv_set", "uv": {faces[1].to_string(): uv}}));
    assert!(!step(&mut h, &live), "the first unwrapped face is sent whole");
    assert!(h.lists["triUv"].contains(&1.0));
    same(&h, &live, "glass and an unwrapped face");
    let mut go = |cmd: Value, what: &str| {
        run(&mut live, cmd);
        assert!(step(&mut h, &live), "{what} is a delta");
        same(&h, &live, what);
    };
    go(json!({"cmd": "line", "points": [[20, 0, 3], [21, 0, 3]]}), "a line");
    go(json!({"cmd": "rect", "from": [30, 0, 0], "to": [31, 1, 0]}), "a rectangle");
    go(json!({"cmd": "move", "ids": [faces[0]], "by": [0.0, 0.0, 0.7]}), "moving the glass");
    go(json!({"cmd": "delete", "ids": [faces[1]]}), "deleting the unwrapped face");
    go(json!({"cmd": "undo"}), "undo");
}
