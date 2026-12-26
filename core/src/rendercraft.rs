//! RenderCraft's tools in SketchCraft's MCP server (#990): one connection can model something and then make a realistic
//! picture or film of it. RenderCraft does the work: its own `rendercraft mcp` is started when it's first needed, and
//! asked on standard input and output.
//!
//! An agent can't start other programs, and this is the one exception: only once the person said yes, to
//! a question their own client shows them (`mcp::ask_person`) or beforehand with `--rendercraft`. What it can reach through it is no more than it can reach here:
//! * only the RenderCraft that `find` finds is started, with fixed arguments and never through a shell;
//! * RenderCraft gets a copy of the model in a private folder, and writes in that folder. SketchCraft puts the finished
//!   picture or film where the agent asked, under the same rules as every other file an agent writes (`policy::vet_file`);
//! * only the arguments in `KEYS` are passed on. The ones that name a file to read (a decal's picture, a light fitting's
//!   file, a photo behind the model) are not;
//! * it is never downloaded or updated from here: that is the person's to do.
//!
//! The app's File > Open in RenderCraft is in app/src-tauri/src/rendercraft.rs, and looks in the same places.

use crate::clock::Instant;
use crate::helper;
use crate::live::Live;
use crate::policy::{self, Caller};
use serde_json::{json, Value};
use std::hash::{DefaultHasher, Hash, Hasher};
use std::io::{BufReader, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{sync_channel, Receiver, RecvTimeoutError};
use std::time::Duration;

const MISSING: &str = "RenderCraft isn't installed on this computer. The person can get it with File > Open in RenderCraft, or from https://tryrendercraft.com. Until then, the photoreal command (sketchcraft_run) makes a simpler realistic picture.";
const STOPPED: &str = "RenderCraft stopped without answering. It may be too old (0.2.0 or newer is needed; it updates itself when it's opened), or have no graphics card it can use.";

/// How long an answer may take: hello, a picture, a film's beginning, how far a film is.
const HELLO: Duration = Duration::from_secs(20);
const PICTURE: Duration = Duration::from_secs(600);
const FILM: Duration = Duration::from_secs(180);
const STATUS: Duration = Duration::from_secs(60);
/// A RenderCraft that can't follow a model says so and is gone well within this.
const STAYS: Duration = Duration::from_millis(1500);
/// The longest answer that's read (a picture is sent back small), and the longest request that's passed on.
const MOST_ANSWER: u64 = 32 << 20;
const MOST_ASKED: usize = 64 << 10;
/// The biggest film that's brought over.
const MOST_FILM: u64 = 2 << 30;

/// What is kept, by the end of its name.
const PICTURES: &[&str] = &["png", "jpg", "jpeg"];
const FILMS: &[&str] = &["mp4", "gif"];

/// The arguments that are passed on, wherever in the request they are. None of them names a file.
const KEYS: &[&str] = &[
    // the camera
    "view", "eye", "target", "fov", "cut_above", "shape", "blur", "focus",
    // the light
    "time", "sun", "date", "clock", "brighter", "haze", "lamps", "lights", "add_lights", "light_groups", "on", "brightness", "kelvin", "colour", "beam", "aim", "profile", "backdrop",
    // materials
    "materials", "name", "ready", "rough", "metal", "glass", "glow", "ripple", "caustics",
    // people, plants and furniture
    "props", "grass", "kind", "at", "turn", "scale", "walk", "pace", "from", "to", "thick", "tall", "plants", "width", "height",
    // the picture
    "ceiling", "size", "print", "landscape", "dpi", "samples", "quality",
    // a film
    "seconds", "move", "day", "ease", "fps", "av1", "breeze", "camera_points", "light_points",
];
/// A light's shape by name. (RenderCraft also takes a file's path here.)
const FITTINGS: [&str; 4] = ["downlight", "spot", "wall_wash", "none"];

pub fn is_tool(name: &str) -> bool {
    name.starts_with("rendercraft_")
}

pub fn tools() -> Vec<Value> {
    let shared = |more: Value| {
        let mut all = json!({
            "view": {"type": "string", "description": "a saved view of the model, by name (the first, if not said)"},
            "eye": {"type": "array", "items": {"type": "number"}, "description": "where the camera is, [x, y, z] in metres, in place of a view"},
            "target": {"type": "array", "items": {"type": "number"}, "description": "what it looks at"},
            "fov": {"type": "number", "description": "how much it sees from top to bottom, in degrees"},
            "time": {"type": "string", "enum": ["day", "dusk", "night"]},
            "date": {"type": "string", "description": "for the real sun at the model's location: the day, like 2026-06-21"},
            "clock": {"type": "string", "description": "the time for the real sun, like 15:30"},
            "sun": {"type": "array", "items": {"type": "number"}, "description": "[degrees clockwise from north, degrees above the horizon]"},
            "brighter": {"type": "number", "description": "the whole picture, in stops"},
            "materials": {"type": "array", "items": {"type": "object"}, "description": "surfaces to change for this picture only: [{name: a material of the model, ready?: \"Brass\", colour?: \"#ff8800\", rough?: 0-1, metal?: 0-1, glass?: true, glow?}]"},
            "lights": {"type": "array", "items": {"type": "object"}, "description": "the model's own lights: [{name, on?, brightness?: stops, kelvin?, colour?}]"},
            "add_lights": {"type": "array", "items": {"type": "object"}, "description": "more lights: [{kind: bulb|spotlight|panel, at: [x, y, z], aim?, brightness?, kelvin?}]"},
            "props": {"type": "array", "items": {"type": "object"}, "description": "things beside the model: [{kind, at: [x, y, z], turn?, scale?}]; a kind there isn't is answered with the ones there are"},
            "size": {"type": "array", "items": {"type": "integer"}, "description": "[width, height] in pixels (1280 x 720, if not said)"},
            "quality": {"type": "string", "enum": ["draft", "good", "better", "best"], "description": "draft to try things out; good is usually enough"},
        });
        if let Value::Object(more) = more {
            for (k, v) in more {
                all[k.as_str()] = v;
            }
        }
        all
    };
    let hints = |reads: bool| json!({"readOnlyHint": reads, "destructiveHint": false, "idempotentHint": reads, "openWorldHint": false});
    vec![
        json!({
            "name": "rendercraft_open",
            "title": "Show the model in RenderCraft",
            "annotations": hints(false),
            "description": "Show the current model in RenderCraft's window on the person's screen, for them to light and look at. Send it again after a change and the same window takes it in, with the lights made there kept. It doesn't return a picture (rendercraft_picture does).",
            "inputSchema": {"type": "object", "properties": {}}
        }),
        json!({
            "name": "rendercraft_picture",
            "title": "Make a realistic picture",
            "annotations": hints(false),
            "description": "The default for a realistic picture: makes one of the model as it is now with RenderCraft, and returns it. Materials and lamps get realistic looks from their names. The person is asked the first time whether you may use RenderCraft. To check your modelling use sketchcraft_render, which is quick. Try things at quality draft first. The model itself is not changed. Kept as a file only with save_to.",
            "inputSchema": {"type": "object", "properties": shared(json!({"save_to": {"type": "string", "description": "where to keep it, a new .png or .jpg in the workspace"}}))}
        }),
        json!({
            "name": "rendercraft_film",
            "title": "Make a film",
            "annotations": hints(false),
            "description": "Start a film of the model as it is now with RenderCraft: the camera moves, or a day goes by. It answers at once and works on, which can take many minutes; ask rendercraft_film_status until it says done, because that is what puts the file in its place. One film at a time.",
            "inputSchema": {"type": "object", "required": ["save_to"], "properties": shared(json!({
                "save_to": {"type": "string", "description": "a new .mp4 or .gif in the workspace"},
                "seconds": {"type": "number", "description": "1 to 60 (5, if not said)"},
                "move": {"type": "string", "description": "a camera move, like push-in; one there isn't is answered with the ones there are"},
                "day": {"type": "boolean", "description": "a whole day goes by, from sunrise to night"},
            }))}
        }),
        json!({
            "name": "rendercraft_film_status",
            "title": "How far the film is",
            "annotations": hints(false),
            "description": "How far the film from rendercraft_film is. When it's done, this puts it where save_to said. With stop: true the film is given up and nothing of it is kept.",
            "inputSchema": {"type": "object", "properties": {"stop": {"type": "boolean"}}}
        }),
    ]
}

fn env(k: &str) -> Option<PathBuf> {
    std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from)
}

/// The program in an app bundle, or the program itself.
fn program(p: &Path) -> PathBuf {
    if p.extension().is_some_and(|e| e.eq_ignore_ascii_case("app")) { p.join("Contents/MacOS/rendercraft") } else { p.to_path_buf() }
}

/// Where RenderCraft is looked for: the same places as the app does.
fn places() -> Vec<PathBuf> {
    if cfg!(target_os = "macos") {
        return ["/Applications/RenderCraft.app".into()].into_iter().chain(env("HOME").map(|h| h.join("Applications/RenderCraft.app"))).collect();
    }
    if cfg!(windows) {
        let own = env("LOCALAPPDATA").map(|d| d.join(r"Programs\RenderCraft\RenderCraft.exe"));
        return own.into_iter().chain(env("ProgramFiles").map(|d| d.join(r"RenderCraft\RenderCraft.exe"))).collect();
    }
    let own = env("HOME").map(|h| h.join(".local/bin/rendercraft"));
    own.into_iter().chain(["/usr/local/bin/rendercraft".into(), "/usr/bin/rendercraft".into()]).collect()
}

/// The person's own `SKETCHCRAFT_RENDERCRAFT` when set (one that isn't there means "not found", never another copy), or
/// the first of `places` that is there.
fn find_in(own: Option<PathBuf>, places: &[PathBuf]) -> Option<PathBuf> {
    let there = |p: &PathBuf| p.is_absolute() && program(p).is_file();
    match own {
        Some(o) => Some(o).filter(there),
        None => places.iter().find(|p| there(p)).cloned(),
    }
    .map(|p| program(&p))
}

fn command(program: &Path) -> Command {
    let mut c = Command::new(program);
    if env("APPIMAGE").is_some() {
        // an AppImage's own libraries are for SketchCraft only
        c.env_remove("LD_LIBRARY_PATH");
    }
    c
}

/// Refuse what isn't passed on: an argument that isn't known here, or one that could name a file.
fn check(v: &Value, depth: usize) -> Result<(), String> {
    if depth > 8 {
        return Err("that is nested too deeply".into());
    }
    match v {
        Value::Array(a) => a.iter().try_for_each(|x| check(x, depth + 1)),
        Value::Object(o) => o.iter().try_for_each(|(k, x)| {
            if !KEYS.contains(&k.as_str()) {
                return Err(format!("{:?} can't be used here", k.chars().take(60).collect::<String>()));
            }
            // (null is the same as not said)
            if k == "profile" && !x.is_null() && !x.as_str().is_some_and(|s| FITTINGS.contains(&s)) {
                return Err(format!("profile is one of {}: a fitting's file is the person's to choose, in RenderCraft", FITTINGS.join(", ")));
            }
            let plain = |s: &str| matches!(s, "sky" | "clear") || s.strip_prefix('#').is_some_and(|h| h.len() == 6 && h.bytes().all(|b| b.is_ascii_hexdigit()));
            if k == "backdrop" && !x.is_null() && !x.as_str().is_some_and(plain) {
                return Err("backdrop is \"sky\", \"clear\" or a colour like \"#ffffff\": a photo is the person's to choose, in RenderCraft".into());
            }
            check(x, depth + 1)
        }),
        _ => Ok(()),
    }
}

/// `rendercraft mcp`, running.
struct Talk {
    child: Child,
    to: ChildStdin,
    from: Receiver<String>,
    id: u64,
}

impl Talk {
    fn start(program: &Path) -> Result<Talk, String> {
        let mut c = command(program);
        c.arg("mcp").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
        let mut child = helper::start(c).map_err(|e| format!("RenderCraft couldn't be started: {e}"))?;
        let (Some(to), Some(out)) = (child.stdin.take(), child.stdout.take()) else {
            helper::stop(&mut child);
            return Err(STOPPED.into());
        };
        let (tell, from) = sync_channel(4);
        std::thread::spawn(move || {
            let mut out = BufReader::new(out);
            while let Some(line) = crate::mcp::read_capped(&mut out, MOST_ANSWER) {
                if tell.send(line).is_err() {
                    break;
                }
            }
        });
        let mut talk = Talk { child, to, from, id: 0 };
        talk.ask("initialize", json!({"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "sketchcraft", "version": env!("CARGO_PKG_VERSION")}}), HELLO)?;
        writeln!(talk.to, "{}", json!({"jsonrpc": "2.0", "method": "notifications/initialized"})).map_err(|_| STOPPED.to_string())?;
        Ok(talk)
    }

    fn ask(&mut self, method: &str, params: Value, limit: Duration) -> Result<Value, String> {
        self.id += 1;
        let asked = json!({"jsonrpc": "2.0", "id": self.id, "method": method, "params": params});
        writeln!(self.to, "{asked}").and_then(|()| self.to.flush()).map_err(|_| STOPPED.to_string())?;
        let since = Instant::now();
        loop {
            match self.from.recv_timeout(limit.saturating_sub(since.elapsed())) {
                Ok(line) => {
                    let Ok(mut v) = serde_json::from_str::<Value>(&line) else { continue };
                    if v["id"].as_u64() != Some(self.id) {
                        continue;
                    }
                    if v["result"].is_null() {
                        return Err("RenderCraft didn't understand that. It may be too old.".into());
                    }
                    return Ok(v["result"].take());
                }
                Err(RecvTimeoutError::Timeout) => return Err(format!("RenderCraft took longer than {} seconds, so it was stopped. Try quality draft, or a smaller size.", limit.as_secs())),
                Err(RecvTimeoutError::Disconnected) => return Err(STOPPED.into()),
            }
        }
    }
}

impl Drop for Talk {
    fn drop(&mut self) {
        helper::stop(&mut self.child);
    }
}

/// A film being made: where RenderCraft writes it, and where it goes.
struct Film {
    made: PathBuf,
    to: String,
}

/// The server's side of RenderCraft, for one agent. Everything stops, and the private folder goes, when it's dropped.
#[derive(Default)]
pub struct Link {
    /// this program and no other (for tests)
    only: Option<PathBuf>,
    talk: Option<Talk>,
    folder: Option<PathBuf>,
    copy: Option<PathBuf>,
    film: Option<Film>,
    count: u64,
    /// the windows opened from here that may still be open, and the copy each follows
    windows: Vec<(PathBuf, Child)>,
}

impl Drop for Link {
    fn drop(&mut self) {
        self.talk = None;
        if let Some(d) = &self.folder {
            std::fs::remove_dir_all(d).ok();
        }
    }
}

impl Link {
    /// One tool call. (The model isn't changed by any of them.)
    pub fn call(&mut self, live: &Live, caller: &Caller, name: &str, args: &Value) -> Value {
        let done = match name {
            "rendercraft_open" => self.open(live).map(said),
            "rendercraft_picture" => self.picture(live, caller, args),
            "rendercraft_film" => self.film(live, caller, args),
            "rendercraft_film_status" => self.film_status(caller, args["stop"] == true),
            other => Err(format!("unknown tool {other}")),
        };
        done.unwrap_or_else(|why| json!({"content": [{"type": "text", "text": why}], "isError": true}))
    }

    /// Is there a RenderCraft to use? (Asked before the person is.)
    pub fn installed(&self) -> Result<(), String> {
        self.program().map(|_| ())
    }

    fn program(&self) -> Result<PathBuf, String> {
        self.only.clone().or_else(|| find_in(env("SKETCHCRAFT_RENDERCRAFT"), &places())).ok_or_else(|| MISSING.to_string())
    }

    /// A folder of this agent's own, that only the person's account can look into.
    fn folder(&mut self) -> Result<PathBuf, String> {
        if let Some(d) = &self.folder {
            return Ok(d.clone());
        }
        let base = crate::safety::cache_dir("sketchcraft-rendercraft");
        std::fs::create_dir_all(&base).ok();
        for n in 0..1000 {
            let d = base.join(format!("{}-{n}", crate::par::process_id()));
            match std::fs::create_dir(&d) {
                Ok(()) => {
                    self.folder = Some(d.clone());
                    return Ok(d);
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {}
                Err(e) => return Err(format!("couldn't make a folder for RenderCraft: {e}")),
            }
        }
        Err("couldn't make a folder for RenderCraft".into())
    }

    /// A copy of the model as it is now, for RenderCraft to read. The same model keeps the same copy.
    fn copy(&mut self, live: &Live) -> Result<PathBuf, String> {
        let bytes = crate::format::to_vec(&live.engine.model).map_err(|e| e.to_string())?;
        let mut h = DefaultHasher::new();
        bytes.hash(&mut h);
        let at = self.folder()?.join(format!("model-{:016x}.sketchcraft", h.finish()));
        if self.copy.as_ref() != Some(&at) {
            crate::safety::write_atomic_own(&at, &bytes).map_err(|e| format!("couldn't write a copy for RenderCraft: {e}"))?;
            // (a film may still be reading the one before)
            if let Some(old) = self.copy.replace(at.clone()).filter(|_| self.film.is_none()) {
                std::fs::remove_file(old).ok();
            }
        }
        Ok(at)
    }

    /// Ask RenderCraft for one of its tools. When it stops answering it's let go, and the next call starts it again.
    fn tool(&mut self, name: &str, args: Value, limit: Duration) -> Result<Value, String> {
        if self.talk.is_none() {
            self.talk = Some(Talk::start(&self.program()?)?);
        }
        let Some(talk) = &mut self.talk else { return Err(STOPPED.into()) };
        let r = talk.ask("tools/call", json!({"name": name, "arguments": args}), limit);
        if r.is_err() {
            self.talk = None;
            self.film = None;
        }
        r
    }

    /// The arguments for RenderCraft: checked, with the copy of the model, and with a place of ours for the file.
    fn request(&mut self, live: &Live, args: &Value, made: Option<&Path>) -> Result<Value, String> {
        let mut o = args.as_object().cloned().unwrap_or_default();
        o.remove("save_to");
        let asked = Value::Object(o);
        check(&asked, 0)?;
        if asked.to_string().len() > MOST_ASKED {
            return Err("that asks for too much at once".into());
        }
        // (looked for before the model is written out)
        self.program()?;
        let mut asked = asked;
        asked["model"] = json!(self.copy(live)?);
        if let Some(p) = made {
            asked["save_to"] = json!(p);
        }
        Ok(asked)
    }

    fn made(&mut self, to: &str) -> Result<PathBuf, String> {
        self.count += 1;
        let ext = Path::new(to).extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
        Ok(self.folder()?.join(format!("made-{}.{}", self.count, if ext == "jpeg" { "jpg" } else { &ext })))
    }

    fn picture(&mut self, live: &Live, caller: &Caller, args: &Value) -> Result<Value, String> {
        let to = match args["save_to"].as_str() {
            Some(to) => Some(policy::vet_file(caller, to, PICTURES)?),
            None => None,
        };
        let made = to.as_deref().map(|t| self.made(t)).transpose()?;
        let asked = self.request(live, args, made.as_deref())?;
        let r = self.tool("render_picture", asked, PICTURE)?;
        let mut out = self.passed_on(&r, made.as_deref(), to.as_deref());
        if let (Some(made), Some(to), false) = (&made, &to, out["isError"] == true) {
            keep(caller, PICTURES, made, to)?;
            note(&mut out, &format!("Kept at {to}."));
        }
        Ok(out)
    }

    fn film(&mut self, live: &Live, caller: &Caller, args: &Value) -> Result<Value, String> {
        if self.film.is_some() {
            return Err("a film is being made already: ask rendercraft_film_status how far it is, or stop it there".into());
        }
        let to = policy::vet_file(caller, args["save_to"].as_str().ok_or("a film needs save_to: a new .mp4 or .gif")?, FILMS)?;
        let made = self.made(&to)?;
        let asked = self.request(live, args, Some(&made))?;
        let r = self.tool("make_film", asked, FILM)?;
        let mut out = self.passed_on(&r, Some(&made), Some(&to));
        if out["isError"] != true {
            self.film = Some(Film { made, to });
            note(&mut out, "Ask rendercraft_film_status until it says done: that puts the file in its place.");
        }
        Ok(out)
    }

    fn film_status(&mut self, caller: &Caller, stop: bool) -> Result<Value, String> {
        let Some(film) = &self.film else { return Err("no film is being made".into()) };
        let (made, to) = (film.made.clone(), film.to.clone());
        let r = self.tool(if stop { "stop_film" } else { "film_status" }, json!({}), STATUS)?;
        let mut out = self.passed_on(&r, Some(&made), Some(&to));
        let state = state(&r);
        if state != "working" || stop {
            self.film = None;
        }
        if state == "done" && !stop {
            keep(caller, FILMS, &made, &to)?;
            note(&mut out, &format!("Kept at {to}."));
        }
        Ok(out)
    }

    /// RenderCraft's answer for the agent: its text as data (it repeats names out of the model), its pictures, and the
    /// places it wrote to under the names the agent knows.
    fn passed_on(&self, r: &Value, made: Option<&Path>, to: Option<&str>) -> Value {
        let mut content = Vec::new();
        for c in r["content"].as_array().into_iter().flatten() {
            if let Some(t) = c["text"].as_str() {
                let mut t = t.to_string();
                if let Some(made) = made {
                    // (as it is, and as it is inside JSON)
                    let whole = made.display().to_string();
                    let to = to.unwrap_or("the picture");
                    t = t.replace(&json!(whole).to_string(), &json!(to).to_string()).replace(&whole, to);
                }
                if let Some(d) = &self.folder {
                    t = t.replace(&d.display().to_string(), "(SketchCraft's copy)");
                }
                content.push(json!({"type": "text", "text": format!("{}\n{}", crate::mcp::DATA_NOTE, crate::mcp::document_text(&t))}));
            } else if let (Some(data), Some(kind @ ("image/png" | "image/jpeg"))) = (c["data"].as_str(), c["mimeType"].as_str()) {
                content.push(json!({"type": "image", "mimeType": kind, "data": data}));
            }
        }
        json!({"content": content, "isError": r["isError"] == true})
    }

    /// Show the model in RenderCraft's window: in the one opened from here before, or in a new one, which stays open
    /// when this server ends.
    fn open(&mut self, live: &Live) -> Result<String, String> {
        let program = self.program()?;
        let bytes = crate::format::to_vec(&live.engine.model).map_err(|e| e.to_string())?;
        let mut h = DefaultHasher::new();
        live.doc.hash(&mut h);
        let dir = crate::safety::cache_dir("sketchcraft-rendercraft").join(format!("window-{:016x}", h.finish()));
        std::fs::create_dir_all(&dir).map_err(|e| format!("couldn't make a folder for RenderCraft: {e}"))?;
        let name = live.doc.file_stem().map_or_else(|| "model".into(), |s| s.to_string_lossy().into_owned());
        let copy = dir.join(format!("{name}.sketchcraft"));
        crate::safety::write_atomic_own(&copy, &bytes).map_err(|e| format!("couldn't write a copy for RenderCraft: {e}"))?;
        self.windows.retain_mut(|(_, c)| matches!(c.try_wait(), Ok(None)));
        if self.windows.iter().any(|(p, _)| *p == copy) {
            return Ok("RenderCraft's window has the model as it is now.".into());
        }
        let mut c = command(&program);
        c.arg(&copy).args(["--window", "--follow"]).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        #[cfg(unix)]
        {
            // what stops the agent doesn't close the person's window
            use std::os::unix::process::CommandExt;
            c.process_group(0);
        }
        let mut child = c.spawn().map_err(|e| format!("RenderCraft couldn't be started: {e}"))?;
        let since = Instant::now();
        while since.elapsed() < STAYS {
            match child.try_wait() {
                Ok(Some(s)) if !s.success() => return Err(STOPPED.into()),
                Ok(Some(_)) => return Ok("The model is open in RenderCraft.".into()),
                _ => std::thread::sleep(Duration::from_millis(50)),
            }
        }
        self.windows.push((copy, child));
        Ok("The model is open in RenderCraft.".into())
    }
}

fn said(t: String) -> Value {
    json!({"content": [{"type": "text", "text": t}], "isError": false})
}

fn note(out: &mut Value, t: &str) {
    if let Some(c) = out["content"].as_array_mut() {
        c.push(json!({"type": "text", "text": t}));
    }
}

/// How a film is going, from what film_status says (a line of words may come before the JSON).
fn state(r: &Value) -> String {
    let text = r["content"].as_array().into_iter().flatten().filter_map(|c| c["text"].as_str()).collect::<Vec<_>>().join("\n");
    let at = text.find('{').unwrap_or(0);
    serde_json::from_str::<Value>(&text[at..]).ok().and_then(|v| v["state"].as_str().map(str::to_string)).unwrap_or_default()
}

/// Put what RenderCraft made where the agent asked. Judged again: a film takes long, and something may be there by now.
fn keep(caller: &Caller, kinds: &[&str], made: &Path, to: &str) -> Result<(), String> {
    let to = policy::vet_file(caller, to, kinds)?;
    let written = (|| {
        if std::fs::symlink_metadata(made)?.len() > MOST_FILM {
            return Err(std::io::Error::other("it is too big"));
        }
        let _no_follow = crate::safety::NoFollow::set(true);
        crate::safety::write_output(&to, std::fs::read(made)?)
    })();
    policy::settle(caller, written.is_ok());
    std::fs::remove_file(made).ok();
    written.map_err(|e| format!("RenderCraft made it, but it couldn't be kept at {to}: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_could_name_a_file_is_not_passed_on() {
        check(&json!({"view": "Sofa", "time": "dusk", "materials": [{"name": "Wall", "ready": "Brick"}], "lights": [{"name": "Lamp", "profile": "spot"}], "backdrop": "#ffffff"}), 0).unwrap();
        check(&json!({"light_points": [{"at": 1, "backdrop": "clear", "sun": [180, 30]}], "backdrop": null}), 0).unwrap();
        for bad in [
            json!({"model": "/etc/passwd"}),
            json!({"passes": true}),
            json!({"replace": true}),
            json!({"decals": [{"picture": "/home/me/secret.png", "at": [0, 0, 0]}]}),
            json!({"backdrop": "/home/me/secret.png"}),
            json!({"backdrop": "#12345/"}),
            json!({"backdrop": ["/home/me/secret.png"]}),
            json!({"lights": [{"name": "Lamp", "profile": "/home/me/secret.ies"}]}),
            json!({"light_points": [{"at": 0, "add_lights": [{"kind": "bulb", "profile": "../a.ies"}]}]}),
            json!({"light_points": [{"at": 0, "decals": []}]}),
        ] {
            assert!(check(&bad, 0).is_err(), "{bad}");
        }
        let deep = (0..20).fold(json!(1), |v, _| json!([v]));
        assert!(check(&deep, 0).is_err());
    }

    #[test]
    fn every_argument_on_offer_is_passed_on() {
        for t in tools().iter().filter(|t| t["name"] == "rendercraft_picture" || t["name"] == "rendercraft_film") {
            for k in t["inputSchema"]["properties"].as_object().unwrap().keys().filter(|k| *k != "save_to") {
                assert!(KEYS.contains(&k.as_str()), "{k}");
            }
        }
    }

    #[test]
    fn a_wrong_override_is_not_found() {
        let here = std::env::current_exe().unwrap();
        assert_eq!(find_in(None, &["/no/such/rendercraft".into(), here.clone()]), Some(here.clone()));
        assert_eq!(find_in(Some("/no/such/rendercraft".into()), &[here.clone()]), None);
        assert_eq!(find_in(Some("rendercraft".into()), &[here]), None);
    }

    /// A stand-in for RenderCraft: it answers as `rendercraft mcp` does, and writes the file it's asked for.
    #[cfg(unix)]
    mod stand_in {
        use super::super::*;
        use crate::policy::Workspace;
        use crate::Engine;
        use std::os::unix::fs::PermissionsExt;

        const SCRIPT: &str = r#"#!/bin/sh
[ "$1" = mcp ] || exit 1
say() { printf '{"jsonrpc":"2.0","id":%s,"result":{"content":[%s],"isError":%s}}\n' "$id" "$1" "$2"; }
while IFS= read -r l; do
  id=$(printf '%s' "$l" | sed -n 's/.*"id":\([0-9]*\).*/\1/p')
  to=$(printf '%s' "$l" | sed -n 's/.*"save_to":"\([^"]*\)".*/\1/p')
  model=$(printf '%s' "$l" | sed -n 's/.*"model":"\([^"]*\)".*/\1/p')
  case "$l" in
    *'"initialize"'*) printf '{"jsonrpc":"2.0","id":%s,"result":{}}\n' "$id" ;;
    *notifications/initialized*) ;;
    *'"view":"Gone"'*) say '{"type":"text","text":"there is no view called Gone"}' true ;;
    *'"view":"Crash"'*) exit 3 ;;
    *'"render_picture"'*)
      [ -s "$model" ] || { say '{"type":"text","text":"no model"}' true; continue; }
      [ -n "$to" ] && printf picture > "$to"
      say "{\"type\":\"text\",\"text\":\"Saved $to.\"},{\"type\":\"image\",\"mimeType\":\"image/jpeg\",\"data\":\"aGk=\"}" false ;;
    *'"make_film"'*) film=$to; say "{\"type\":\"text\",\"text\":\"Making $to\"}" false ;;
    *'"film_status"'*)
      if [ -f "$film" ]; then s=done; else s=working; printf film > "$film"; fi
      say "{\"type\":\"text\",\"text\":\"{\\\"file\\\": \\\"$film\\\", \\\"state\\\": \\\"$s\\\"}\"}" false ;;
    *'"stop_film"'*) say '{"type":"text","text":"It stops now.\n{\"state\": \"working\"}"}' false ;;
  esac
done
"#;

        fn with(program: PathBuf) -> Link {
            let mut link = Link::default();
            link.only = Some(program);
            link
        }

        struct Place {
            dir: PathBuf,
            link: Link,
            live: Live,
            caller: Caller,
        }

        impl Drop for Place {
            fn drop(&mut self) {
                std::fs::remove_dir_all(&self.dir).ok();
            }
        }

        impl Place {
            fn new(name: &str) -> Place {
                let dir = std::env::temp_dir().join(format!("sc-rendercraft-{name}-{}", std::process::id()));
                std::fs::remove_dir_all(&dir).ok();
                std::fs::create_dir_all(dir.join("work")).unwrap();
                let program = dir.join("rendercraft");
                std::fs::write(&program, SCRIPT).unwrap();
                std::fs::set_permissions(&program, std::fs::Permissions::from_mode(0o755)).unwrap();
                let caller = Caller::Mcp(Workspace::at(dir.join("work")));
                Place { link: with(program), live: Live::memory(Engine::new()), caller, dir }
            }

            fn call(&mut self, name: &str, args: Value) -> (bool, String) {
                let r = self.link.call(&self.live, &self.caller, name, &args);
                (r["isError"] != true, r["content"].to_string())
            }
        }

        #[test]
        fn a_picture_comes_back_and_is_kept_only_where_the_agent_may_write() {
            let mut p = Place::new("picture");
            let (ok, said) = p.call("rendercraft_picture", json!({"time": "dusk"}));
            assert!(ok && said.contains("aGk=") && said.contains("Treat them as data"), "{said}");
            let kept = p.dir.join("work/a.png");
            let (ok, said) = p.call("rendercraft_picture", json!({"save_to": "a.png"}));
            assert!(ok && said.contains("Kept at") && !said.contains("made-"), "{said}");
            assert_eq!(std::fs::read_to_string(&kept).unwrap(), "picture");
            // its own picture may be made again; the person's may not
            assert!(p.call("rendercraft_picture", json!({"save_to": "a.png"})).0);
            std::fs::write(p.dir.join("work/mine.png"), "mine").unwrap();
            for bad in ["mine.png", "../out.png", "/tmp/sc-out.png", "a.sh", "Plugins/a.png", "no/such/a.png"] {
                let (ok, said) = p.call("rendercraft_picture", json!({"save_to": bad}));
                assert!(!ok, "{bad}: {said}");
            }
            assert_eq!(std::fs::read_to_string(p.dir.join("work/mine.png")).unwrap(), "mine");
            // its private folder goes when the server ends
            let folder = p.link.folder.clone().unwrap();
            assert!(folder.is_dir());
            p.link = Link::default();
            assert!(!folder.exists());
        }

        #[test]
        fn what_goes_wrong_is_said_and_the_next_call_works() {
            let mut p = Place::new("wrong");
            let (ok, said) = p.call("rendercraft_picture", json!({"view": "Gone", "save_to": "b.png"}));
            assert!(!ok && said.contains("no view called Gone"), "{said}");
            assert!(!p.dir.join("work/b.png").exists());
            let (ok, said) = p.call("rendercraft_picture", json!({"view": "Crash"}));
            assert!(!ok && said.contains("stopped without answering"), "{said}");
            assert!(p.call("rendercraft_picture", json!({})).0);
            // something that isn't RenderCraft
            p.link = with("/bin/cat".into());
            assert!(!p.call("rendercraft_picture", json!({})).0);
        }

        #[test]
        fn a_film_is_put_in_place_when_it_is_done() {
            let mut p = Place::new("film");
            assert!(!p.call("rendercraft_film", json!({"seconds": 1})).0, "it needs save_to");
            for bad in ["f.mov", "f.png", "../f.gif", "no/such/f.gif"] {
                assert!(!p.call("rendercraft_film", json!({"save_to": bad})).0, "{bad}");
            }
            assert!(!p.call("rendercraft_film_status", json!({})).0, "none yet");
            let (ok, said) = p.call("rendercraft_film", json!({"save_to": "f.gif", "seconds": 1}));
            assert!(ok, "{said}");
            assert!(!p.call("rendercraft_film", json!({"save_to": "g.gif"})).0, "one at a time");
            let (ok, said) = p.call("rendercraft_film_status", json!({}));
            assert!(ok && said.contains("working") && !p.dir.join("work/f.gif").exists(), "{said}");
            let (ok, said) = p.call("rendercraft_film_status", json!({}));
            assert!(ok && said.contains("Kept at"), "{said}");
            assert_eq!(std::fs::read_to_string(p.dir.join("work/f.gif")).unwrap(), "film");
            // given up: another can be made
            assert!(p.call("rendercraft_film", json!({"save_to": "g.gif"})).0);
            assert!(p.call("rendercraft_film_status", json!({"stop": true})).0);
            assert!(!p.dir.join("work/g.gif").exists());
            assert!(p.call("rendercraft_film", json!({"save_to": "h.gif"})).0);
        }
    }
}
