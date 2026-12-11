//! Joining line work: the hidden-line pass cuts an edge into runs wherever something might cover it, and a
//! coincident pair of edges (a gable's front and back) comes out as many short pieces. A CAD program wants
//! one line to select or offset, so touching or overlapping pieces on one straight line become one.

use super::ir::*;

/// Two ends this close (mm) to a line are on it.
pub const JOIN_OFFSET_MM: f64 = 0.1;
/// Pieces on one line with a gap this small (mm) between them are one line: the hidden-line pass samples an edge
/// every mm or so, and leaves up to about that between the runs it keeps.
pub const JOIN_GAP_MM: f64 = 2.0;
/// Pieces within this many radians of a line's direction are tried against it (the distance test decides).
const DIRECTION_WINDOW_RAD: f64 = 1e-3;

#[derive(Clone)]
struct Piece {
    a: [f64; 2],
    b: [f64; 2],
    /// the line's direction, in [0, pi)
    angle: f64,
    pen: usize,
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
    let mut used = vec![false; pieces.len()];
    for i in 0..pieces.len() {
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
        // the candidates: later pieces of this pen within the window, and (the angle wraps at pi) the early ones
        let pen_end = pieces.partition_point(|q| q.pen <= lead.pen);
        let pen_start = pieces.partition_point(|q| q.pen < lead.pen);
        let ahead = (i + 1..pen_end).take_while(|&j| pieces[j].angle - lead.angle <= DIRECTION_WINDOW_RAD);
        let wrapped = (pen_start..i).take_while(|&j| pieces[j].angle + std::f64::consts::PI - lead.angle <= DIRECTION_WINDOW_RAD);
        for j in ahead.chain(wrapped).collect::<Vec<usize>>() {
            if !used[j] && on_line(&lead, d, &pieces[j], offset) {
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
