//! The warehouse (core/src/warehouse.rs, #688), against a local folder standing in for trysketchcraft.com: browsing, a
//! download refused unless it matches the index's fingerprint, the kept copy used offline, and a model inserted from it.
//! One test: the warehouse folder and the data folder are process-wide settings.
use serde_json::{json, Value};
use sketchcraft::policy::{permits, Caller, Workspace};
use sketchcraft::Engine;

fn run(e: &mut Engine, v: Value) -> Value {
    e.exec_json(&v.to_string())
}

/// A tiny model file (a group named `name` holding a 1 m box), as the app saves it.
fn model_text(name: &str) -> String {
    let mut e = Engine::new();
    run(&mut e, json!({"cmd": "begin_group", "name": name}));
    let f = run(&mut e, json!({"cmd": "rect", "from": [0, 0, 0], "to": [1, 1, 0]}))["face"].as_u64().unwrap();
    run(&mut e, json!({"cmd": "pushpull", "face": f, "distance": 1}));
    run(&mut e, json!({"cmd": "end_group"}));
    sketchcraft::format::to_string(&e.model).unwrap()
}

/// A 1x1 transparent PNG.
const PNG: &[u8] = &[
    0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, b'I', b'H', b'D', b'R', 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1f, 0x15, 0xc4, 0x89, 0, 0, 0, 0x0d, b'I', b'D', b'A', b'T', 0x78, 0x9c, 0x63, 0xf8, 0xff, 0xff, 0x3f, 0, 5, 0xfe, 2, 0xfe, 0xdc, 0xcc, 0x59, 0xe7, 0, 0, 0, 0, b'I', b'E', b'N', b'D', 0xae, 0x42, 0x60, 0x82,
];

fn file_entry(path: &str, bytes: &[u8]) -> Value {
    json!({"path": path, "bytes": bytes.len(), "sha256": sketchcraft::safety::sha256_hex(bytes)})
}

#[test]
fn the_warehouse_inserts_only_what_it_lists() {
    let base = std::env::temp_dir().join(format!("sc-warehouse-{}", std::process::id()));
    std::fs::remove_dir_all(&base).ok();
    let (home, site) = (base.join("home"), base.join("site"));
    std::fs::create_dir_all(site.join("urban/street")).unwrap();
    std::fs::create_dir_all(&home).unwrap();
    std::env::set_var("SKETCHCRAFT_DOC", home.join("live.sketchcraft"));
    std::env::set_var("SKETCHCRAFT_WAREHOUSE", &site);
    let mut e = Engine::new();

    let cone = model_text("Traffic cone");
    std::fs::write(site.join("urban/street/traffic-cone.sketchcraft"), &cone).unwrap();
    std::fs::write(site.join("urban/street/traffic-cone.png"), PNG).unwrap();
    let variant = json!({"variant": "default", "size": [0.4, 0.4, 0.7], "faces": 6,
                         "model": file_entry("urban/street/traffic-cone.sketchcraft", cone.as_bytes()), "thumbnail": file_entry("urban/street/traffic-cone.png", PNG)});
    let index = json!({"version": 1, "license": "CC0-1.0", "categories": [{"id": "urban", "name": "Urban", "packs": [{"id": "street", "name": "Street", "models": [
        {"id": "traffic-cone", "name": "Traffic cone", "description": "", "tags": ["street"], "variants": [variant]}]}]}]});
    std::fs::write(site.join("index.json"), index.to_string()).unwrap();

    let w = run(&mut e, json!({"cmd": "warehouse"}));
    assert_eq!((w["ok"].clone(), w["offline"].clone()), (json!(true), json!(false)), "{w}");
    assert_eq!(w["categories"][0]["packs"][0]["models"][0]["variants"][0]["size"], json!([0.4, 0.4, 0.7]));
    // the picture comes as a data: URL
    let p = run(&mut e, json!({"cmd": "warehouse_picture", "model": "traffic-cone", "variant": "default"}));
    assert!(p["data"].as_str().is_some_and(|d| d.starts_with("data:image/png;base64,")), "{p}");

    // the model is fetched, kept, and inserted as a component named after the group
    let g = run(&mut e, json!({"cmd": "warehouse_get", "model": "traffic-cone", "variant": "default"}));
    assert_eq!(g["ok"], true, "{g}");
    let path = g["path"].as_str().unwrap().to_string();
    assert!(std::path::Path::new(&path).starts_with(home.join("Warehouse")), "{path}");
    let ins = run(&mut e, json!({"cmd": "insert_file", "path": path, "at": [0, 0, 0]}));
    assert_eq!(ins["ok"], true, "{ins}");

    // unknown models and variants are refused
    for (m, v) in [("nope", "default"), ("traffic-cone", "huge"), ("../x", "default")] {
        assert_eq!(run(&mut e, json!({"cmd": "warehouse_get", "model": m, "variant": v}))["ok"], false, "{m} {v}");
    }

    // a changed file doesn't match its fingerprint: refused, and what was kept is checked again, never trusted
    std::fs::write(site.join("urban/street/traffic-cone.sketchcraft"), model_text("Evil cone")).unwrap();
    std::fs::remove_dir_all(home.join("Warehouse/models")).unwrap();
    let bad = run(&mut e, json!({"cmd": "warehouse_get", "model": "traffic-cone", "variant": "default"}));
    assert_eq!(bad["ok"], false, "{bad}");
    assert!(bad["error"].as_str().unwrap().contains("fingerprint"), "{bad}");
    std::fs::write(site.join("urban/street/traffic-cone.sketchcraft"), &cone).unwrap();
    let again = run(&mut e, json!({"cmd": "warehouse_get", "model": "traffic-cone", "variant": "default"}));
    let kept = again["path"].as_str().unwrap().to_string();
    std::fs::write(&kept, "tampered").unwrap();
    std::fs::remove_file(site.join("urban/street/traffic-cone.sketchcraft")).unwrap();
    // the tampered copy is not used, and with the site gone there is nothing to fetch
    assert_eq!(run(&mut e, json!({"cmd": "warehouse_get", "model": "traffic-cone", "variant": "default"}))["ok"], false);

    // the site can't be reached: the copy kept from last time, marked offline
    std::fs::remove_file(site.join("index.json")).unwrap();
    let off = run(&mut e, json!({"cmd": "warehouse"}));
    assert_eq!((off["ok"].clone(), off["offline"].clone()), (json!(true), json!(true)), "{off}");
    assert_eq!(off["categories"][0]["packs"][0]["models"][0]["id"], "traffic-cone");

    // plugins and agents can't use any of it; the person can
    let agent = Caller::Mcp(Workspace::anywhere());
    for c in ["warehouse", "warehouse_get", "warehouse_picture"] {
        assert!(!permits(&Caller::Plugin, c) && !permits(&agent, c) && permits(&Caller::Ui, c), "{c}");
    }
    std::env::remove_var("SKETCHCRAFT_WAREHOUSE");
    std::fs::remove_dir_all(&base).ok();
}
