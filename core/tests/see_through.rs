//! See-through materials (#797): what is picked gets its own material, and the view is told how solid each triangle is.
use serde_json::{json, Value};
use sketchcraft::Engine;

fn ok(e: &mut Engine, v: Value) -> Value {
    let r = e.exec_json(&v.to_string());
    assert_eq!(r["ok"], true, "{v}: {r}");
    r
}

#[test]
fn only_what_is_picked_turns_see_through() {
    let mut e = Engine::new();
    let a = ok(&mut e, json!({"cmd": "rect", "from": [0, 0, 0], "to": [1, 1, 0]}))["face"].clone();
    let b = ok(&mut e, json!({"cmd": "rect", "from": [5, 0, 0], "to": [6, 1, 0]}))["face"].clone();
    ok(&mut e, json!({"cmd": "material", "name": "Oak", "color": [0.5, 0.4, 0.3]}));
    ok(&mut e, json!({"cmd": "paint", "ids": [a, b], "material": "Oak"}));
    let worn = |e: &Engine, f: &Value| e.model.faces[&serde_json::from_value(f.clone()).unwrap()].material.clone().unwrap();
    for (to, name, solid) in [(0.5, "Oak (50%)", 0.5), (0.25, "Oak (25%)", 0.25), (1.0, "Oak", 1.0)] {
        ok(&mut e, json!({"cmd": "finish", "ids": [a], "opacity": to}));
        assert_eq!((worn(&e, &a).as_str(), worn(&e, &b).as_str()), (name, "Oak"));
        assert_eq!(e.model.materials[name].solidity(), solid);
        assert_eq!(e.model.materials[name].color, [0.5, 0.4, 0.3]);
    }
    // a finish stays, and so does its name
    ok(&mut e, json!({"cmd": "finish", "ids": [a], "label": "Glass", "roughness": 0.02, "glass": true}));
    assert!(e.model.materials["Oak (Glass)"].solidity() < 0.5, "glass is clear without being told");
    ok(&mut e, json!({"cmd": "finish", "ids": [a], "opacity": 0.8}));
    assert_eq!(worn(&e, &a), "Oak (Glass, 80%)");
    assert_eq!(e.model.materials["Oak (Glass, 80%)"].glass, Some(true));
    // nothing on it yet; and it can't go away altogether
    let c = ok(&mut e, json!({"cmd": "rect", "from": [9, 0, 0], "to": [10, 1, 0]}))["face"].clone();
    ok(&mut e, json!({"cmd": "finish", "ids": [c], "opacity": -3}));
    assert_eq!((worn(&e, &c).as_str(), e.model.materials["Default (5%)"].opacity), ("Default (5%)", 0.05));
    ok(&mut e, json!({"cmd": "undo"}));
    assert!(e.model.faces[&serde_json::from_value(c).unwrap()].material.is_none());
}
