//! Experimental pine foliage. A top-level trunk placement carries a seed and
//! branch tips in its local coordinates. Only the trunk is editable geometry.
//! The viewport gets pickable pads. The native renderer grows sprays at the
//! projected size of each pad, including coarse silhouettes for indirect rays.
use crate::model::{Id, Model};
use glam::{DMat4, DVec3};
use std::f64::consts::TAU;

mod garden;
const ATTR: &str = "pine_crowns_v1";
const GARDEN: &str = "garden_v1";
const MAX_PADS: usize = 2048;
const DETAIL_BUDGET: usize = 520_000;

#[derive(serde::Deserialize)]
struct Recipe {
    seed: u32,
    pads: Vec<[f64; 4]>,
}

#[derive(serde::Deserialize)]
struct GardenRecipe {
    seed: u32,
    kind: garden::Kind,
}

struct Pad {
    owner: Id,
    seed: u32,
    kind: Option<garden::Kind>,
    transform: DMat4,
    pixels: f64,
}

type Color = [u8; 3];
type Emit<'a> = dyn FnMut(Id, [DVec3; 3], Color) + 'a;

// Keep separate streams for the branches and their needles. Zooming in adds
// needles without moving the shoots, and changing the camera never edits a seed.
struct Random(u32);
impl Random {
    fn unit(&mut self) -> f64 {
        self.0 = self.0.wrapping_mul(1664525).wrapping_add(1013904223);
        self.0 as f64 / 4294967296.
    }
}

fn radial(angle: f64) -> DVec3 {
    DVec3::new(angle.cos(), angle.sin(), 0.)
}

impl Pad {
    fn cost(&self, level: usize) -> usize {
        self.kind
            .map_or([0, 1288, 4228, 15008][level], |kind| kind.cost(level))
    }

    fn grow(&self, level: usize, emit: &mut Emit<'_>) {
        let mut triangle = |a, b, c, color| {
            emit(
                self.owner,
                [a, b, c].map(|p| self.transform.transform_point3(p)),
                color,
            )
        };
        if let Some(kind) = self.kind {
            return kind.grow(self.seed, level, &mut triangle);
        }
        let mut rng = Random(self.seed);
        let start = rng.unit() * TAU;
        for i in 0..7 {
            let a = start + i as f64 * 2.4;
            let dir = radial(a);
            let center = dir * (0.62 * (i as f64 / 6.).sqrt())
                + DVec3::Z * (0.25 - 0.048 * i as f64 + 0.1 * rng.unit());
            if level == 0 {
                let top = center + DVec3::Z * 0.19;
                let low = center - DVec3::Z * 0.16;
                for k in 0..5 {
                    let b = a + k as f64 * TAU / 5.;
                    let p = center + radial(b) * 0.43;
                    let q = center + radial(b + TAU / 5.) * 0.43;
                    triangle(
                        p,
                        q,
                        top,
                        [[62, 98, 58], [75, 114, 65], [50, 85, 58]][i % 3],
                    );
                    triangle(q, p, low, [32, 60, 46]);
                }
                continue;
            }
            // A low fan of secondary branches with staggered terminal shoots.
            let root = DVec3::new(0., 0., -0.14);
            let side = radial(a + TAU / 4.) * 0.025;
            triangle(root - side, root + side, center, [83, 63, 40]);
            triangle(
                root - DVec3::Z * 0.02,
                root + DVec3::Z * 0.02,
                center,
                [76, 55, 38],
            );
            for j in 0..7 {
                let angle = a + j as f64 * 2.4 + rng.unit() * 0.38;
                let outward = radial(angle);
                let tip = center
                    + outward * (0.31 * (j as f64 / 6.).sqrt())
                    + DVec3::Z * (0.085 - 0.023 * j as f64 + 0.065 * rng.unit());
                triangle(center - side * 0.5, center + side * 0.5, tip, [69, 70, 37]);
                let tone = rng.unit();
                for k in 0..5 {
                    let axis = radial(angle + k as f64 * 2.4);
                    let base =
                        tip + axis * (0.13 * rng.unit()) + DVec3::Z * (rng.unit() - 0.5) * 0.12;
                    let seed = rng.0;
                    let mut needles = Random(seed.rotate_left(13));
                    let count = [0, 5, 17, 61][level];
                    let width = [0., 0.068, 0.027, 0.009][level];
                    for n in 0..count {
                        let b = n as f64 * 2.4 + angle + needles.unit() * 0.48;
                        let ray = radial(b);
                        let up = needles.unit() * 1.55 - 0.35;
                        let vec = (ray + axis * 0.38 + DVec3::Z * up).normalize();
                        let from = base + (axis + DVec3::Z) * needles.unit() * 0.069;
                        let to = from + vec * (0.09 + 0.135 * needles.unit());
                        let w = radial(b + TAU / 4.) * width * (0.6 + 0.45 * needles.unit());
                        let light =
                            (tone * 0.25 + needles.unit() * 0.4 + 0.18 * up + 0.55 * base.z)
                                .clamp(0., 0.999);
                        let colors = [
                            [23, 52, 38],
                            [33, 70, 42],
                            [45, 86, 48],
                            [64, 105, 52],
                            [81, 123, 60],
                            [109, 141, 65],
                            [134, 157, 77],
                        ];
                        triangle(from - w, from + w, to, colors[(light * 7.) as usize]);
                    }
                }
            }
        }
    }
}

fn projected(t: DMat4, o: &crate::pt::PtOpts) -> f64 {
    let eye = DVec3::from(o.camera.eye);
    let view = (DVec3::from(o.camera.target) - eye).normalize_or_zero();
    let d = t.transform_point3(DVec3::ZERO) - eye;
    let radius = t
        .x_axis
        .length()
        .max(t.y_axis.length())
        .max(t.z_axis.length())
        * 1.3;
    let z = d.dot(view);
    let tan = (o.camera.fov.to_radians() / 2.).tan().max(0.001);
    let aspect = o.width as f64 / o.height.max(1) as f64;
    // Conservative cone around the image diagonal. Behind-camera trees can
    // still cast shadows or be reflected, so give them the distant mesh.
    if z < -radius || (d - view * z).length() > (z + radius) * tan * aspect.hypot(1.) + radius {
        return 0.;
    }
    radius * o.height as f64 / (tan * z.max(0.001))
}

/// Read a placement's recipe. None: it has none. Err: it has one that isn't drawn, and why.
fn recipe(inst: &crate::model::Instance) -> Option<Result<(Recipe, Option<garden::Kind>), &'static str>> {
    let pine = inst.attrs.get(ATTR);
    let raw = pine.or_else(|| inst.attrs.get(GARDEN))?;
    const UNREADABLE: &str = "its recipe can't be read";
    if raw.len() > 2048 {
        return Some(Err("its recipe is too long"));
    }
    let (r, kind) = if pine.is_some() {
        match serde_json::from_str::<Recipe>(raw) {
            Ok(r) => (r, None),
            Err(_) => return Some(Err(UNREADABLE)),
        }
    } else {
        match serde_json::from_str::<GardenRecipe>(raw) {
            Ok(g) => (Recipe { seed: g.seed, pads: vec![[0., 0., 0., 1.]] }, Some(g.kind)),
            Err(_) => return Some(Err(UNREADABLE)),
        }
    };
    if r.pads.is_empty() || r.pads.len() > 12 || r.pads.iter().any(|p| p[3] <= 0. || p.iter().any(|x| x.abs() > 1000.)) {
        return Some(Err("its recipe is out of range"));
    }
    Some(Ok((r, kind)))
}

/// Is this top-level placement one that a plant grows on? (Its own geometry is the trunk or the anchor.)
pub(crate) fn owners(m: &Model) -> std::collections::BTreeSet<Id> {
    m.instances.iter().filter(|(_, i)| matches!(recipe(i), Some(Ok(_)))).map(|(&id, _)| id).collect()
}

/// The placements with a recipe that isn't drawn, and why.
pub(crate) fn unread(m: &Model) -> Vec<(Id, &'static str)> {
    m.instances.iter().filter_map(|(&id, i)| recipe(i)?.err().map(|why| (id, why))).collect()
}

fn pads(m: &Model, camera: Option<&crate::pt::PtOpts>) -> Vec<Pad> {
    let mut pads = Vec::new();
    'trees: for (&owner, inst) in &m.instances {
        let Some(Ok((r, kind))) = recipe(inst) else {
            continue;
        };
        if inst.hidden || !m.tag_visible(&inst.tag) || !m.group_visible(inst.parent) {
            continue;
        }
        let Some(def) = m.definitions.get(&inst.def) else {
            continue;
        };
        if def.face_me {
            continue;
        }
        for world in Model::placement_transforms(m, inst, def) {
            for (i, &[x, y, z, radius]) in r.pads.iter().enumerate() {
                let t = world
                    * DMat4::from_translation(DVec3::new(x, y, z))
                    * DMat4::from_scale(DVec3::splat(radius));
                if ![DVec3::ZERO, DVec3::X, DVec3::Y, DVec3::Z]
                    .iter()
                    .all(|p| crate::model::sane3(t.transform_point3(*p)))
                {
                    continue;
                }
                pads.push(Pad {
                    owner,
                    kind,
                    seed: r.seed.wrapping_add((i as u32).wrapping_mul(2654435761)),
                    transform: t,
                    pixels: camera.map_or(0., |o| projected(t, o)),
                });
                if pads.len() == MAX_PADS {
                    break 'trees;
                }
            }
        }
    }
    pads
}

/// The plants of a model for other programs (`scenery::plants`), in the order the renderer reads them.
pub(crate) fn plants(m: &Model) -> Vec<crate::scenery::Plant> {
    pads(m, None).into_iter().map(|p| crate::scenery::Plant { owner: p.owner, kind: p.kind.map_or("pine", garden::Kind::name), seed: p.seed, place: p.transform }).collect()
}

/// Grow one of them, at a detail of 0 (a silhouette) to 3.
pub(crate) fn grow(plant: &crate::scenery::Plant, detail: usize, emit: &mut dyn FnMut([DVec3; 3], Color)) {
    let kind = garden::Kind::named(plant.kind);
    if kind.is_none() && plant.kind != "pine" {
        return;
    }
    let pad = Pad { owner: plant.owner, seed: plant.seed, kind, transform: plant.place, pixels: 0. };
    pad.grow(detail.min(3), &mut |_, points, color| emit(points, color));
}

pub(crate) fn draw(m: &Model, camera: Option<&crate::pt::PtOpts>, emit: &mut Emit<'_>) {
    let mut pads = pads(m, camera);
    pads.sort_by(|a, b| b.pixels.total_cmp(&a.pixels));
    // In a crowded view a few foreground plants can otherwise spend the
    // entire budget before the adjacent trees get even their first LOD.
    let mut reserved = 0;
    for p in &pads {
        if p.pixels <= 24. || reserved + p.cost(1) > DETAIL_BUDGET / 4 {
            break;
        }
        reserved += p.cost(1);
    }
    let mut left = DETAIL_BUDGET - reserved;
    for p in pads {
        crate::deadline::poll();
        let mut level = if p.pixels > 260. {
            3
        } else if p.pixels > 86. {
            2
        } else if p.pixels > 24. {
            1
        } else {
            0
        };
        // Release this pad's share before choosing its highest affordable level.
        if reserved > 0 {
            reserved -= p.cost(1);
            left += p.cost(1);
        }
        while level > 0 && p.cost(level) > left {
            level -= 1;
        }
        if level > 0 {
            left -= p.cost(level);
        }
        p.grow(level, emit);
    }
}
