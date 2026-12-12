//! Joining line work: the hidden-line pass cuts an edge into runs wherever something might cover it, and a
//! coincident pair of edges (a gable's front and back) comes out as many short pieces. A CAD program wants
//! one line to select or offset, so touching or overlapping pieces on one straight line become one.

use super::ir::*;
use std::collections::HashMap;

/// Two ends this close (mm) to a line are on it.
pub const JOIN_OFFSET_MM: f64 = 0.1;
/// Pieces on one line with a gap this small (mm) between them are one line: the hidden-line pass samples an edge
/// every mm or so, and leaves up to about that between the runs it keeps.
pub const JOIN_GAP_MM: f64 = 2.0;
/// Pieces within this many radians of a line's direction are tried against it (the distance test decides).
const DIRECTION_WINDOW_RAD: f64 = 1e-3;
/// The grid that finds the pieces near a line has about this many cells along its longer side ...
const GRID_CELLS_PER_SIDE: f64 = 2048.0;
/// ... and no cell is smaller than this (mm), so a small drawing is not cut into dust.
const MIN_CELL_MM: f64 = 1.0;

#[derive(Clone)]
struct Piece {
    a: [f64; 2],
    b: [f64; 2],
    /// the line's direction, in [0, pi)
    angle: f64,
    pen: usize,
}

/// The pieces of one pen on a grid, so the ones near a line are found without looking at all of them.
struct PenGrid {
    cell: f64,
    lo: [f64; 2],
    hi: [f64; 2],
    cells: HashMap<[i64; 2], Vec<usize>>,
}

impl PenGrid {
    /// The grid over `pieces` (the indexes of one pen's pieces): each piece is listed in the cells of both its ends.
    fn new(pieces: &[Piece], of_pen: std::ops::Range<usize>) -> Self {
        let ends = || pieces[of_pen.clone()].iter().flat_map(|q| [q.a, q.b]);
        let lo = [0, 1].map(|k| ends().map(|p| p[k]).fold(f64::INFINITY, f64::min));
        let hi = [0, 1].map(|k| ends().map(|p| p[k]).fold(f64::NEG_INFINITY, f64::max));
        let extent = (hi[0] - lo[0]).max(hi[1] - lo[1]);
        let mut grid = PenGrid { cell: (extent / GRID_CELLS_PER_SIDE).max(MIN_CELL_MM), lo, hi, cells: HashMap::new() };
        for j in of_pen {
            let (ka, kb) = (grid.key(pieces[j].a), grid.key(pieces[j].b));
            grid.cells.entry(ka).or_default().push(j);
            if kb != ka {
                grid.cells.entry(kb).or_default().push(j);
            }
        }
        grid
    }

    fn key(&self, p: [f64; 2]) -> [i64; 2] {
        p.map(|v| (v / self.cell).floor() as i64)
    }

    /// The pieces with an end in a cell the strip `tol` either side of the line through `from` with unit direction `d`
    /// touches: every piece with both ends within `tol` of the line is among them, in no order, some more than once.
    fn near_line(&self, from: [f64; 2], d: [f64; 2], tol: f64) -> Vec<usize> {
        // walk the cells along the axis the line runs most along; each column of them holds the strip's height there
        let (m, n) = if d[0].abs() >= d[1].abs() { (0, 1) } else { (1, 0) };
        let across = tol / d[m].abs();
        let mut found = Vec::new();
        let (first, last) = (self.key(self.lo.map(|v| v - tol))[m], self.key(self.hi.map(|v| v + tol))[m]);
        let (low_row, high_row) = (self.key(self.lo)[n], self.key(self.hi)[n]);
        for col in first..=last {
            crate::deadline::poll();
            // the strip's reach on the minor axis over this column's span (and so over the line's cells in it)
            let at = |along: f64| from[n] + (along - from[m]) * d[n] / d[m];
            let (m0, m1) = (col as f64 * self.cell, (col + 1) as f64 * self.cell);
            let (n0, n1) = (at(m0).min(at(m1)) - across, at(m0).max(at(m1)) + across);
            let rows = ((n0 / self.cell).floor() as i64).max(low_row)..=((n1 / self.cell).floor() as i64).min(high_row);
            for row in rows {
                let mut key = [0; 2];
                (key[m], key[n]) = (col, row);
                found.extend(self.cells.get(&key).into_iter().flatten());
            }
        }
        found
    }
}

/// `items` with every straight, stroked, unfilled two-point path that is within `gap` of or overlaps another of the same pen on
/// the same line replaced by one path over their combined reach (its ends are the extreme original ends). Everything
/// else stays as it was; joined lines follow the other items.
pub fn join_lines(items: &[Prim], offset: f64, gap: f64) -> Vec<Prim> {
    let mut out: Vec<Prim> = Vec::new();
    let mut pens: Vec<Pen> = Vec::new();
    let mut pieces: Vec<Piece> = Vec::new();
    for p in expanded(items).iter() {
        crate::deadline::poll();
        match p {
            Prim::Path(PathPrim { segs, pen: Some(pen), fill: None, .. }) if matches!(segs[..], [Seg::M(_), Seg::L(_)]) => {
                let (Seg::M(a), Seg::L(b)) = (segs[0], segs[1]) else { continue };
                let k = pens.iter().position(|q| q == pen).unwrap_or_else(|| {
                    pens.push(pen.clone());
                    pens.len() - 1
                });
                pieces.push(Piece { a, b, angle: (b[1] - a[1]).atan2(b[0] - a[0]).rem_euclid(std::f64::consts::PI), pen: k });
            }
            other => out.push(other.clone()),
        }
    }
    pieces.sort_by(|x, y| x.pen.cmp(&y.pen).then(x.angle.total_cmp(&y.angle)));
    let grids: Vec<PenGrid> = (0..pens.len()).map(|k| PenGrid::new(&pieces, pieces.partition_point(|q| q.pen < k)..pieces.partition_point(|q| q.pen <= k))).collect();
    let mut used = vec![false; pieces.len()];
    for i in 0..pieces.len() {
        crate::deadline::poll();
        if used[i] {
            continue;
        }
        used[i] = true;
        let lead = pieces[i].clone();
        let (d, len) = direction(&lead);
        if len < f64::EPSILON {
            continue;
        }
        // the pieces on the leader's line, as (start, end) along it, with their ends
        let mut run: Vec<(f64, f64, [f64; 2], [f64; 2])> = vec![along(&lead, d, &lead)];
        // the candidates: pieces of this pen near the line whose direction is within the window of the leader's (the angle
        // wraps at pi); the ones after the leader first, then the early ones, each in order
        let mut near = grids[lead.pen].near_line(lead.a, d, offset);
        near.retain(|&j| !used[j] && in_window(&lead, i, &pieces[j], j));
        near.sort_unstable_by_key(|&j| (j < i, j));
        near.dedup();
        for j in near {
            if on_line(&lead, d, &pieces[j], offset) {
                used[j] = true;
                run.push(along(&lead, d, &pieces[j]));
            }
        }
        run.sort_by(|x, y| x.0.total_cmp(&y.0));
        let mut cur = run[0];
        let mut emit = |cur: (f64, f64, [f64; 2], [f64; 2])| {
            out.push(Prim::Path(PathPrim { segs: vec![Seg::M(cur.2), Seg::L(cur.3)], pen: Some(pens[lead.pen].clone()), fill: None, prov: None }));
        };
        for r in &run[1..] {
            if r.0 <= cur.1 + gap {
                if r.1 > cur.1 {
                    cur.1 = r.1;
                    cur.3 = r.3;
                }
            } else {
                emit(cur);
                cur = *r;
            }
        }
        emit(cur);
    }
    out
}

/// Is `q` (the piece at index `j`) within the direction window of the leader (the piece at `i`): a later piece up the angle,
/// or an earlier one that wraps round at pi?
fn in_window(lead: &Piece, i: usize, q: &Piece, j: usize) -> bool {
    match j.cmp(&i) {
        std::cmp::Ordering::Greater => q.angle - lead.angle <= DIRECTION_WINDOW_RAD,
        std::cmp::Ordering::Less => q.angle + std::f64::consts::PI - lead.angle <= DIRECTION_WINDOW_RAD,
        std::cmp::Ordering::Equal => false,
    }
}

fn direction(p: &Piece) -> ([f64; 2], f64) {
    let (dx, dy) = (p.b[0] - p.a[0], p.b[1] - p.a[1]);
    let len = dx.hypot(dy);
    ([dx / len.max(f64::EPSILON), dy / len.max(f64::EPSILON)], len)
}

/// Both ends of `q` within `tol` of the line through `lead` with direction `d`.
fn on_line(lead: &Piece, d: [f64; 2], q: &Piece, tol: f64) -> bool {
    [q.a, q.b].iter().all(|p| ((p[0] - lead.a[0]) * d[1] - (p[1] - lead.a[1]) * d[0]).abs() <= tol)
}

/// `q`'s reach along the leader's direction, low end first, with the end points in that order.
fn along(lead: &Piece, d: [f64; 2], q: &Piece) -> (f64, f64, [f64; 2], [f64; 2]) {
    let t = |p: [f64; 2]| (p[0] - lead.a[0]) * d[0] + (p[1] - lead.a[1]) * d[1];
    let (ta, tb) = (t(q.a), t(q.b));
    if ta <= tb { (ta, tb, q.a, q.b) } else { (tb, ta, q.b, q.a) }
}
