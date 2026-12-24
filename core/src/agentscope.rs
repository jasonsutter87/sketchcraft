//! What an agent may change when it is asked from the AI panel, checked by the engine after every call and never left to
//! the agent: with something pinned, only that; otherwise anything, except that deleting what was there before it
//! started needs the person's yes. A call that goes further is taken back whole.

use crate::history::{patch_between, Patch};
use crate::model::Model;
use crate::nesting;
use crate::Id;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};

/// The limits of one run (`sketchcraft mcp --only 12,15`, `--ask-deletes`, `--record FILE`).
#[derive(Default)]
pub struct Limits {
    /// the pinned groups and placements; empty: the whole model
    pub only: Vec<Id>,
    /// deleting something that was in the model when the run began is refused, so the agent has to ask
    pub ask_deletes: bool,
    /// ... except these, which the person said yes to (`--may-delete 28,31`)
    pub may_delete: Vec<Id>,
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

/// The commands made to take things out of a model: after one, everything the person had is looked for, down to single
/// faces. (Reshaping swaps faces too, and that is not deleting. An object that is gone is asked about whatever the
/// command was: joining two solids uses one up.)
fn deletes(cmd: &str) -> bool {
    matches!(cmd, "delete" | "new" | "open" | "purge" | "purge_materials" | "delete_material" | "delete_view" | "sheet_delete" | "sheet_item_delete" | "clear_guides" | "dissolve" | "collapse_edge" | "anim_clear" | "undo" | "redo")
}

/// The commands that put an object in another form and keep all of it: what comes out is still the person's.
fn keeps(cmd: &str) -> bool {
    matches!(cmd, "explode" | "ungroup" | "group" | "make_component" | "make_unique")
}

/// A group, placement, face or edge, and the component it is in (None: the model itself).
type Key = (Option<Id>, Id);

fn each_model<'a>(m: &'a Model) -> impl Iterator<Item = (Option<Id>, &'a Model)> {
    std::iter::once((None, m)).chain(m.definitions.iter().map(|(id, d)| (Some(*id), &*d.model)))
}

fn model_of(m: &Model, d: Option<Id>) -> Option<&Model> {
    d.map_or(Some(m), |d| m.definitions.get(&d).map(|d| &*d.model))
}

fn things_of(m: &Model) -> BTreeSet<Key> {
    each_model(m).flat_map(|(d, m)| m.groups.keys().chain(m.instances.keys()).map(move |id| (d, *id))).collect()
}

fn shapes_of(m: &Model) -> BTreeSet<Key> {
    each_model(m).flat_map(|(d, m)| m.faces.keys().chain(m.edges.keys()).map(move |id| (d, *id))).collect()
}

fn has_thing(m: &Model, k: &Key) -> bool {
    model_of(m, k.0).is_some_and(|m| m.groups.contains_key(&k.1) || m.instances.contains_key(&k.1))
}

fn has_shape(m: &Model, k: &Key) -> bool {
    model_of(m, k.0).is_some_and(|m| m.faces.contains_key(&k.1) || m.edges.contains_key(&k.1))
}

/// What else a person makes in a model: pages, scenes, notes, guides and so on, as (kind, which one) and its name.
fn extras_of(m: &Model) -> BTreeMap<(&'static str, String), String> {
    let mut out = BTreeMap::new();
    let mut add = |kind: &'static str, key: String, name: &str| drop(out.insert((kind, key), if name.is_empty() { kind.to_string() } else { name.to_string() }));
    m.sheets.iter().for_each(|(id, s)| add("sheet", id.to_string(), &s.name));
    m.sheet_items.keys().for_each(|id| add("sheet item", id.to_string(), ""));
    m.views.iter().for_each(|v| add("scene", v.name.clone(), &v.name));
    m.guides.iter().for_each(|g| add("guide", g.id.to_string(), ""));
    m.annotations.iter().for_each(|a| add("note", a.id().to_string(), ""));
    m.sections.iter().for_each(|s| add("section", s.id.to_string(), &s.name));
    m.clouds.keys().for_each(|id| add("scan", id.to_string(), ""));
    m.materials.keys().for_each(|n| add("material", n.clone(), n));
    if m.anim.has_keys() {
        add("animation", String::new(), "");
    }
    out
}

/// What was in the model when the run began: deleting any of it needs a yes.
pub struct Original {
    things: BTreeSet<Key>,
    shapes: BTreeSet<Key>,
    extras: BTreeSet<(&'static str, String)>,
}

impl Original {
    /// `may`: what the person already said yes to deleting, with all that is in it.
    pub fn of(m: &Model, may: &[Id]) -> Original {
        let free = inside(m, may);
        let parts: BTreeSet<Id> = free.iter().filter_map(|id| m.instances.get(id)).map(|i| i.def).collect();
        let kept = |d: Option<Id>, own: Option<Id>| d.map_or(!own.is_some_and(|o| free.contains(&o)), |d| !parts.contains(&d));
        let shapes = each_model(m).flat_map(|(d, m)| m.faces.iter().map(|(id, f)| (*id, f.group)).chain(m.edges.iter().map(|(id, e)| (*id, e.group))).filter(move |(_, g)| kept(d, *g)).map(move |(id, _)| (d, id)));
        Original { things: things_of(m).into_iter().filter(|k| kept(k.0, Some(k.1))).collect(), shapes: shapes.collect(), extras: extras_of(m).into_keys().collect() }
    }

    /// Follow one call, command by command.
    pub fn watch(&self, m: &Model) -> Watch {
        Watch { gone: self.things.iter().filter(|k| !has_thing(m, k)).copied().collect(), ..Watch::default() }
    }

    /// The call stays: what it put in another form is the person's in that form too.
    pub fn accept(&mut self, w: Watch) {
        self.things.extend(w.new_things);
        self.shapes.extend(w.new_shapes);
    }
}

/// What the commands of one call took out of the model.
#[derive(Default)]
pub struct Watch {
    /// objects that are not there any more and need no asking (or were not there when the call began)
    gone: BTreeSet<Key>,
    lost: BTreeSet<Key>,
    lost_shapes: BTreeSet<Key>,
    lost_extras: BTreeSet<(&'static str, String)>,
    /// the person's things in a new form
    new_things: BTreeSet<Key>,
    new_shapes: BTreeSet<Key>,
    /// the person's things whose form changed in this call
    changed: BTreeSet<Key>,
    was: Option<(BTreeSet<Key>, BTreeSet<Key>)>,
    /// a run of deleting commands: what was missing before the first of them
    run: Option<(BTreeSet<Key>, BTreeSet<(&'static str, String)>)>,
}

impl Watch {
    fn missing(&self, o: &Original, m: &Model) -> BTreeSet<Key> {
        o.shapes.iter().chain(&self.new_shapes).filter(|k| !has_shape(m, k)).copied().collect()
    }

    fn end_run(&mut self, o: &Original, m: &Model) {
        let Some((shapes, extras)) = self.run.take() else { return };
        self.lost_shapes.extend(self.missing(o, m).difference(&shapes));
        let now = extras_of(m);
        self.lost_extras.extend(extras.into_iter().filter(|k| o.extras.contains(k) && !now.contains_key(k)));
    }

    pub fn before(&mut self, o: &Original, cmd: &str, m: &Model) {
        if deletes(cmd) {
            if self.run.is_none() {
                self.run = Some((self.missing(o, m), extras_of(m).into_keys().collect()));
            }
            return;
        }
        self.end_run(o, m);
        self.was = keeps(cmd).then(|| (things_of(m), shapes_of(m)));
    }

    pub fn after(&mut self, o: &Original, cmd: &str, m: &Model) {
        let gone: Vec<Key> = o.things.iter().chain(&self.new_things).filter(|k| !self.gone.contains(k) && !has_thing(m, k)).copied().collect();
        self.gone.extend(&gone);
        let Some((things, shapes)) = self.was.take() else {
            self.lost.extend(gone);
            return;
        };
        let theirs = |k: &Key| o.shapes.contains(k) || self.new_shapes.contains(k);
        if cmd == "make_unique" || !gone.is_empty() || shapes.iter().any(|k| theirs(k) && !has_shape(m, k)) {
            self.new_things.extend(things_of(m).difference(&things));
            self.new_shapes.extend(shapes_of(m).difference(&shapes));
        }
        self.changed.extend(gone);
    }

    /// What the person had and the call deleted, by the names they know (`base`: the model before the call).
    pub fn deleted(&mut self, o: &Original, base: &Model, after: &Model) -> Vec<Thing> {
        self.end_run(o, after);
        let loose = || Thing { kind: "loose", id: None, name: String::new() };
        // something inside a component: a placement of it, as that is what they see
        let named = |d: Option<Id>, own: Option<Id>| match d {
            None => own.map_or_else(loose, |id| object(base, id)),
            Some(d) => match base.instances.iter().find(|(_, i)| i.def == d) {
                Some((id, _)) => object(base, *id),
                None => Thing { kind: "copies", id: None, name: base.definitions.get(&d).map(|d| d.name.clone()).unwrap_or_default() },
            },
        };
        let mut out = BTreeSet::new();
        let mut unknown = false;
        for k in &self.lost {
            if has_thing(base, k) {
                out.insert(named(k.0, Some(k.1)));
            } else {
                unknown = true;
            }
        }
        for k in &self.lost_shapes {
            match model_of(base, k.0).filter(|_| has_shape(base, k)) {
                Some(m) => drop(out.insert(named(k.0, m.faces.get(&k.1).map(|f| f.group).or_else(|| m.edges.get(&k.1).map(|e| e.group)).flatten()))),
                None => unknown = true,
            }
        }
        // it was put in another form first, in this same call: named as it was
        if unknown {
            let from: Vec<Thing> = self.changed.iter().filter(|k| has_thing(base, k)).map(|k| named(k.0, Some(k.1))).collect();
            if from.is_empty() {
                out.insert(loose());
            }
            out.extend(from);
        }
        let extras = extras_of(base);
        out.extend(self.lost_extras.iter().map(|k| Thing { kind: if k.0 == "material" { "material" } else { "setting" }, id: None, name: extras.get(k).cloned().unwrap_or_else(|| k.0.to_string()) }));
        out.into_iter().collect()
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
