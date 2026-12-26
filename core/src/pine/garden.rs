//! Local-space understory and maple details for the same transient mesh pass as pine.
use super::{radial, Color, Random, TAU};
use glam::DVec3 as V;

#[derive(serde::Deserialize, Clone, Copy)]
#[serde(rename_all = "snake_case")]
pub(super) enum Kind {
    Shrub,
    Maple,
    Rock,
    Moss,
}

type Draw<'a> = dyn FnMut(V, V, V, Color) + 'a;

impl Kind {
    const ALL: [(&'static str, Kind); 4] = [("shrub", Kind::Shrub), ("maple", Kind::Maple), ("rock", Kind::Rock), ("moss", Kind::Moss)];

    pub(super) fn name(self) -> &'static str {
        match self {
            Self::Shrub => "shrub",
            Self::Maple => "maple",
            Self::Rock => "rock",
            Self::Moss => "moss",
        }
    }

    pub(super) fn named(name: &str) -> Option<Kind> {
        Self::ALL.iter().find(|(n, _)| *n == name).map(|(_, k)| *k)
    }

    // Upper bounds, including the coarse silhouettes. Keep in sync with the budget test.
    pub(super) fn cost(self, level: usize) -> usize {
        match self {
            Self::Shrub => [64, 1472, 4416, 13248][level],
            Self::Maple => [70, 686, 2478, 7182][level],
            // n*(n-2) faces. Near rock can split each into three.
            // Only the upper half sprouts up to eight blades per face.
            Self::Rock => [64, 1280, 4352, 43680][level],
            Self::Moss => [64, 1280, 4352, 31200][level],
        }
    }
    pub(super) fn grow(self, seed: u32, level: usize, draw: &mut Draw<'_>) {
        let mut rng = Random(seed);
        match self {
            Self::Shrub => shrub(&mut rng, level, draw),
            Self::Maple => maple(&mut rng, level, draw),
            Self::Rock | Self::Moss => stone(&mut rng, level, matches!(self, Self::Moss), draw),
        }
    }
}

// Two crossed strips keep the petiole visible from either side.
fn twig(a: V, b: V, w: f64, draw: &mut Draw<'_>) {
    let d = (b - a).normalize_or_zero();
    let v = d.cross(V::Z).normalize_or_zero() * w;
    draw(a - v, a + v, b, [99, 66, 39]);
    draw(a - d.cross(v), a + d.cross(v), b, [93, 54, 32]);
}

fn shrub(rng: &mut Random, level: usize, draw: &mut Draw<'_>) {
    let start = rng.unit() * TAU;
    let shoots = [8, 32, 96, 288][level];
    let coarse = level == 0;
    for i in 0..shoots {
        let a = start + i as f64 * 2.4;
        let z = ((i as f64 + rng.unit()) / shoots as f64).sqrt();
        let axis = radial(a);
        let tip = (axis * (1. - z * z).sqrt() + V::Z * z) * (0.72 + 0.26 * rng.unit());
        let stem = tip * 0.54;
        if !coarse {
            twig(V::ZERO, stem, 0.018, draw);
            twig(stem, tip, 0.009, draw);
        }
        for j in 0..if coarse { 4 } else { 7 } {
            let b = a + j as f64 * 2.4 + rng.unit() * 0.4;
            let p = stem.lerp(tip, j as f64 / 7.);
            let size = if coarse {
                0.52
            } else {
                (0.14 + 0.10 * rng.unit()) * [1., 1.65, 1.18, 0.91][level]
            };
            let d = (radial(b) + axis * 0.36 + V::Z * (rng.unit() - 0.32)).normalize() * size;
            let w = (V::Z.cross(d) + V::Z * (size * (rng.unit() - 0.5)))
                * if coarse { 0.65 } else { 0.26 };
            let c = p + d * 0.48 + V::Z * (size * 0.17);
            let end = p + d;
            let color = [
                [36, 76, 32],
                [70, 104, 37],
                [41, 87, 46],
                [82, 119, 48],
                [123, 147, 55],
            ][(rng.unit() * 3. + z * 1.1 + j as f64 * 0.11) as usize];
            for side in [-1., 1.] {
                let edge = c + (w * side - V::Z * (0.055 * size));
                if coarse {
                    draw(p, edge, end, color);
                } else {
                    let shoulder = p.lerp(edge, 0.54) + w * side * 0.29;
                    draw(p, shoulder, c, color);
                    draw(shoulder, edge, c, color);
                    draw(edge, end, c, color);
                }
            }
        }
    }
}

// A single twig cluster. Opposite leaves share a node and have distinct petioles.
fn maple(rng: &mut Random, level: usize, draw: &mut Draw<'_>) {
    let start = rng.unit() * TAU;
    for i in 0..7 {
        let a = start + i as f64 * 2.4;
        let tip = radial(a) * (0.52 + 0.43 * rng.unit()) + V::Z * (rng.unit() * 0.55 - 0.17);
        twig(V::ZERO, tip, 0.015, draw);
        let mut detail = Random(rng.0.rotate_left(9));
        for j in 0..8 {
            let p = tip * (0.37 + 0.2 * (j / 2) as f64);
            let b = a + if j % 2 == 0 { 1.12 } else { -1.12 } + detail.unit() * 0.43;
            let root = p + radial(b) * 0.084 - V::Z * 0.018;
            let axis = radial(b) + V::Z * (detail.unit() * 1.3 - 0.85);
            let cross = radial(b + TAU / 4.) + V::Z * (detail.unit() - 0.5);
            let len = (0.12 + detail.unit() * 0.065) * [1.16, 1.06, 1., 1.][level];
            let color = [
                [121, 30, 16],
                [159, 39, 14],
                [200, 56, 13],
                [181, 40, 15],
                [211, 86, 21],
            ][(detail.unit() * 5.) as usize];
            if level == 0 {
                // Keep all four pairs along each twig even in silhouette.
                // One triangle per leaf replaces two oversized diamonds.
                let edge = cross * len * 0.42;
                draw(p - edge, p + edge, root + axis * len, color);
                continue;
            }
            twig(p, root, 0.004, draw);
            let n = if level == 1 { 2i32 } else { 3 };
            let angle = 2.05 / n as f64;
            for k in -n..=n {
                let t = k as f64 * angle;
                let length = 1. - 0.16 * k.abs() as f64;
                let pos = |a: f64, r: f64, h: f64| {
                    root + len
                        * ((axis * a.cos() + cross * a.sin()) * r + V::Z * (h - 0.28 * r * r))
                };
                let mid = pos(t, 0.5 * length, 0.063);
                let end = pos(t, length, 0.);
                for side in [-1., 1.] {
                    let notch = pos(t + side * angle * 0.5, length * 0.31, 0.);
                    if level == 1 {
                        draw(root, notch, end, color);
                        continue;
                    }
                    draw(root, mid, notch, color);
                    let mut prev = notch;
                    let teeth: &[(f64, f64)] = if level == 2 {
                        &[(0.55, 0.24)]
                    } else {
                        &[
                            (0.42, 0.30),
                            (0.47, 0.22),
                            (0.54, 0.29),
                            (0.58, 0.18),
                            (0.65, 0.22),
                            (0.69, 0.12),
                            (0.75, 0.14),
                        ]
                    };
                    for &(r, w) in teeth {
                        let edge = pos(t + side * w, r * length, 0.);
                        draw(mid, prev, edge, color);
                        prev = edge;
                    }
                    draw(mid, prev, end, color);
                }
            }
        }
    }
}

// Use the very same samples for the rock surface and the roots of the moss.
// Rows meet at the poles. The two caps omit their zero-area triangles.
fn stone(rng: &mut Random, level: usize, carpet: bool, draw: &mut Draw<'_>) {
    let phase = rng.unit() * TAU;
    let n = [8, 16, 32, 80][level];
    let rows = n / 2;
    let surface = |i: usize, j: usize| {
        let a = TAU * ((i % n) as f64 + 0.23 * (j as f64 * 2.4 + phase).sin()) / n as f64;
        let b = TAU * (j as f64 / rows as f64 - 0.5) * 0.5;
        let p = radial(a) * b.cos() + V::Z * b.sin();
        let r = 0.92
            + 0.058 * (4. * p.x + phase + 2. * p.z).sin()
            + 0.046 * (6. * p.y - 3. * p.z).cos()
            + 0.024 * (11. * p.x + 8. * p.y).sin()
            + 0.012 * (21. * p.y - 17. * p.z + phase).cos();
        p * V::new(1., 1., if p.z < 0. { 0.24 } else { 1. }) * r
    };
    // A continuous field locates the fringe on the rock. Clip the highest
    // detail triangles at the zero crossing so the edge can cut across rows.
    let field = |p: V| {
        if carpet {
            return 1.;
        }
        p.z - 0.64
            + 0.22 * (5. * p.x + phase).sin()
            + 0.18 * (7. * p.y - 3. * p.x).cos()
            + 0.095 * (21. * p.x + 13. * p.y).sin()
            + 0.046 * (39. * p.x - 31. * p.y + phase).cos()
    };
    let mut face = |a: V, b: V, c: V| {
        let p = (a + b + c) / 3.;
        let mottling = (12. * p.x + phase + 4. * (7. * p.y).sin()).sin()
            + 0.53 * (26. * p.y - 16. * p.z + phase).cos()
            + 0.25 * (51. * p.x + 23. * p.z).sin();
        let tone = (3.5 + 1.6 * mottling + rng.unit()).clamp(0., 7.) as u8;
        let stone = [81 + 4 * tone, 83 + 4 * tone, 80 + 3 * tone];
        let moss = [56 + 4 * tone, 75 + 5 * tone, 26 + tone];
        let tint = |green| if green { moss } else { stone };
        let weights = [field(a), field(b), field(c)];
        let mask = weights.map(|s| s >= 0.);
        if level == 3 && !(mask[0] == mask[1] && mask[1] == mask[2]) {
            let i = (0..3)
                .find(|&i| mask[i] != mask[(i + 1) % 3] && mask[i] != mask[(i + 2) % 3])
                .unwrap();
            let vertices = [a, b, c];
            let x = vertices[i];
            let cut = |j| x.lerp(vertices[j], weights[i] / (weights[i] - weights[j]));
            let j = (i + 1) % 3;
            let k = (i + 2) % 3;
            let (u, v) = (cut(j), cut(k));
            draw(x, u, v, tint(mask[i]));
            draw(u, vertices[j], vertices[k], tint(!mask[i]));
            draw(u, vertices[k], v, tint(!mask[i]));
        } else {
            draw(a, b, c, tint(field(p) >= 0.));
        }
        if level == 0 || p.z < 0. || weights.into_iter().all(|s| s < -0.05) {
            return;
        }
        let normal = (b - a).cross(c - a).normalize_or_zero();
        let tangent = (b - a).normalize_or_zero();
        let side = normal.cross(tangent);
        for _ in 0..if level == 3 { 8 } else { 3 } {
            let t = rng.unit().sqrt();
            let base = a.lerp(b.lerp(c, rng.unit()), t);
            if field(base) < rng.unit() * 0.075 - 0.05 {
                continue;
            }
            let angle = rng.unit() * TAU;
            let across = tangent * angle.cos() + side * angle.sin();
            let w = across * (if level == 3 { 0.31 } else { 0.62 } / n as f64);
            let up = normal * (0.012 + 0.008 * mottling + rng.unit() * 0.023) + V::Z * 0.007;
            let tip = base + up + normal.cross(across) * 0.011;
            draw(
                base - w,
                base + w,
                tip,
                [[113, 133, 52], [92, 119, 36], [143, 153, 63], [77, 105, 34]]
                    [(rng.unit() * 4.) as usize],
            );
        }
    };
    for j in 0..rows {
        for i in 0..n {
            let a = surface(i, j);
            let b = surface(i + 1, j);
            let c = surface(i + 1, j + 1);
            let d = surface(i, j + 1);
            if j > 0 {
                face(a, b, c);
            }
            if j + 1 < rows {
                face(a, c, d);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn generated_meshes_are_finite_and_respect_each_lod_budget() {
        for kind in [Kind::Shrub, Kind::Maple, Kind::Moss, Kind::Rock] {
            for level in 0..4 {
                for seed in [0, 8, u32::MAX] {
                    let mut count = 0;
                    kind.grow(seed, level, &mut |a, b, c, _| {
                        assert!(a.is_finite() && b.is_finite() && c.is_finite());
                        count += 1;
                    });
                    assert!(count > 0 && count <= kind.cost(level), "{count}");
                }
            }
        }
    }
}
