//! What SketchUp hides opens hidden in SketchCraft, not shown and not deleted (#629): placements, faces and edges,
//! in both file formats. Built in test code; set SKP_ISSUE_FILES to a folder holding the reporter's
//! "Estancia Nizrick Clever.skp" (theirs, so not committed) to check the real one too.
//!   cargo test -p sketchcraft-core --test skp_hidden

mod skp_fixture;
use glam::DVec3;
use skp_fixture::*;
use sketchcraft::model::Model;
use std::path::PathBuf;

/// The flags value that hides an element (bit 0), as the modern format stores it.
const HIDDEN: u8 = 1;
/// Flags with nothing set.
const NO_FLAGS: u8 = 0;

fn read(d: &[u8]) -> Model {
    let mut m = Model::default();
    sketchcraft::skp::import(&mut m, d, DVec3::ZERO, "t").expect("reads");
    m
}

/// Every face and edge of the model and of its components, as (hidden, shown) counts.
fn counts(m: &Model) -> ((usize, usize), (usize, usize)) {
    let models = std::iter::once(m).chain(m.definitions.values().map(|d| &*d.model));
    let (mut faces, mut edges) = ((0, 0), (0, 0));
    for x in models {
        for f in x.faces.values() {
            if f.hidden { faces.0 += 1 } else { faces.1 += 1 }
        }
        for e in x.edges.values() {
            if e.hidden { edges.0 += 1 } else { edges.1 += 1 }
        }
    }
    (faces, edges)
}

fn f(v: [f64; 3]) -> Vec<u8> {
    v.iter().flat_map(|x| x.to_le_bytes()).collect()
}

/// A modern file whose model holds two triangles (the second face hidden, and one of its edges), a hidden loose
/// edge, and two placements of a one-edge component (the second hidden).
fn modern() -> Vec<u8> {
    let vert = |id: u8, p: [f64; 3]| recs(0x9c4, &[with_id(id), rec(0x9c5, &f(p))]);
    let edge = |id: u8, a: u8, b: u8, flags: u8| recs(0xbb8, &[recs(0x7d0, &[with_id(id), rec(0x7d3, &[flags])]), rec(0xbb9, &[a]), rec(0xbba, &[b])]);
    let using = |e: u8| recs(0xfa0, &[rec(0xfa1, &[e]), rec(0xfa2, &[0])]);
    let face = |id: u8, edges: [u8; 3], flags: u8| {
        recs(0xdac, &[recs(0x7d0, &[with_id(id), rec(0x7d3, &[flags])]), rec(0xdad, &[0u8; 32]), recs(0xdae, &[recs(0x1194, &[recs(0x1195, &edges.map(using))])])])
    };
    let xf: Vec<u8> = [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0_f64].iter().flat_map(|x| x.to_le_bytes()).collect();
    let place = |guid: &[u8], flags: u8| recs(0x138d, &[recs(0x1d4c, &[recs(0x1964, &[recs(0x7d0, &[with_id(30), rec(0x7d3, &[flags])]), rec(0x1965, guid), rec(0x1966, &xf)])])]);
    let part = recs(0x157c, &[rec(0x157e, b"part"), recs(0x1388, &[recs(0x1389, &[vert(1, [0.0; 3]), vert(2, [1.0, 0.0, 0.0])]), recs(0x138a, &[edge(10, 1, 2, NO_FLAGS)])])]);
    let root = recs(
        0x1388,
        &[
            place(b"part", NO_FLAGS),
            place(b"part", HIDDEN),
            recs(0x1389, &[vert(1, [0.0; 3]), vert(2, [100.0, 0.0, 0.0]), vert(3, [0.0, 100.0, 0.0]), vert(4, [0.0, 0.0, 100.0]), vert(5, [100.0, 0.0, 100.0]), vert(6, [0.0, 100.0, 100.0])]),
            recs(
                0x138a,
                &[edge(10, 1, 2, NO_FLAGS), edge(11, 2, 3, NO_FLAGS), edge(12, 3, 1, NO_FLAGS), edge(13, 4, 5, NO_FLAGS), edge(14, 5, 6, NO_FLAGS), edge(15, 6, 4, HIDDEN), edge(16, 1, 4, HIDDEN)],
            ),
            recs(0x138b, &[face(20, [10, 11, 12], NO_FLAGS), face(21, [13, 14, 15], HIDDEN)]),
        ],
    );
    let model = recs(0x1f4, &[recs(0x1f6, &[root]), recs(0x1f9, &[recs(0x1770, &[recs(0x1771, &[part])])])]);
    vff(&model, &[])
}

#[test]
fn a_modern_file_keeps_its_hidden_faces_edges_and_placements_hidden() {
    let m = read(&modern());
    // the two placements are both there, the second hidden
    let mut shown: Vec<bool> = m.instances.values().map(|i| i.hidden).collect();
    shown.sort();
    assert_eq!(shown, [false, true], "placements");
    // the second triangle is kept, hidden; so are its edge and the loose one that SketchUp hides; the rest show
    let ((hidden_faces, shown_faces), (hidden_edges, _)) = counts(&m);
    assert_eq!((hidden_faces, shown_faces), (1, 1), "faces");
    assert_eq!(hidden_edges, 2, "edges");
    // and Unhide All shows them
    let mut m = m;
    m.unhide_all();
    assert_eq!(counts(&m).0 .0, 0);
}

/// A classic (SketchUp 8) file: a definition holding a triangle, hidden, and a loose edge, hidden; the model places it
/// twice, the second placement hidden. Its elements' 10-byte headers carry the flags: byte 2 bit 0 is hidden.
fn classic() -> Vec<u8> {
    let mut w = W(Vec::new());
    w.0.extend([0xFF, 0xFE, 0xFF, 0x0E]);
    for u in "SketchUp Model".encode_utf16() {
        w.u16(u);
    }
    w.ustr("{8.0.14345}");
    w.0.extend([0u8; 400]);
    // the definition's list: [x][0][count]; its first class takes x + 1
    w.u32(10).u16(0).u32(2);
    // the face (class 11, object 12), hidden: material, flags, plane, one loop
    w.class("CFace").u16(0).rest_flagged(0, HIDDEN);
    w.f64(0.0).f64(0.0).f64(1.0).f64(0.0).u32(1);
    // its loop (13, 14) and the first edge use (15, 16) with an edge (17, 18) from a vertex (19, 20) to a new one (21)
    w.class("CLoop").u16(0).u8(1).u8(1);
    w.class("CEdgeUse").u16(0);
    w.class("CEdge").u16(0).rest(0);
    w.class("CVertex").vertex(0.0, 0.0, 0.0);
    w.u16(0x8000 | 19).vertex(100.0, 0.0, 0.0);
    w.u16(0).u8(0).u16(14);
    // the second edge use (22) with an edge (23) on to a new vertex (24)
    w.u16(0x8000 | 15).u16(0);
    w.u16(0x8000 | 17).u16(0).rest(0);
    w.u16(21);
    w.u16(0x8000 | 19).vertex(0.0, 100.0, 0.0);
    w.u16(0).u8(0).u16(14);
    // the third (25) closes the triangle with an edge (26)
    w.u16(0x8000 | 15).u16(0);
    w.u16(0x8000 | 17).u16(0).rest(0);
    w.u16(24).u16(20).u16(0);
    w.u8(0).u16(14);
    w.u16(0); // end of loop
    w.u16(0); // back material
    // a loose edge SketchUp hides, between two of those vertices
    w.u16(0x8000 | 17).u16(0).rest_flagged(0, HIDDEN);
    w.u16(20).u16(21).u16(0);
    w.0.extend([0u8; 64]);
    let place = |w: &mut W, x: f64, flags: u8| {
        w.u16(0).rest_flagged(0, flags);
        w.u16(9); // the definition's object
        for v in [1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0, x, 0.0, 0.0, 1.0] {
            w.f64(v);
        }
        w.ustr("");
    };
    w.u32(2);
    w.class("CComponentInstance");
    place(&mut w, 0.0, NO_FLAGS);
    w.u16(0x8000 | 28);
    place(&mut w, 200.0, HIDDEN);
    w.0.extend([0u8; 64]);
    w.0
}

#[test]
fn a_classic_file_keeps_its_hidden_faces_edges_and_placements_hidden() {
    let m = read(&classic());
    let mut shown: Vec<bool> = m.instances.values().map(|i| i.hidden).collect();
    shown.sort();
    assert_eq!(shown, [false, true], "placements");
    let ((hidden_faces, shown_faces), (hidden_edges, shown_edges)) = counts(&m);
    assert_eq!((hidden_faces, shown_faces), (1, 0), "faces");
    // the loose edge lies on one of the triangle's, so the two are one edge: hidden, and the other two show
    assert_eq!((hidden_edges, shown_edges), (1, 2), "edges");
}

fn issue_file(name: &str) -> Option<Vec<u8>> {
    let dir = std::env::var_os("SKP_ISSUE_FILES")?;
    std::fs::read(PathBuf::from(dir).join(name)).ok()
}

/// The reporter's own pick of the file: the whole model.dat is read, as when they open it.
fn open_as_a_person(d: &[u8]) -> Model {
    let mut m = Model::default();
    sketchcraft::skp::import_person_file(&mut m, d, DVec3::ZERO, "t").expect("reads");
    m
}

#[test]
fn the_estancia_keeps_its_hidden_edges_hidden() {
    // SketchUp 2023, 173 MB: it hides edges (the lines of a mesh) and no face or placement; before, every line showed
    let Some(d) = issue_file("Estancia Nizrick Clever.skp") else { return };
    let m = open_as_a_person(&d);
    let ((hidden_faces, shown_faces), (hidden_edges, shown_edges)) = counts(&m);
    assert_eq!(hidden_faces, 0);
    assert_eq!(shown_faces, 216_870, "nothing is left out");
    assert_eq!((hidden_edges, shown_edges), (10_801, 339_928), "edges");
}

#[test]
fn the_niza_render_keeps_its_hidden_placements_faces_and_edges_hidden() {
    let Some(d) = issue_file("DP NIZA a render.skb") else { return };
    let m = open_as_a_person(&d);
    let ((hidden_faces, _), (hidden_edges, _)) = counts(&m);
    assert_eq!(m.instances.values().filter(|i| i.hidden).count(), 10, "placements");
    assert_eq!(hidden_faces, 4, "faces");
    assert_eq!(hidden_edges, 2_413, "edges");
}
