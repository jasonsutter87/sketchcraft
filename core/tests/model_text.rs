//! `model_text` (Build with friends): the model as the text a saved file holds, for a builder who joins late. It is
//! the person's own command: a plugin or an agent is refused. `open` with that text gives the same model back.
use serde_json::{json, Value};
use sketchcraft::policy::{Caller, Workspace};
use sketchcraft::Engine;

fn run(e: &mut Engine, v: Value) -> Value {
    e.exec_json(&v.to_string())
}

#[test]
fn model_text_round_trips_through_open() {
    let mut a = Engine::new();
    assert_eq!(run(&mut a, json!({"cmd": "rect", "from": [0, 0, 0], "to": [2, 3, 0]}))["ok"], true);
    let before = run(&mut a, json!({"cmd": "info"}));
    let text = run(&mut a, json!({"cmd": "model_text"}));
    assert_eq!(text["ok"], true);
    let mut b = Engine::new();
    assert_eq!(run(&mut b, json!({"cmd": "open", "data": text["data"]}))["ok"], true);
    let after = run(&mut b, json!({"cmd": "info"}));
    assert_eq!(before["faces"], after["faces"]);
    assert_eq!(before["edges"], after["edges"]);
}

#[test]
fn a_plugin_or_an_agent_cannot_ask_for_the_model_text() {
    let mut e = Engine::new();
    let cmd = json!({"cmd": "model_text"}).to_string();
    assert_eq!(e.exec_json_as(&Caller::Plugin, &cmd)["ok"], false);
    assert_eq!(e.exec_json_as(&Caller::Mcp(Workspace::anywhere()), &cmd)["ok"], false);
}
