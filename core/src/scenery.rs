//! What stands round a model without being geometry: its landscape, and the plants that grow from a recipe. For programs
//! that open models with this engine (RenderCraft): they can draw their own version of each from its kind, seed and place,
//! or take the triangles SketchCraft itself draws. Everything here has been checked against the engine's limits.
//! The format is described in docs/SCENERY.md.
use crate::model::{Id, Model};
use glam::{DMat4, DVec3};

/// Every landscape there is (`Model::environment` also names settings that are ordinary geometry, such as the studio).
pub const LANDSCAPES: [&str; 3] = crate::environment::landscape::KINDS;
/// Every kind of plant there is. A rock and a cushion of moss count as plants here.
pub const PLANTS: [&str; 5] = ["pine", "shrub", "maple", "rock", "moss"];

/// One plant, or one bough of a pine: a pine is a trunk of ordinary geometry with several of these on it.
#[derive(Clone, Debug, PartialEq)]
pub struct Plant {
    /// the placed component it grows on
    pub owner: Id,
    /// one of `PLANTS`
    pub kind: &'static str,
    /// the same seed gives the same plant
    pub seed: u32,
    /// from the plant's own space (about one unit in radius, z up) to the model's, in metres
    pub place: DMat4,
}

impl Plant {
    /// The triangles SketchCraft draws for it, in the model's space with sRGB colours. `detail`: 0 (a silhouette, some 70
    /// triangles) to 3 (for a plant that fills the picture, up to some 44,000).
    pub fn triangles(&self, detail: usize, emit: &mut dyn FnMut([DVec3; 3], [u8; 3])) {
        crate::pine::grow(self, detail, emit)
    }
}

/// The visible plants of a model: at most 2,048.
pub fn plants(m: &Model) -> Vec<Plant> {
    crate::pine::plants(m)
}

/// The placed components with a plant recipe that this engine can't draw, and why: to tell the person, not to leave them
/// out in silence.
pub fn unread_plants(m: &Model) -> Vec<(Id, &'static str)> {
    crate::pine::unread(m)
}

/// A landscape and where it goes.
#[derive(Clone, Debug, PartialEq)]
pub struct Landscape {
    /// one of `LANDSCAPES`
    pub kind: &'static str,
    /// the middle of the building's footprint, just under its lowest point
    pub origin: DVec3,
    /// the longer side of the footprint, in metres (1 at least): the landscape is made in units of this
    pub span: f64,
}

impl Landscape {
    /// The triangles SketchCraft draws for it, in the model's space with sRGB colours.
    pub fn triangles(&self, emit: &mut dyn FnMut([DVec3; 3], [u8; 3])) {
        for t in crate::environment::landscape::build(Some(self.kind)) {
            emit(t.points.map(|p| self.origin + p.as_dvec3() * self.span), t.color);
        }
    }
}

/// The model's landscape, laid out round the building. The plants don't count: a rock that reaches below the ground
/// would lower the land and leave the building in the air, and a far tree would stretch it.
pub fn landscape(m: &Model) -> Option<Landscape> {
    let kind = LANDSCAPES.into_iter().find(|k| m.environment.as_deref() == Some(*k))?;
    let plants = crate::pine::owners(m);
    let (mut all, mut building) = (Extent::default(), Extent::default());
    for f in m.world_faces() {
        for p in f.outer.iter().copied() {
            all.add(p);
            if !plants.contains(&f.owner) {
                building.add(p);
            }
        }
    }
    let (origin, span) = building.or(all).place();
    Some(Landscape { kind, origin, span })
}

/// The box round what a landscape is laid out about.
#[derive(Clone, Copy)]
pub(crate) struct Extent {
    lo: DVec3,
    hi: DVec3,
}

impl Default for Extent {
    fn default() -> Self {
        Extent { lo: DVec3::INFINITY, hi: DVec3::NEG_INFINITY }
    }
}

impl Extent {
    pub(crate) fn add(&mut self, p: DVec3) {
        self.lo = self.lo.min(p);
        self.hi = self.hi.max(p);
    }

    pub(crate) fn or(self, other: Self) -> Self {
        if self.lo.x > self.hi.x { other } else { self }
    }

    /// Where the landscape's origin goes, and how long its unit is. (viewport/landscape.ts does the same.)
    pub(crate) fn place(self) -> (DVec3, f64) {
        let Extent { lo, hi } = if self.lo.x > self.hi.x { Extent { lo: DVec3::new(-5.0, -5.0, 0.0), hi: DVec3::new(5.0, 5.0, 0.0) } } else { self };
        let span = (hi.x - lo.x).max(hi.y - lo.y).max(1.0);
        (DVec3::new((lo.x + hi.x) * 0.5, (lo.y + hi.y) * 0.5, lo.z - span * 0.0001), span)
    }
}
