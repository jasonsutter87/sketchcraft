//! What an agent may change when it is asked from the AI panel, checked by the engine after every call and never left to
//! the agent: with something pinned, only that; otherwise anything, except that deleting what was there before it
//! started needs the person's yes. A call that goes further is taken back whole.

use crate::history::{patch_between, Patch};
use crate::model::Model;
use crate::nesting;
use crate::Id;
use serde::Serialize;
use std::collections::BTreeSet;

/// The limits of one run (`sketchcraft mcp --only 12,15`, `--ask-deletes`, `--record FILE`).
#[derive(Default)]
pub struct Limits {
    /// the pinned groups and placements; empty: the whole model
    pub only: Vec<Id>,
    /// deleting something that was in the model when the run began is refused, so the agent has to ask
    pub ask_deletes: bool,
    /// where each call's changes are written down, for "Undo this" (one JSON line per call)
    pub record: Option<std::path::PathBuf>,
}

/// Something a call changed that it should have left alone.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct Thing {
    /// "object" (a group or a placement), "loose", "copies" (of a shared component), "material" or "setting"
    pub kind: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<Id>,
    pub name: String,
}

/// The pinned things with everything inside them.
fn inside(m: &Model, only: &[Id]) -> BTreeSet<Id> {
    let mut all = m.subtrees(only);
    all.extend(m.instances.iter().filter(|(_, i)| i.parent.is_some_and(|p| all.contains(&p))).map(|(id, _)| *id).collect::<Vec<_>>());
    all
}

/// The top-level thing `id` belongs to, as the person sees it.
fn object(m: &Model, id: Id) -> Thing {
    let mut at = m.instances.get(&id).and_then(|i| i.parent).unwrap_or(id);
    // (a file could hold a loop of parents)
    for _ in 0..10_000 {
        match m.groups.get(&at).and_then(|g| g.parent) {
            Some(p) => at = p,
            None => break,
        }
    }
    let name = m.groups.get(&at).map(|g| g.name.clone()).or_else(|| {
        let i = m.instances.get(&at)?;
        Some(if i.name.is_empty() { m.definitions.get(&i.def).map(|d| d.name.clone()).unwrap_or_default() } else { i.name.clone() })
    });
    Thing { kind: "object", id: Some(at), name: name.unwrap_or_default() }
}

/// The components a placement outside the pin draws, at any depth.
fn used_outside(m: &Model, mine: &BTreeSet<Id>) -> BTreeSet<Id> {
    let mut out = BTreeSet::new();
    let mut todo: Vec<Id> = m.instances.iter().filter(|(id, _)| !mine.contains(id)).map(|(_, i)| i.def).collect();
    while let Some(d) = todo.pop() {
        if out.insert(d) {
            todo.extend(m.definitions.get(&d).into_iter().flat_map(|d| d.model.instances.values().map(|i| i.def)));
        }
    }
    out
}

/// What a call changed outside `only` (nothing: it kept to the pin).
pub fn outside(before: &Model, after: &Model, patch: &Patch, only: &[Id]) -> Vec<Thing> {
    let (was, is) = (inside(before, only), inside(after, only));
    let mut out = BTreeSet::new();
    let mut moved: BTreeSet<Id> = BTreeSet::new();
    let shared = used_outside(before, &was);
    patch.each(|part, key, b, a| {
        let id = key.parse::<Id>().ok();
        match part {
            "vertices" => {
                if let (Some(id), Some(_)) = (id, b) {
                    moved.insert(id);
                }
            }
            "edges" | "faces" => {
                for (m, mine, v) in [(before, &was, b), (after, &is, a)] {
                    let Some(v) = v else { continue };
                    match v["group"].as_u64().map(|g| g as Id) {
                        Some(g) if mine.contains(&g) => {}
                        Some(g) => drop(out.insert(object(m, g))),
                        None => drop(out.insert(Thing { kind: "loose", id: None, name: String::new() })),
                    }
                }
            }
            "groups" | "instances" => {
                for (m, mine, v) in [(before, &was, b), (after, &is, a)] {
                    if let (Some(id), Some(_)) = (id, v) {
                        if !mine.contains(&id) {
                            out.insert(object(m, id));
                        }
                    }
                }
            }
            // a component drawn elsewhere too: those copies would change with it
            "definitions" => {
                if let (Some(id), Some(_)) = (id, b) {
                    if shared.contains(&id) {
                        out.insert(Thing { kind: "copies", id: Some(id), name: before.definitions.get(&id).map(|d| d.name.clone()).unwrap_or_default() });
                    }
                }
            }
            // a new material is fine; one the model had may be on anything
            "materials" => {
                if b.is_some() {
                    out.insert(Thing { kind: "material", id: None, name: key.to_string() });
                }
            }
            "tags" | "tag_colors" if b.is_none() => {}
            "classes" | "shadows" | "cages" if id.is_some_and(|id| was.contains(&id) || is.contains(&id)) => {}
            // where the agent works, and what follows the pinned thing by itself (an attached dimension)
            "active_group" | "active_tag" | "annotations" | "guides" => {}
            _ => drop(out.insert(Thing { kind: "setting", id: None, name: part.replace('_', " ") })),
        }
    });
    // a corner the pinned thing shares with something else
    if !moved.is_empty() {
        for e in before.edges.values().filter(|e| moved.contains(&e.a) || moved.contains(&e.b)) {
            match e.group {
                Some(g) if was.contains(&g) => {}
                Some(g) => drop(out.insert(object(before, g))),
                None => drop(out.insert(Thing { kind: "loose", id: None, name: String::new() })),
            }
        }
    }
    out.into_iter().collect()
}

/// The commands that take things out of a model for good (grouping, exploding or making a component keeps what was there).
pub fn deletes(cmd: &str) -> bool {
    matches!(cmd, "delete" | "new" | "open")
}

/// The top-level things of the model when the run began, and what is pinned wherever it is: deleting one needs a yes.
pub struct Original {
    things: BTreeSet<Id>,
    loose: BTreeSet<Id>,
}

impl Original {
    pub fn of(m: &Model, only: &[Id]) -> Original {
        let groups = m.groups.iter().filter(|(_, g)| g.parent.is_none()).map(|(id, _)| *id);
        let placed = m.instances.iter().filter(|(_, i)| i.parent.is_none()).map(|(id, _)| *id);
        Original { things: groups.chain(placed).chain(only.iter().copied()).collect(), loose: m.faces.iter().filter(|(_, f)| f.group.is_none()).map(|(id, _)| *id).collect() }
    }

    /// What the person had that a call deleted.
    pub fn gone(&self, before: &Model, after: &Model) -> Vec<Thing> {
        let here = |m: &Model, id: &Id| m.groups.contains_key(id) || m.instances.contains_key(id);
        let mut out: Vec<Thing> = self.things.iter().filter(|id| here(before, id) && !here(after, id)).map(|id| object(before, *id)).collect();
        if self.loose.iter().any(|f| before.faces.contains_key(f) && !after.faces.contains_key(f)) {
            out.push(Thing { kind: "loose", id: None, name: String::new() });
        }
        out
    }
}

/// Take the recorded calls back off `current`, newest first. The second part names what somebody changed since: that is
/// left as they have it.
pub fn undo_recorded(current: &Model, lines: &str) -> Result<(Model, Vec<String>), String> {
    let mut patches = Vec::new();
    for line in lines.lines().filter(|l| !l.trim().is_empty()) {
        patches.push(serde_json::from_str::<Patch>(line).map_err(|e| format!("the record of that answer can't be read ({e})"))?);
    }
    let mut model = current.clone();
    let mut kept = Vec::new();
    for p in patches.iter().rev() {
        let (m, k) = p.revert_partial(&model)?;
        model = m;
        kept.extend(k);
    }
    kept.sort();
    kept.dedup();
    model.check_nesting(nesting::MAX_EXPANDED)?;
    Ok((model, kept))
}

/// The changes of one call.
pub fn changes(before: &Model, after: &Model) -> Patch {
    patch_between(before, after)
}

/// The line the panel reads to offer a button (`word`: "outside" or "delete"), and what the agent is told to do.
pub fn refusal(word: &str, things: &[Thing]) -> String {
    let line = serde_json::json!({ "sketchcraft_refused": word, "things": things });
    let said = match word {
        "delete" => "This would delete something the person made. Nothing was changed. Do not try another way: stop, and say in one sentence what you would delete and why. They have a button to allow it.",
        _ => "This changed something other than what the person pinned, so all of this call was undone. Work inside the pinned object: `edit` it first and draw there, or change it by its id. If it is one of several copies of a component, use make_unique on it first; make a new material instead of changing one. If the request can't be done without the rest, do what you can, then say in one sentence what else would have to change. They have a button to allow it.",
    };
    format!("{line}\n{said}")
}

/// `--only 12,15` read back: ids and nothing else.
pub fn ids(s: &str) -> Option<Vec<Id>> {
    s.split(',').map(|x| x.trim().parse::<Id>().ok()).collect()
}
