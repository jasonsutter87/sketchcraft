//! An OBJ whose material files are over the limit comes in without those colours, and the import says so (#927).

use serde_json::json;
use sketchcraft::Engine;

#[test]
fn material_files_that_are_too_big_are_told() {
    let dir = std::env::temp_dir().join(format!("sketchcraft-mtl-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("small.mtl"), "newmtl red\nKd 1 0 0\n").unwrap();
    std::fs::File::create(dir.join("big.mtl")).unwrap().set_len(sketchcraft::safety::MAX_MTL_BYTES + 1).unwrap();
    let face = "v 0 0 0\nv 1 0 0\nv 1 1 0\n";
    std::fs::write(dir.join("a.obj"), format!("mtllib small.mtl\nmtllib big.mtl\nmtllib gone.mtl\n{face}usemtl red\nf 1 2 3\n")).unwrap();
    std::fs::write(dir.join("b.obj"), format!("mtllib small.mtl\nmtllib gone.mtl\n{face}usemtl red\nf 1 2 3\n")).unwrap();
    let run = |f: &str| Engine::new().exec_json(&json!({"cmd": "import_obj", "path": dir.join(f)}).to_string());
    let r = run("a.obj");
    assert_eq!(r["ok"], true, "{r}");
    assert_eq!(r["material_files_left_out"], json!(["big.mtl"]), "{r}");
    // one that isn't there is no news: many OBJ files name one they came without
    let r = run("b.obj");
    assert_eq!((r["ok"].as_bool(), r.get("material_files_left_out")), (Some(true), None), "{r}");
    std::fs::remove_dir_all(&dir).ok();
}
