use serde_json::{json, Value};
use sketchcraft::{model::Model, pt, scene, Engine};

fn run(e: &mut Engine, command: Value) -> Value {
    let result = e.exec_json(&command.to_string());
    assert_eq!(result["ok"], true, "{command}: {result}");
    result
}

fn trunk() -> (Engine, u32) {
    let mut e = Engine::new();
    let face = run(
        &mut e,
        json!({"cmd":"rect","from":[0,0,0],"to":[0.1,0.1,0]}),
    )["face"]
        .as_u64()
        .unwrap();
    let id = run(
        &mut e,
        json!({"cmd":"make_component","ids":[face],"name":"Trunk"}),
    )["instance"]
        .as_u64()
        .unwrap() as u32;
    (e, id)
}

fn grow(e: &mut Engine, id: u32, seed: u32) {
    let recipe = json!({"seed":seed,"pads":[[0,0,1,0.6]]});
    run(
        e,
        json!({"cmd":"set_attrs","id":id,"attrs":{"pine_crowns_v1":recipe.to_string()}}),
    );
}

#[test]
fn pine_is_repeatable_pickable_and_only_the_recipe_is_saved() {
    let (mut e, id) = trunk();
    let saved = serde_json::to_value(&e.model).unwrap();
    let count = e.model.expanded_count().unwrap();
    let before = scene::build(&e.model, None);
    grow(&mut e, id, 99);
    let after = scene::build(&e.model, None);
    let owners = after["triFace"].as_array().unwrap();
    assert!(owners.len() > before["triFace"].as_array().unwrap().len());
    assert!(owners.iter().all(|k| k == id));
    assert_eq!(after["edges"], before["edges"]);
    assert_eq!(e.model.expanded_count().unwrap(), count);
    let mut file = serde_json::to_value(&e.model).unwrap();
    let loaded: Model = serde_json::from_value(file.clone()).unwrap();
    assert_eq!(scene::build(&loaded, None)["positions"], after["positions"]);
    file["instances"][id.to_string()]
        .as_object_mut()
        .unwrap()
        .remove("attrs");
    assert_eq!(file, saved);
    grow(&mut e, id, 100);
    assert_ne!(
        scene::build(&e.model, None)["positions"],
        after["positions"]
    );
    run(&mut e, json!({"cmd":"undo"}));
    assert_eq!(
        scene::build(&e.model, None)["positions"],
        after["positions"]
    );
    run(&mut e, json!({"cmd":"move","ids":[id],"by":[2,0,0]}));
    let moved = scene::build(&e.model, None);
    for (a, b) in moved["positions"]
        .as_array()
        .unwrap()
        .iter()
        .zip(after["positions"].as_array().unwrap())
        .step_by(3)
    {
        assert!((a.as_f64().unwrap() - b.as_f64().unwrap() - 2.).abs() < 0.0001);
    }
}

#[test]
fn bad_or_hidden_recipes_do_not_draw() {
    let (mut e, id) = trunk();
    let before = scene::build(&e.model, None);
    for invalid in [
        "broken",
        r#"{"seed":1,"pads":[[0,0,0,-2]]}"#,
        r#"{"seed":1,"pads":[[0,0,0,1e50]]}"#,
    ] {
        e.model
            .instances
            .get_mut(&id)
            .unwrap()
            .attrs
            .insert("pine_crowns_v1".into(), invalid.into());
        assert_eq!(
            scene::build(&e.model, None)["positions"],
            before["positions"]
        );
    }
    grow(&mut e, id, 77);
    e.model.instances.get_mut(&id).unwrap().tag = Some("Trees".into());
    e.model.tags.insert("Trees".into(), false);
    assert!(scene::build(&e.model, None)["positions"]
        .as_array()
        .unwrap()
        .is_empty());
    e.model.tags.insert("Trees".into(), true);
    e.model.instances.get_mut(&id).unwrap().hidden = true;
    assert!(scene::build(&e.model, None)["positions"]
        .as_array()
        .unwrap()
        .is_empty());
}

#[test]
fn native_render_contains_foliage_without_mutating_the_document() {
    let (mut e, id) = trunk();
    let mut opts = pt::PtOpts {
        width: 96,
        height: 64,
        samples: 1,
        denoise: false,
        ground: false,
        ..Default::default()
    };
    opts.camera.eye = [0., -2., 1.];
    opts.camera.target = [0., 0., 1.];
    let bare = pt::render(&e.model, &opts);
    grow(&mut e, id, 23);
    let saved = serde_json::to_value(&e.model).unwrap();
    let leafy = pt::render(&e.model, &opts);
    assert!(
        bare.pixels()
            .zip(leafy.pixels())
            .filter(|(a, b)| a != b)
            .count()
            > 100
    );
    assert_eq!(serde_json::to_value(&e.model).unwrap(), saved);
}

#[test]
fn understory_recipes_are_transient_pickable_and_visible_in_render() {
    let (mut e, id) = trunk();
    let mut opts = pt::PtOpts {
        width: 80,
        height: 64,
        samples: 1,
        denoise: false,
        ground: false,
        ..Default::default()
    };
    opts.camera.eye = [0., -3., 1.5];
    opts.camera.target = [0., 0., 0.3];
    let bare = pt::render(&e.model, &opts);
    let base = scene::build(&e.model, None);
    let count = e.model.expanded_count().unwrap();
    for kind in ["maple", "shrub", "rock", "moss"] {
        let recipe = json!({"kind":kind,"seed":42}).to_string();
        run(
            &mut e,
            json!({"cmd":"set_attrs","id":id,"attrs":{"garden_v1":recipe}}),
        );
        let saved = serde_json::to_value(&e.model).unwrap();
        let view = scene::build(&e.model, None);
        let owners = view["triFace"].as_array().unwrap();
        assert!(owners.len() > base["triFace"].as_array().unwrap().len());
        assert!(owners.iter().all(|v| v == id));
        assert_ne!(pt::render(&e.model, &opts), bare, "{kind}");
        assert_eq!(saved, serde_json::to_value(&e.model).unwrap());
        assert_eq!(count, e.model.expanded_count().unwrap());
    }
    for bad in [r#"{"kind":"oak","seed":3}"#, r#"{"kind":"rock","seed":-1}"#] {
        run(
            &mut e,
            json!({"cmd":"set_attrs","id":id,"attrs":{"garden_v1":bad}}),
        );
        assert_eq!(base["positions"], scene::build(&e.model, None)["positions"]);
    }
}
