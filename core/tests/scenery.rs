//! What other programs read of a model's landscape and plants (#991), and that a landscape is laid out round the building
//! alone: a rock that reaches below the ground must not leave the building in the air.
use serde_json::{json, Value};
use sketchcraft::{scenery, Engine};

fn run(e: &mut Engine, v: Value) -> Value {
    let r = e.exec_json(&v.to_string());
    assert_eq!(r["ok"], true, "{v}: {r}");
    r
}

/// A small face made a component at `at`, with `attrs`: what a plant grows on.
fn anchor(e: &mut Engine, at: [f64; 3], attrs: Value) -> u32 {
    let [x, y, z] = at;
    let f = run(e, json!({"cmd":"rect","from":[x,y,z],"to":[x + 0.1,y + 0.1,z]}))["face"].as_u64().unwrap();
    let id = run(e, json!({"cmd":"make_component","ids":[f],"name":"Anchor"}))["instance"].as_u64().unwrap() as u32;
    run(e, json!({"cmd":"set_attrs","id":id,"attrs":attrs}));
    id
}

fn house(e: &mut Engine) {
    run(e, json!({"cmd":"rect","from":[0,0,0],"to":[8,6,0]}));
    run(e, json!({"cmd":"environment","kind":"mountains"}));
}

#[test]
fn a_landscape_fits_the_building_and_not_its_plants() {
    let mut e = Engine::new();
    assert!(scenery::landscape(&e.model).is_none());
    house(&mut e);
    let bare = scenery::landscape(&e.model).unwrap();
    assert_eq!((bare.kind, bare.span), ("mountains", 8.0));
    assert!(bare.origin.distance(glam::DVec3::new(4.0, 3.0, -0.0008)) < 1e-9, "{:?}", bare.origin);
    anchor(&mut e, [30.0, 2.0, -0.5], json!({"garden_v1": json!({"kind":"rock","seed":4}).to_string()}));
    assert_eq!(scenery::landscape(&e.model).unwrap(), bare, "a sunken rock far off changes nothing");
    let scene = sketchcraft::scene::build(&e.model, None);
    assert_eq!(scene["planted"].as_array().unwrap().len(), 1, "the viewport is told which to leave out");
}

#[test]
fn the_ground_in_a_render_stays_where_it_was_when_a_rock_is_added() {
    // straight down on open land beside the house, away from the rock: the same picture with it and without
    let mut e = Engine::new();
    house(&mut e);
    let mut o = sketchcraft::pt::PtOpts { width: 48, height: 32, samples: 1, denoise: false, ..Default::default() };
    o.camera.eye = [4.0, -14.0, 2.0];
    o.camera.target = [4.0, 3.0, 0.0];
    let before = sketchcraft::pt::render(&e.model, &o);
    anchor(&mut e, [4.0, -60.0, -3.0], json!({"garden_v1": json!({"kind":"rock","seed":4}).to_string()}));
    let after = sketchcraft::pt::render(&e.model, &o);
    let changed = before.pixels().zip(after.pixels()).filter(|(a, b)| (0..3).any(|k| a[k].abs_diff(b[k]) > 24)).count();
    assert!(changed < 48 * 32 / 20, "{changed} of {} pixels moved", 48 * 32);
}

#[test]
fn every_kind_can_be_read_and_grown() {
    let mut e = Engine::new();
    anchor(&mut e, [0.0, 0.0, 0.0], json!({"pine_crowns_v1": json!({"seed":8,"pads":[[0,0,2,0.5],[0,0,3,0.25]]}).to_string()}));
    for (i, kind) in ["shrub", "maple", "rock", "moss"].into_iter().enumerate() {
        anchor(&mut e, [3.0 * (i + 1) as f64, 0.0, 0.0], json!({"garden_v1": json!({"kind":kind,"seed":9}).to_string()}));
    }
    let plants = scenery::plants(&e.model);
    assert_eq!(plants.iter().map(|p| p.kind).collect::<Vec<_>>(), ["pine", "pine", "shrub", "maple", "rock", "moss"]);
    assert!(scenery::PLANTS.iter().all(|k| plants.iter().any(|p| p.kind == *k)), "the list and what is read are the same");
    for p in &plants {
        let mut last = 0;
        for detail in 0..=3 {
            let grow = || {
                let mut t = vec![];
                p.triangles(detail, &mut |points, color| t.push((points, color)));
                t
            };
            let t = grow();
            assert!(t.len() > last && t.len() < 45_000, "{} at {detail}: {}", p.kind, t.len());
            assert_eq!(t, grow(), "the same seed gives the same plant");
            last = t.len();
        }
    }
    // the same triangles as the viewport draws: the coarse ones, after the anchors' own two each
    let coarse: usize = plants.iter().map(|p| { let mut n = 0; p.triangles(0, &mut |_, _| n += 1); n }).sum();
    let drawn = sketchcraft::scene::build(&e.model, None)["triFace"].as_array().unwrap().len();
    assert_eq!(drawn, coarse + 5 * 2);
}

#[test]
fn a_recipe_that_cannot_be_drawn_is_told() {
    let mut e = Engine::new();
    let oak = anchor(&mut e, [0.0, 0.0, 0.0], json!({"garden_v1": json!({"kind":"oak","seed":3}).to_string()}));
    let big = anchor(&mut e, [3.0, 0.0, 0.0], json!({"pine_crowns_v1": json!({"seed":3,"pads":[[0,0,0,1e9]]}).to_string()}));
    anchor(&mut e, [6.0, 0.0, 0.0], json!({"note": "nothing to do with plants"}));
    assert!(scenery::plants(&e.model).is_empty());
    let told = scenery::unread_plants(&e.model);
    assert_eq!(told.iter().map(|t| t.0).collect::<Vec<_>>(), [oak, big]);
}

#[test]
fn every_landscape_has_triangles_round_the_building() {
    for kind in scenery::LANDSCAPES {
        let mut e = Engine::new();
        house(&mut e);
        run(&mut e, json!({"cmd":"environment","kind":kind}));
        let land = scenery::landscape(&e.model).unwrap();
        assert_eq!(land.kind, kind);
        let mut n = 0;
        land.triangles(&mut |t, _| {
            assert!(t.iter().all(|p| p.is_finite()));
            n += 1;
        });
        assert!(n > 500 && n < 3000, "{kind}: {n}");
    }
    let mut e = Engine::new();
    house(&mut e);
    run(&mut e, json!({"cmd":"environment","kind":"none"}));
    assert!(scenery::landscape(&e.model).is_none());
}
