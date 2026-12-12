//! Shapes that cross on one plane split each other's faces (#421): a circle drawn across a freehand outline leaves
//! three faces (outline only, overlap, circle only), as SketchUp's sticky geometry does.

use serde_json::{json, Value};
use sketchcraft::Engine;

fn ok(e: &mut Engine, v: Value) -> Value {
    let r = e.exec_json(&v.to_string());
    assert_eq!(r["ok"], true, "{v} -> {r}");
    r
}

/// Area of a face's outline minus its holes.
fn area(e: &Engine) -> Vec<f64> {
    let m = &e.model;
    let mut a: Vec<f64> = m
        .faces
        .values()
        .map(|f| sketchcraft::geom::area(&m.pts(&f.outer)) - f.holes.iter().map(|h| sketchcraft::geom::area(&m.pts(h))).sum::<f64>())
        .collect();
    a.sort_by(|x, y| x.partial_cmp(y).unwrap());
    a
}

fn total(e: &Engine) -> f64 {
    area(e).iter().sum()
}

/// No two faces overlap: the faces' areas add up to the area their union covers.
fn assert_no_overlap(e: &Engine, union: f64) {
    assert!((total(e) - union).abs() < 1e-4, "faces overlap or leave a gap: {:?} vs union {union}", area(e));
}

/// Area covered by the outlines together (independent of the engine's own splitting).
fn union_area(outlines: &[Vec<[f64; 3]>]) -> f64 {
    use geo::{Area, BooleanOps, Coord, LineString, MultiPolygon, Polygon};
    let poly = |o: &Vec<[f64; 3]>| MultiPolygon::new(vec![Polygon::new(LineString::from(o.iter().map(|p| Coord { x: p[0], y: p[1] }).collect::<Vec<_>>()), vec![])]);
    outlines.iter().skip(1).fold(poly(&outlines[0]), |acc, o| acc.union(&poly(o))).unsigned_area()
}

fn poly(e: &mut Engine, pts: Vec<[f64; 3]>) {
    ok(e, json!({"cmd": "polygon", "points": pts}));
}

fn rect(e: &mut Engine, from: [f64; 2], to: [f64; 2]) {
    ok(e, json!({"cmd": "rect", "from": [from[0], from[1], 0], "to": [to[0], to[1], 0]}));
}

fn undo(e: &mut Engine) {
    ok(e, json!({"cmd": "undo"}));
}

/// A lumpy closed outline, as freehand draws it.
fn lumpy_outline() -> Vec<[f64; 3]> {
    (0..24)
        .map(|i| {
            let a = std::f64::consts::TAU * i as f64 / 24.0;
            let r = 4.0 + 0.4 * (3.0 * a).sin();
            [r * a.cos(), r * a.sin(), 0.0]
        })
        .collect()
}

/// Every edge a face uses exists, and no edge has a corner of the model in the middle of it (a whole edge shared by
/// the faces beside it): the faces are valid, not just present.
fn assert_valid(e: &Engine) {
    let m = &e.model;
    for f in m.faces.values() {
        for l in std::iter::once(&f.outer).chain(f.holes.iter()) {
            assert!(l.len() >= 3);
            for i in 0..l.len() {
                let (a, b) = (l[i], l[(i + 1) % l.len()]);
                assert!(m.edges.values().any(|ed| (ed.a == a && ed.b == b) || (ed.a == b && ed.b == a)), "a face uses an edge that is not there");
                let (pa, pb) = (m.p(a), m.p(b));
                for (&v, vx) in &m.vertices {
                    if v == a || v == b {
                        continue;
                    }
                    let t = (vx.p - pa).dot(pb - pa) / (pb - pa).length_squared();
                    assert!(!(t > 1e-6 && t < 1.0 - 1e-6 && (pa + (pb - pa) * t).distance(vx.p) < 1e-6), "a corner sits in the middle of an edge");
                }
            }
        }
    }
}

#[test]
fn circle_across_a_freehand_outline_makes_three_faces() {
    let mut e = Engine::new();
    poly(&mut e, lumpy_outline());
    let body_area = total(&e);
    ok(&mut e, json!({"cmd": "circle", "center": [3.8, 0.0, 0.0], "normal": [0, 0, 1], "radius": 1.5, "segments": 48}));
    assert_eq!(e.model.faces.len(), 3, "{:?}", area(&e));
    assert!(total(&e) > body_area, "the circle poking out adds area");
    // nothing is a hollow ring over a full face, and the faces don't overlap: they add up to the union's area
    assert!(e.model.faces.values().all(|f| f.holes.is_empty()));
    let circle: Vec<[f64; 3]> = (0..48)
        .map(|i| {
            let a = std::f64::consts::TAU * i as f64 / 48.0;
            [3.8 + 1.5 * a.cos(), 1.5 * a.sin(), 0.0]
        })
        .collect();
    assert_no_overlap(&e, union_area(&[lumpy_outline(), circle]));
    assert_valid(&e);
}

#[test]
fn rectangle_across_a_rectangle_makes_three_faces() {
    let mut e = Engine::new();
    rect(&mut e, [0.0, 0.0], [4.0, 4.0]);
    rect(&mut e, [2.0, 2.0], [6.0, 6.0]);
    assert_eq!(area(&e).len(), 3);
    assert_eq!(area(&e).iter().map(|a| a.round() as i64).collect::<Vec<_>>(), vec![4, 12, 12]);
    assert_no_overlap(&e, 28.0);
    assert_valid(&e);
}

#[test]
fn a_shape_fully_inside_another_is_a_hole_and_a_face() {
    let mut e = Engine::new();
    rect(&mut e, [0.0, 0.0], [10.0, 10.0]);
    rect(&mut e, [3.0, 3.0], [5.0, 5.0]);
    assert_eq!(area(&e).iter().map(|a| a.round() as i64).collect::<Vec<_>>(), vec![4, 96]);
    assert_no_overlap(&e, 100.0);
    assert_valid(&e);
}

#[test]
fn a_shape_drawn_round_another_leaves_the_inner_one_whole() {
    let mut e = Engine::new();
    rect(&mut e, [3.0, 3.0], [5.0, 5.0]);
    rect(&mut e, [0.0, 0.0], [10.0, 10.0]);
    assert_eq!(area(&e).iter().map(|a| a.round() as i64).collect::<Vec<_>>(), vec![4, 96]);
    assert_no_overlap(&e, 100.0);
    assert_valid(&e);
}

#[test]
fn shapes_that_only_touch_are_not_split() {
    let mut e = Engine::new();
    rect(&mut e, [0.0, 0.0], [4.0, 4.0]);
    rect(&mut e, [4.0, 0.0], [8.0, 4.0]); // along an edge
    rect(&mut e, [8.0, 4.0], [12.0, 8.0]); // at a corner
    assert_eq!(area(&e), vec![16.0, 16.0, 16.0]);
    assert_valid(&e);
}

#[test]
fn a_crossing_is_one_undo() {
    let mut e = Engine::new();
    poly(&mut e, lumpy_outline());
    let before = (e.model.faces.len(), e.model.edges.len(), e.model.vertices.len());
    ok(&mut e, json!({"cmd": "circle", "center": [3.8, 0.0, 0.0], "normal": [0, 0, 1], "radius": 1.5, "segments": 48}));
    assert_eq!(e.model.faces.len(), 3);
    undo(&mut e);
    assert_eq!((e.model.faces.len(), e.model.edges.len(), e.model.vertices.len()), before);
}
