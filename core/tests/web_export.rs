// File > Export > Web page: the folder (or .zip) it writes, what is in it, and what it will not do.
use serde_json::{json, Value};
use sketchcraft::policy::{permits, Caller};
use sketchcraft::Engine;
use std::path::PathBuf;

const SCENE_MAGIC: &[u8] = b"SCN1";

fn run(e: &mut Engine, v: Value) -> Value {
    let r = e.exec_json(&v.to_string());
    assert_eq!(r["ok"], true, "{v} -> {r}");
    r
}

fn fails(e: &mut Engine, v: Value) -> String {
    let r = e.exec_json(&v.to_string());
    assert_eq!(r["ok"], false, "{v} -> {r}");
    r["error"].as_str().unwrap().to_string()
}

fn boxed(e: &mut Engine, name: &str, x: f64) -> u64 {
    let g = run(e, json!({"cmd": "begin_group", "name": name}))["group"].as_u64().unwrap();
    let f = run(e, json!({"cmd": "rect", "from": [x, 0, 0], "to": [x + 2.0, 2, 0]}))["face"].clone();
    run(e, json!({"cmd": "pushpull", "face": f, "distance": 2}));
    run(e, json!({"cmd": "end_group"}));
    g
}

fn assets() -> Value {
    files(&[("index.html", "<title>{{title}}</title>"), ("viewer.js", "/*viewer*/"), ("viewer.css", "/*css*/")])
}

/// The viewer's files as the command takes them: a list of names and texts.
fn files(list: &[(&str, &str)]) -> Value {
    json!(list.iter().map(|(name, data)| json!({"name": name, "data": data})).collect::<Vec<_>>())
}

fn scratch(name: &str) -> PathBuf {
    let d = std::env::temp_dir().join(format!("sc-webexport-{name}-{}", std::process::id()));
    std::fs::remove_dir_all(&d).ok();
    d
}

/// Two boxes and two saved scenes: one that is only a camera, and one that shows the first box alone.
fn model_with_scenes() -> Engine {
    let mut e = Engine::new();
    let a = boxed(&mut e, "Left", 0.0);
    boxed(&mut e, "Right", 4.0);
    run(&mut e, json!({"cmd": "save_view", "name": "Front", "eye": [3, -12, 4], "target": [3, 1, 1], "fov": 35, "camera_only": true}));
    run(&mut e, json!({"cmd": "hide", "ids": [a]}));
    run(&mut e, json!({"cmd": "save_view", "name": "Right only", "eye": [8, -10, 5], "target": [5, 1, 1], "style": {"face": "shaded", "shadows": true, "edges": false, "evil": "<script>"}}));
    run(&mut e, json!({"cmd": "unhide"}));
    e
}

/// The page's data: `model.js` is `window.SKETCHCRAFT_PAGE={...};`
fn page_data(dir: &std::path::Path) -> Value {
    let js = std::fs::read_to_string(dir.join("model.js")).unwrap();
    let json = js.strip_prefix("window.SKETCHCRAFT_PAGE=").unwrap().trim_end().trim_end_matches(';');
    serde_json::from_str(json).unwrap()
}

fn picture(page: &Value, i: usize) -> Vec<u8> {
    use base64::Engine as _;
    base64::engine::general_purpose::STANDARD.decode(page["pictures"][i].as_str().unwrap()).unwrap()
}

/// The JSON header of a scene's bytes ("SCN1", its length, the header).
fn header(bytes: &[u8]) -> Value {
    assert_eq!(&bytes[..4], SCENE_MAGIC);
    let len = u32::from_le_bytes(bytes[4..8].try_into().unwrap()) as usize;
    serde_json::from_slice(&bytes[8..8 + len]).unwrap()
}

#[test]
fn writes_a_folder_of_four_files_with_a_picture_for_each_different_scene() {
    let mut e = model_with_scenes();
    let dir = scratch("folder");
    let r = run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "My room", "auto_rotate": true, "start": "Right only", "assets": assets()}));
    let mut names: Vec<String> = std::fs::read_dir(&dir).unwrap().map(|f| f.unwrap().file_name().to_string_lossy().into_owned()).collect();
    names.sort();
    assert_eq!(names, ["index.html", "model.js", "viewer.css", "viewer.js"]);
    let total: u64 = names.iter().map(|n| std::fs::metadata(dir.join(n)).unwrap().len()).sum();
    assert_eq!(r["bytes"].as_u64().unwrap(), total, "the reply says how big the folder is");
    assert_eq!(std::fs::read_to_string(dir.join("index.html")).unwrap(), "<title>My room</title>");

    let page = page_data(&dir);
    assert_eq!(page["format"], 2);
    assert_eq!(page["autoRotate"], true);
    assert_eq!(page["start"], 1, "it opens on the scene asked for");
    // the camera-only scene shows what the model shows now (the first picture); "Right only" has one of its own
    assert_eq!(page["pictures"].as_array().unwrap().len(), 2);
    assert_eq!(page["scenes"][0]["picture"], 0);
    assert_eq!(page["scenes"][1]["picture"], 1);
    assert_eq!(r["scene_pictures"], 1);
    // a scene keeps its style, as far as the page knows what a style is
    assert_eq!(page["scenes"][1]["style"], json!({"face": "shaded", "shadows": true, "edges": false}));
    assert!(page["scenes"][0].get("style").is_none());
    assert!(page["scenes"][1]["camera"]["fov"].as_f64().unwrap() > 0.0);
    // the second picture is smaller: one box less
    assert!(picture(&page, 1).len() < picture(&page, 0).len());
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn the_model_file_alone_is_the_same_data_as_plain_json_and_needs_no_viewer_files() {
    let mut e = model_with_scenes();
    let dir = scratch("jsononly");
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("room.json");
    // no assets given: the data file does not need them
    let r = run(&mut e, json!({"cmd": "export_web", "path": file.to_str().unwrap(), "title": "My room", "file_only": true}));
    let names: Vec<String> = std::fs::read_dir(&dir).unwrap().map(|f| f.unwrap().file_name().to_string_lossy().into_owned()).collect();
    assert_eq!(names, ["room.json"]);
    assert_eq!(r["bytes"].as_u64().unwrap(), std::fs::metadata(&file).unwrap().len());
    let data: Value = serde_json::from_slice(&std::fs::read(&file).unwrap()).unwrap();
    assert_eq!(data["format"], 2, "the viewer checks this number");
    assert_eq!(data["title"], "My room");
    assert_eq!(data["pictures"].as_array().unwrap().len(), 2);
    // a folder is not a place for a file
    let msg = fails(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "file_only": true}));
    assert!(msg.contains("folder"), "{msg}");
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn a_picture_carries_the_drawing_and_nothing_that_says_where_it_came_from() {
    let mut e = model_with_scenes();
    let dir = scratch("clean");
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets()}));
    let bytes = picture(&page_data(&dir), 0);
    let head = header(&bytes);
    let keys: Vec<&String> = head["scene"].as_object().unwrap().keys().collect();
    for k in ["doc", "location", "views", "notice", "faces", "edgeList", "photoPoints", "annotations", "guides"] {
        assert!(!keys.contains(&&k.to_string()), "{k} stays out of the page: {keys:?}");
    }
    let rows = |name: &str| head["arrays"].as_array().unwrap().iter().find(|a| a["name"] == name).map(|a| a["length"].as_u64().unwrap());
    assert!(rows("positions").unwrap() > 0 && rows("triFace").unwrap() > 0);
    // the face and edge rows the viewport picks with are empty
    for name in ["faces:id", "faces:outer", "edges:id", "edges:ab"] {
        assert_eq!(rows(name), Some(0), "{name}");
    }
    for name in ["seams", "ghostEdges", "editPositions"] {
        assert_eq!(rows(name), None, "{name} is not carried");
    }
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn the_title_cannot_become_markup_and_the_data_is_not_in_the_html() {
    let mut e = model_with_scenes();
    let dir = scratch("title");
    let evil = "</title><script>alert(1)</script><img src=x onerror=alert(2)> & \"q\" 'a'";
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": evil, "assets": assets()}));
    let html = std::fs::read_to_string(dir.join("index.html")).unwrap();
    assert!(!html.contains("<script") && !html.contains("<img") && !html.contains("</title><"), "{html}");
    assert!(html.contains("&lt;/title&gt;&lt;script&gt;"), "{html}");
    assert!(html.contains("&quot;q&quot;") && html.contains("&#39;a&#39;") && html.contains("&amp;"), "{html}");
    // a model's data is in model.js, a script of its own, which the page's CSP lets load; never in the html
    assert!(!html.contains("SKETCHCRAFT_PAGE"));
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn a_dry_run_says_the_size_and_writes_nothing() {
    let mut e = model_with_scenes();
    let dir = scratch("dry");
    let r = run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets(), "dry_run": true}));
    assert!(r["bytes"].as_u64().unwrap() > 1000);
    assert!(!dir.exists());
}

#[test]
fn a_zip_path_writes_the_same_files_in_one_zip() {
    let mut e = model_with_scenes();
    let dir = scratch("zip");
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("page.zip");
    let r = run(&mut e, json!({"cmd": "export_web", "path": path.to_str().unwrap(), "title": "t", "assets": assets()}));
    let mut z = zip::ZipArchive::new(std::fs::File::open(&path).unwrap()).unwrap();
    let mut names: Vec<String> = (0..z.len()).map(|i| z.by_index(i).unwrap().name().unwrap().to_string()).collect();
    names.sort();
    assert_eq!(names, ["index.html", "model.js", "viewer.css", "viewer.js"]);
    assert_eq!(r["files"].as_array().unwrap().len(), 4);
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn it_refuses_what_it_should() {
    let mut e = Engine::new();
    assert!(fails(&mut e, json!({"cmd": "export_web", "path": "x", "assets": assets()})).contains("nothing to show"));
    let mut e = model_with_scenes();
    let p = scratch("refuse");
    let path = p.to_str().unwrap();
    let mut with = |extra: Value, files: Value| {
        let mut v = json!({"cmd": "export_web", "path": path, "title": "t", "assets": files});
        v.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
        fails(&mut e, v)
    };
    assert!(with(json!({"background": "javascript:alert(1)"}), assets()).contains("no background"));
    assert!(with(json!({"start": "Nowhere"}), assets()).contains("no scene named"));
    assert!(with(json!({"controls": ["iso", "<script>"]}), assets()).contains("no control"));
    assert!(with(json!({}), files(&[("index.html", "x"), ("viewer.js", "y")])).contains("viewer.css is missing"));
    assert!(with(json!({}), files(&[("index.html", "x"), ("viewer.js", "y"), ("viewer.css", "z"), ("../evil.js", "w")])).contains("not a file of the web page"));
    assert!(with(json!({}), files(&[("index.html", "x"), ("index.html", "y"), ("viewer.js", "y"), ("viewer.css", "z")])).contains("given twice"));
    assert!(!p.exists(), "nothing was written by any of them");
}

#[test]
fn the_page_it_writes_is_clean_of_what_a_hostile_request_asks() {
    let mut e = model_with_scenes();
    let dir = scratch("hostile");
    run(
        &mut e,
        json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets(),
            "style": {"face": "wireframe", "background": "x\"><script>", "profiles": "yes", "live": true},
            "camera": {"eye": [1, 2], "target": [0, 0, 0]}, "background": "night"}),
    );
    let page = page_data(&dir);
    assert_eq!(page["style"], json!({"face": "wireframe"}));
    assert!(page["camera"].is_null(), "a camera that is not three numbers is dropped");
    assert_eq!(page["background"], "night");
    std::fs::remove_dir_all(&dir).ok();
}

/// The two boxes with two planes through them: a wall cut (x = 1), then a plan cut (z = 1), which is the active one.
fn model_with_sections() -> Engine {
    let mut e = model_with_scenes();
    run(&mut e, json!({"cmd": "section_plane", "name": "Wall cut", "origin": [1, 0, 0], "normal": [1, 0, 0]}));
    run(&mut e, json!({"cmd": "section_plane", "name": "Floor plan", "origin": [0, 0, 1], "normal": [0, 0, -1]}));
    // the plane made last is the one cutting, so it comes first on the page whatever the saved order
    e
}

#[test]
fn the_models_sections_come_with_their_cuts_the_active_one_first() {
    let mut e = model_with_sections();
    let dir = scratch("sections");
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets()}));
    let page = page_data(&dir);
    let list = page["sections"].as_array().unwrap();
    assert_eq!(list.len(), 2);
    assert_eq!(list[0]["name"], "Floor plan", "the section cutting when saved is first");
    assert_eq!(list[1]["name"], "Wall cut");
    assert_eq!(page["sectionsOn"], true);
    for s in list {
        assert!(s["cut"]["fill"].as_array().unwrap().len() >= 9, "a cut through a box has a filled face: {s}");
        assert!(s["cut"].get("fillOwners").is_none() && s["cut"].get("path").is_none());
        assert_eq!(s["origin"].as_array().unwrap().len(), 3);
    }
    // numbers are rounded to a hundredth of a millimetre
    for v in list[0]["cut"]["fill"].as_array().unwrap() {
        let f = v.as_f64().unwrap();
        assert_eq!((f * 1e5).round() / 1e5, f);
    }
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn a_model_without_sections_says_so_and_a_section_off_is_off() {
    let mut e = model_with_scenes();
    let dir = scratch("nosections");
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets()}));
    let page = page_data(&dir);
    assert_eq!(page["sections"], json!([]));
    assert_eq!(page["sectionsOn"], false);
    let mut e = model_with_sections();
    run(&mut e, json!({"cmd": "section_off"}));
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets()}));
    let page = page_data(&dir);
    assert_eq!(page["sections"].as_array().unwrap().len(), 2, "the planes are still offered");
    assert_eq!(page["sectionsOn"], false, "but the page opens uncut, as the model was");
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn the_author_picks_the_controls_and_gets_them_in_the_pages_order() {
    let mut e = model_with_scenes();
    let dir = scratch("controls");
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets()}));
    assert_eq!(page_data(&dir)["controls"], json!(["iso", "top", "front", "right", "plan", "xray", "parallel", "shadows", "edges", "sections"]), "the default set");
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets(), "controls": ["xray", "top", "xray", "backEdges"]}));
    assert_eq!(page_data(&dir)["controls"], json!(["top", "xray", "backEdges"]));
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets(), "controls": []}));
    assert_eq!(page_data(&dir)["controls"], json!([]), "none at all is a choice too");
    std::fs::remove_dir_all(&dir).ok();
}

/// A two-storey block: one 6 m box on another, each 3 m high, as separate groups.
fn two_storeys() -> Engine {
    let mut e = Engine::new();
    for z in [0.0, 3.0] {
        run(&mut e, json!({"cmd": "begin_group", "name": format!("Storey at {z}")}));
        let f = run(&mut e, json!({"cmd": "rect", "from": [0, 0, z], "to": [6, 6, z]}))["face"].clone();
        run(&mut e, json!({"cmd": "pushpull", "face": f, "distance": 3}));
        run(&mut e, json!({"cmd": "end_group"}));
    }
    e
}

#[test]
fn each_floor_comes_with_its_plan_cut_when_the_page_offers_plans() {
    let mut e = two_storeys();
    let dir = scratch("plans");
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets()}));
    let page = page_data(&dir);
    let plans = page["plans"].as_array().unwrap();
    let levels: Vec<f64> = plans.iter().map(|p| p["level"].as_f64().unwrap()).collect();
    assert_eq!(levels, [0.0, 3.0], "the ground and the upper floor, lowest first; the roof is no floor");
    for p in plans {
        let level = p["level"].as_f64().unwrap();
        assert_eq!(p["normal"], json!([0.0, 0.0, -1.0]), "a plan keeps what is below");
        assert!((p["origin"][2].as_f64().unwrap() - level - sketchcraft::layout::PLAN_CUT_HEIGHT).abs() < 1e-9, "cut as high above the floor as the Floors panel cuts");
        assert!(!p["cut"]["fill"].as_array().unwrap().is_empty(), "the cut through the storey is filled: {p}");
    }
    // a page without the Plan control carries no plans (finding floors is work for nothing)
    run(&mut e, json!({"cmd": "export_web", "path": dir.to_str().unwrap(), "title": "t", "assets": assets(), "controls": ["iso"]}));
    assert_eq!(page_data(&dir)["plans"], json!([]));
    std::fs::remove_dir_all(&dir).ok();
}

#[test]
fn only_the_person_exports_a_web_page() {
    assert!(permits(&Caller::Ui, "export_web"));
    assert!(!permits(&Caller::Plugin, "export_web"));
    assert!(!permits(&Caller::Mcp(sketchcraft::policy::Workspace::anywhere()), "export_web"));
}
