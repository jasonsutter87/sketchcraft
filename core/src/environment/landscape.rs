//! Display-only landscapes. One unit is the longer side of the building footprint.
//! The viewer and path tracer place the same triangles below the building. None of
//! these points enter the document, selection, bounds, inference or undo history.
use glam::Vec3;
use std::f32::consts::TAU;

pub(crate) const KINDS: [&str; 3] = ["coast", "countryside", "mountains"];

pub(crate) struct Triangle {
    pub points: [Vec3; 3],
    pub color: [u8; 3],
}

#[derive(Default)]
struct Terrain(Vec<Triangle>);

impl Terrain {
    fn tri(&mut self, a: Vec3, b: Vec3, c: Vec3, color: [u8; 3]) {
        self.0.push(Triangle { points: [a, b, c], color });
    }

    fn strip(&mut self, a: &[Vec3], b: &[Vec3], color: [u8; 3]) {
        for i in 1..a.len() {
            self.tri(a[i - 1], b[i - 1], b[i], color);
            self.tri(b[i], a[i], a[i - 1], color);
        }
    }

    // Sloped rings with a common seam. Leave a gap to the south for the sea.
    fn hills(&mut self, coast: bool, alpine: bool) {
        let colors = if alpine {
            [[60, 101, 80], [83, 117, 125], [132, 157, 176]]
        } else {
            [[100, 138, 77], [106, 147, 112], [142, 172, 169]]
        };
        for (j, color) in colors.into_iter().enumerate() {
            let radius = [2.2, 3.8, 6.8][j];
            let height = if alpine { [0.17, 0.32, 0.48][j] } else { [0.07, 0.115, 0.16][j] };
            let mut foot = Vec::new();
            let mut ridge = Vec::new();
            let mut snow = Vec::new();
            for i in 0..=96 {
                let t = i as f32 / 96.0 - 0.5;
                let a = if coast { t * 3.7 } else { t * TAU };
                let dir = Vec3::new(a.sin(), a.cos(), 0.0);
                let shift = j as f32 * 2.7;
                let noise = super::hash(i % 96, j as u32) as f32;
                let edge = if coast { (6.0 - 12.0 * t.abs()).min(1.0) } else { 1.0 };
                let profile = 0.74 + 0.18 * (a * 5.0 + shift).sin() + 0.12 * (a * 11.0 - shift).sin()
                    + (noise - 0.5) * if alpine { 0.32 } else { 0.08 };
                let base = dir * (radius * 0.61);
                let peak = radius * (dir + Vec3::Z * (height * edge * profile));
                foot.push(base - Vec3::Z * 0.01);
                ridge.push(peak);
                snow.push(base.lerp(peak, (0.68 / profile + noise * 0.12).min(0.99)));
            }
            if alpine && j == 2 {
                self.strip(&foot, &snow, color);
                self.strip(&snow, &ridge, [226, 235, 240]);
            } else {
                self.strip(&foot, &ridge, color);
            }
        }
    }

    fn shore(&mut self) {
        let mut prev = Vec::new();
        for (distance, z, color) in [
            (0.55, 0.0, [0, 0, 0]),
            (0.68, 0.0, [113, 147, 82]),
            (0.86, -0.036, [224, 201, 157]),
            (0.89, -0.04, [185, 161, 125]),
            (0.90, -0.04, [215, 237, 229]),
            (1.15, -0.04, [57, 163, 174]),
            (1.17, -0.04, [158, 210, 210]),
            (1.85, -0.04, [46, 129, 158]),
            (30.0, -0.04, [36, 95, 136]),
        ] {
            let row: Vec<_> = (-32_i32..=32).map(|i| {
                let x = if i.abs() == 32 { 48.0 * (i as f32).signum() } else { i as f32 * 0.16 };
                let bend = if distance == 0.55 || distance == 30.0 { 0.0 } else { 0.039 * (5.0*x).sin() + 0.041 * (2.0*x).cos() };
                Vec3::new(x, -distance + bend, z)
            }).collect();
            if !prev.is_empty() {
                self.strip(&prev, &row, color);
            }
            prev = row;
        }
    }

    fn trees(&mut self, coast: bool, alpine: bool) {
        for i in 0..64 {
            let a = (super::hash(i, 31) as f32 - 0.5) * if coast { 3.6 } else { TAU };
            let base = Vec3::new(a.sin(), a.cos(), 0.0) * (0.85 + 0.45 * super::hash(i, 12) as f32);
            let h = 0.055 + super::hash(i, 46) as f32 * 0.13;
            let radius = h * if alpine { 0.21 } else { 0.33 };
            let leaves = [[35, 82, 57], [48, 98, 60], [71, 112, 61]][i as usize % 3];
            for k in 0..6 {
                let point = |j: u32| {
                    let angle = TAU * j as f32 / 6.0;
                    base + Vec3::new(radius * angle.cos(), radius * angle.sin(), h * 0.25)
                };
                let (p, q) = (point(k), point(k+1));
                self.tri(p, q, base + Vec3::Z * h, leaves);
                self.tri(q, p, base, [38, 69, 45]);
            }
        }
    }
}

pub(crate) fn build(kind: Option<&str>) -> Vec<Triangle> {
    let Some(kind) = kind.filter(|k| KINDS.contains(k)) else { return Vec::new() };
    let coast = kind == "coast";
    let alpine = kind == "mountains";
    let mut land = Terrain::default();
    let edge = |y| [Vec3::new(-48.0, y, 0.0), Vec3::new(48.0, y, 0.0)];
    land.strip(&edge(12.0), &edge(if coast { -0.55 } else { -12.0 }), if alpine { [110, 137, 102] } else { [113, 147, 82] });
    if coast {
        land.shore();
    }
    land.hills(coast, alpine);
    land.trees(coast, alpine);
    land.0
}
