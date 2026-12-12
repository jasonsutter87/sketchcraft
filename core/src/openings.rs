//! Components that cut openings (SketchUp's "cut opening"): a window or door
//! dropped on a wall makes a hole in it, and in a thick wall goes through to
//! the wall's other face, with reveals (the sides of the opening) between.
//!
//! The opening's outline is the component's back: the biggest face lying on
//! one of its own base planes (x, y or z = 0), placed in the world. Cutting
//! draws that outline on the wall the way the Line tool would (which splits
//! the face, or notches it where the outline meets the wall's edge) and
//! removes the piece inside.

use anyhow::{anyhow, bail, Result};
use glam::{DMat4, DVec2, DVec3};
use std::collections::BTreeSet;

use crate::geom;
use crate::model::{pairs, Face, Id, Model};

/// How far off a face's plane a component's back may float and still sit on it, in metres.
const FLAT_TOL: f64 = 0.02;
/// How far behind the face it is cut into the wall's other face may be, in metres (nearest, farthest).
const BEHIND: (f64, f64) = (0.005, 0.6);
/// How closely two corners must meet along a plane to be one corner, in metres.
const CORNER_TOL: f64 = 1e-5;

/// Does the segment a-b lie along one of the edges of the closed outline `rim` (within 0.1 mm)?
fn along_rim(a: DVec3, b: DVec3, rim: &[DVec3]) -> bool {
    let on = |p: DVec3, s: DVec3, e: DVec3| {
        let d = e - s;
        let len2 = d.length_squared();
        if len2 < 1e-18 {
            return false;
        }
        let t = (p - s).dot(d) / len2;
        (-1e-6..=1.0 + 1e-6).contains(&t) && (s + d * t).distance(p) < 1e-4
    };
    // both ends and the middle on the outline (it may carry extra corners along the foot)
    let near = |p: DVec3| (0..rim.len()).any(|k| on(p, rim[k], rim[(k + 1) % rim.len()]));
    near(a) && near(b) && near((a + b) * 0.5)
}

/// The open ring at a component's base, in its own coordinates: a hole's mouth (SketchUp's bench dog hole, a socket).
/// The edges lying on the component's z = 0 plane that only one of its faces uses, joined into one closed loop, with
/// no face of the component on that plane. None if there's no such ring (a solid part has none), or more than one.
pub fn open_rim(def: &Model) -> Option<Vec<DVec3>> {
    use std::collections::HashMap;
    let on = |v: Id| def.p(v).z.abs() < 1e-6;
    if def.faces.values().any(|f| !f.outer.is_empty() && f.outer.iter().all(|&v| on(v))) {
        return None;
    }
    let key = |a: Id, b: Id| if a < b { (a, b) } else { (b, a) };
    let mut uses: HashMap<(Id, Id), usize> = HashMap::new();
    for f in def.faces.values() {
        for l in f.loops() {
            for (a, b) in crate::model::pairs(l) {
                *uses.entry(key(a, b)).or_default() += 1;
            }
        }
    }
    let rim: Vec<(Id, Id)> = def.edges.values().filter(|e| on(e.a) && on(e.b) && uses.get(&key(e.a, e.b)) == Some(&1)).map(|e| (e.a, e.b)).collect();
    if rim.len() < 3 {
        return None;
    }
    let mut next: HashMap<Id, Vec<Id>> = HashMap::new();
    for &(a, b) in &rim {
        next.entry(a).or_default().push(b);
        next.entry(b).or_default().push(a);
    }
    // one loop: every corner has two rim edges, and walking round visits them all
    if next.values().any(|v| v.len() != 2) {
        return None;
    }
    let start = rim[0].0;
    let (mut prev, mut at) = (start, rim[0].1);
    let mut ring = vec![start];
    while at != start {
        if ring.len() > rim.len() {
            return None;
        }
        ring.push(at);
        let n = &next[&at];
        let go = if n[0] == prev { n[1] } else { n[0] };
        prev = at;
        at = go;
    }
    (ring.len() == rim.len()).then(|| ring.iter().map(|&v| def.p(v)).collect())
}

/// The back outline of a component's geometry, in its own coordinates.
pub fn back_outline(def: &Model) -> Option<Vec<DVec3>> {
    let mut best: Option<(f64, Vec<DVec3>)> = None;
    for f in def.faces.values() {
        let pts: Vec<DVec3> = f.outer.iter().map(|v| def.p(*v)).collect();
        if pts.len() < 3 {
            continue;
        }
        // on x = 0, y = 0 or z = 0?
        let on = (0..3).any(|k| pts.iter().all(|p| p[k].abs() < 1e-6));
        if !on {
            continue;
        }
        let a = geom::area(&pts);
        if best.as_ref().is_none_or(|(b, _)| a > *b) {
            best = Some((a, pts));
        }
    }
    best.map(|(_, p)| p)
}

fn inside(p: DVec2, ring: &[DVec2]) -> bool {
    let mut c = false;
    for i in 0..ring.len() {
        let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
        if (a.y > p.y) != (b.y > p.y) && p.x < a.x + (p.y - a.y) / (b.y - a.y) * (b.x - a.x) {
            c = !c;
        }
    }
    c
}

/// Draw `outline` on the faces of its plane in `group`, then delete the
/// pieces now inside it. Returns how many were removed.
pub(crate) fn cut_on_plane(m: &mut Model, outline: &[DVec3], n: DVec3, group: Option<Id>) -> Result<usize> {
    let keep = m.active_group;
    m.active_group = group;
    let r = (|| {
        for i in 0..outline.len() {
            m.draw_line(outline[i], outline[(i + 1) % outline.len()])?;
        }
        let (u, v) = geom::basis(n);
        let to2 = |p: DVec3| DVec2::new(p.dot(u), p.dot(v));
        let ring: Vec<DVec2> = outline.iter().map(|p| to2(*p)).collect();
        let w = n.dot(outline[0]);
        // faces on this plane whose middle is inside the outline, and that
        // don't reach outside it
        let dead: Vec<Id> = m
            .faces
            .iter()
            .filter(|(_, f)| f.group == group)
            .filter(|(id, f)| {
                let pts: Vec<DVec3> = f.outer.iter().map(|x| m.p(*x)).collect();
                pts.iter().all(|p| (p.dot(n) - w).abs() < 1e-5) && m.normal(**id).dot(n).abs() > 1.0 - 1e-6 && {
                    let c = to2(geom::centroid(&pts));
                    inside(c, &ring) && pts.iter().all(|p| {
                        let q = to2(*p);
                        // on or inside (corners of the outline sit on its edge)
                        inside(q, &ring) || ring.iter().zip(ring.iter().cycle().skip(1)).any(|(a, b)| {
                            let d = *b - *a;
                            let t = ((q - *a).dot(d) / d.length_squared()).clamp(0.0, 1.0);
                            (*a + d * t).distance(q) < 1e-5
                        })
                    })
                }
            })
            .map(|(id, _)| *id)
            .collect();
        for id in &dead {
            m.faces.remove(id);
        }
        Ok(dead.len())
    })();
    m.active_group = keep;
    r
}

/// Cut the opening for a component placed with `transform` against face
/// `host`; through the wall when the face behind is near and parallel.
/// Returns how many faces were opened (1, or 2 through a thick wall).
pub fn cut(m: &mut Model, def: &Model, transform: DMat4, host: Id) -> Result<usize> {
    // a door or window in a remembered wall is part of it, not a hand edit: the wall can still be rebuilt (#263)
    let group = m.faces.get(&host).and_then(|f| f.group);
    let fresh = group.and_then(|g| m.groups.get(&g)?.recipe.as_ref().map(|r| (g, glam::DMat4::from_cols_array(&r.frame), r.print))).filter(|&(g, frame, print)| m.part_print(g, frame) == print);
    let r = cut_into(m, def, transform, host);
    if let (Ok(_), Some((g, frame, _))) = (&r, fresh) {
        let print = m.part_print(g, frame);
        if let Some(r) = m.groups.get_mut(&g).and_then(|g| g.recipe.as_mut()) {
            r.print = print;
        }
    }
    r
}

fn cut_into(m: &mut Model, def: &Model, transform: DMat4, host: Id) -> Result<usize> {
    let Some(local) = back_outline(def) else { bail!("this component has no flat back to cut an opening with") };
    let f = m.faces.get(&host).cloned().ok_or_else(|| anyhow::anyhow!("no face {host}"))?;
    let n = m.normal(host);
    let w = n.dot(m.p(f.outer[0]));
    let mut outline: Vec<DVec3> = local.iter().map(|p| transform.transform_point3(*p)).collect();
    // the back sits on the wall: flatten it onto the face's plane (it may float a hair off)
    if outline.iter().any(|p| (p.dot(n) - w).abs() > FLAT_TOL) {
        bail!("the component's back isn't on that face");
    }
    for p in &mut outline {
        *p -= n * (p.dot(n) - w);
    }
    // the wall face's own outline, before the cut: an opening edge lying along it (a door's foot) gets no reveal
    let rim = m.pts(&f.outer);
    let group = f.group;
    // an opening whose foot is on the wall's own foot (a door) is cut out of the faces as a region (holes and other
    // doors on the face don't matter); drawing its lines instead lets the line tool close loops through the
    // outlines left by earlier doors, or through the hole of a closed wall's bottom
    let foot = (0..outline.len()).any(|i| along_rim(outline[i], outline[(i + 1) % outline.len()], &rim));
    let cut_region = |m: &mut Model, poly: &[DVec3]| -> Result<usize> {
        let keep = m.active_group;
        m.active_group = group;
        let r = m.remove_footprint(poly);
        m.active_group = keep;
        r
    };
    let mut opened = if foot { cut_region(m, &outline)? } else { cut_on_plane(m, &outline, n, group)? };
    if opened == 0 {
        bail!("the opening doesn't fit on that face");
    }
    // a thick wall: the parallel face behind, within 60 cm, that the opening's middle crosses
    let c = geom::centroid(&outline);
    let (u, v) = geom::basis(n);
    let behind = m
        .faces
        .iter()
        .filter(|(_, g)| g.group == group)
        .filter_map(|(id, g)| {
            let gn = m.normal(*id);
            if gn.dot(n) > -1.0 + 1e-6 {
                return None;
            }
            let d = w - n.dot(m.p(g.outer[0])); // how far back
            if !(BEHIND.0..=BEHIND.1).contains(&d) {
                return None;
            }
            let ring: Vec<DVec2> = g.outer.iter().map(|x| DVec2::new(m.p(*x).dot(u), m.p(*x).dot(v))).collect();
            inside(DVec2::new(c.dot(u), c.dot(v)), &ring).then_some(d)
        })
        .fold(None, |a: Option<f64>, d| Some(a.map_or(d, |a| a.min(d))));
    if let Some(d) = behind {
        let back: Vec<DVec3> = outline.iter().map(|p| *p - n * d).collect();
        opened += if foot { cut_region(m, &back)? } else { cut_on_plane(m, &back, -n, group)? };
        // reveals: a side face for each edge of the opening, facing into it
        let keep = m.active_group;
        m.active_group = group;
        let mut feet: Vec<[DVec3; 2]> = Vec::new();
        for i in 0..outline.len() {
            let j = (i + 1) % outline.len();
            let quad = [outline[i], outline[j], back[j], back[i]];
            // along the wall's own edge (a door's foot on the floor) there is no side to fill: the quad lies on the
            // wall's bottom face, so drawing it splits that face, and the piece across the doorway goes (kept as a
            // reveal it lay across the opening and left the wall with open edges)
            if along_rim(outline[i], outline[j], &rim) {
                if let Err(e) = m.remove_footprint(&quad) {
                    m.active_group = keep;
                    return Err(e);
                }
                feet.push([outline[i], outline[j]]);
                feet.push([back[i], back[j]]);
                continue;
            }
            if let Ok(id) = m.add_polygon(&quad) {
                let mid = (quad[0] + quad[1] + quad[2] + quad[3]) / 4.0;
                if m.normal(id).dot(c - n * (d / 2.0) - mid) < 0.0 {
                    if let Some(face) = m.faces.get_mut(&id) {
                        face.reverse();
                    }
                }
            }
        }
        // the doorway's foot has no face on either side now; edges left behind along it would let a later cut close
        // a loop through them (a face with the doorway filled in)
        for [p, q] in feet {
            m.drop_loose_edges_along(p, q);
        }
        m.active_group = keep;
    }
    Ok(opened)
}


/// The faces round a hole that a component cut: the face it was cut in, its corners in the outline's order, and (in
/// a thick wall) the face behind with its corners.
pub(crate) struct Hole {
    /// the face on the component's side of the wall
    pub front: Id,
    ring: Vec<Id>,
    back: Option<(Id, Vec<Id>)>,
}

/// The ids of `f`'s corners that meet the points of `outline` (one each, in order), when it has a corner at every one.
fn corners_on(m: &Model, f: &Face, outline: &[DVec3], n: DVec3) -> Option<Vec<Id>> {
    let ids: Vec<Id> = f.loops().flatten().copied().collect();
    outline
        .iter()
        .map(|o| {
            ids.iter().copied().find(|&v| {
                let d = m.p(v) - *o;
                (d - n * d.dot(n)).length() < CORNER_TOL
            })
        })
        .collect()
}

/// The hole a component with this back outline (world points) cut, found by the corners it left in the faces round
/// it. None when nothing is cut there: the outline floats over solid wall, or the wall is gone.
pub(crate) fn find_hole(m: &Model, outline: &[DVec3]) -> Option<Hole> {
    let n = geom::newell(outline).normalize_or_zero();
    if n == DVec3::ZERO {
        return None;
    }
    let w = n.dot(outline[0]);
    let (front, ring) = m
        .faces
        .iter()
        .filter(|(&id, f)| f.outer.len() >= 3 && m.normal(id).dot(n).abs() > 1.0 - 1e-6 && (n.dot(m.p(f.outer[0])) - w).abs() <= FLAT_TOL)
        .find_map(|(&id, f)| corners_on(m, f, outline, n).map(|ring| (id, ring)))?;
    let (nf, group) = (m.normal(front), m.faces[&front].group);
    let wf = nf.dot(m.p(ring[0]));
    let back = m
        .faces
        .iter()
        .filter(|(&id, f)| f.group == group && f.outer.len() >= 3 && m.normal(id).dot(nf) < -1.0 + 1e-6 && (BEHIND.0..=BEHIND.1).contains(&(wf - nf.dot(m.p(f.outer[0])))))
        .find_map(|(&id, f)| corners_on(m, f, outline, nf).map(|ring| (id, ring)));
    Some(Hole { front, ring, back })
}

/// Close a hole: its reveals go, and the faces it was cut from are made whole again, each face's piece joined to the
/// face round it (a doorway's foot too, which the cut took out of the wall's bottom). The corners and lines of the
/// outline that nothing uses any more go with them.
pub(crate) fn fill(m: &mut Model, hole: &Hole) -> Result<()> {
    let Hole { front, ring, back } = hole;
    let sides = |ring: &[Id]| -> Vec<(Id, Id)> { pairs(ring).collect() };
    let mut feet: Vec<[Id; 4]> = Vec::new();
    let mut keys: BTreeSet<(Id, Id)> = sides(ring).into_iter().map(|(a, b)| (a.min(b), a.max(b))).collect();
    if let Some((_, behind)) = back {
        keys.extend(sides(behind).into_iter().map(|(a, b)| (a.min(b), a.max(b))));
        let n = ring.len();
        for i in 0..n {
            let j = (i + 1) % n;
            keys.insert((ring[i].min(behind[i]), ring[i].max(behind[i])));
            let want: BTreeSet<Id> = [ring[i], ring[j], behind[j], behind[i]].into();
            let reveal = m.faces.iter().find(|(_, f)| f.holes.is_empty() && f.outer.len() == 4 && f.outer.iter().copied().collect::<BTreeSet<Id>>() == want).map(|(&id, _)| id);
            match reveal {
                Some(id) => {
                    m.faces.remove(&id);
                }
                // no reveal along the wall's own edge (a doorway's foot): the face it was cut out of is missing a piece
                None => feet.push([ring[i], ring[j], behind[j], behind[i]]),
            }
        }
    }
    patch(m, *front, ring)?;
    if let Some((face, behind)) = back {
        patch(m, *face, behind)?;
    }
    for quad in feet {
        let across = |m: &Model, (a, b): (Id, Id), not: Option<Id>| m.faces.iter().find(|(&id, f)| Some(id) != not && f.uses_edge(a, b)).map(|(&id, _)| id);
        let like = across(m, (quad[0], quad[3]), None).ok_or_else(|| anyhow!("nothing under the doorway to join its floor to"))?;
        let floor = patch(m, like, &quad)?;
        // the doorway ran right across the wall's foot: its floor joins the piece on the other side too (if they
        // don't lie flat together they stay two faces, as they were)
        if let Some(other) = across(m, (quad[1], quad[2]), Some(floor)) {
            m.heal(floor, other, (quad[1].min(quad[2]), quad[1].max(quad[2])));
        }
    }
    let users = m.side_users();
    m.edges.retain(|_, e| {
        let k = (e.a.min(e.b), e.a.max(e.b));
        !keys.contains(&k) || users.get(&k).is_some_and(|u| !u.is_empty())
    });
    m.gc();
    Ok(())
}

/// A face on `ring` (corners that face `like` has a piece of), turned the way `like` faces and joined into it.
/// Returns the face that is left.
fn patch(m: &mut Model, like: Id, ring: &[Id]) -> Result<Id> {
    let mut outer = ring.to_vec();
    if geom::newell(&m.pts(&outer)).dot(m.normal(like)) < 0.0 {
        outer.reverse();
    }
    let (group, material) = m.faces.get(&like).map(|f| (f.group, f.material.clone())).ok_or_else(|| anyhow!("no face {like}"))?;
    let (a, b) = pairs(&outer).find(|&(a, b)| m.faces[&like].uses_edge(a, b)).ok_or_else(|| anyhow!("the faces round the hole don't meet where it was cut"))?;
    let id = m.new_id();
    m.faces.insert(id, Face { outer, group, material, ..Default::default() });
    m.heal(id, like, (a.min(b), a.max(b))).map(|h| h.keep).ok_or_else(|| anyhow!("the faces round the hole don't join up"))
}

/// The face a component with this back outline (world points) sits on and within: the one whose plane it lies in
/// (within `FLAT_TOL`), with its middle on the face and every corner inside the face's extent. None in the open air,
/// over a hole, or partly off the wall's end.
pub(crate) fn host_under(m: &Model, outline: &[DVec3]) -> Option<Id> {
    let n = geom::newell(outline).normalize_or_zero();
    if n == DVec3::ZERO {
        return None;
    }
    let w = n.dot(outline[0]);
    let c = geom::centroid(outline);
    let (u, v) = geom::basis(n);
    let ext = |pts: &[DVec3]| geom::to2d(pts, u, v).iter().fold((DVec2::MAX, DVec2::MIN), |(lo, hi), q| (lo.min(*q), hi.max(*q)));
    let (out_lo, out_hi) = ext(outline);
    m.faces
        .iter()
        .filter(|(&id, f)| f.outer.len() >= 3 && m.normal(id).dot(n).abs() > 1.0 - 1e-6 && (n.dot(m.p(f.outer[0])) - w).abs() <= FLAT_TOL)
        .find(|(&id, f)| {
            let on_face = c - n * (n.dot(c) - n.dot(m.p(f.outer[0])));
            let (lo, hi) = ext(&m.pts(&f.outer));
            m.contains(id, on_face) && out_lo.cmpge(lo - DVec2::splat(CORNER_TOL)).all() && out_hi.cmple(hi + DVec2::splat(CORNER_TOL)).all()
        })
        .map(|(&id, _)| id)
}
