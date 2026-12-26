//! A front-facing Lambertian area source. Flux = pi * area (m²) * luminance (cd/m²).
//! Scene-linear Y = 1 represents 32 cd/m² before exposure. The existing exposure
//! multiplier and tone curve still apply. Legacy HDRIs and the sun are relative.
use glam::Vec3;

const NITS_PER_UNIT: f64 = 32.0;

pub(super) fn strength(lumens: f32, area: f64) -> f32 {
    // The tracer multiplies the material strength by 6 on both CPU and GPU.
    // (a sliver of a face, from a damaged file, would shine without limit and spoil the whole picture)
    if !(area > 1e-12) {
        return 0.0;
    }
    (lumens as f64 / (std::f64::consts::PI * area * NITS_PER_UNIT * 6.0)).min(1e9) as f32
}

#[cfg(test)]
#[test]
fn a_lamp_is_never_infinitely_bright() {
    for area in [0.0, -1.0, 1e-300, 1e-13, f64::NAN] {
        assert_eq!(strength(1e6, area), 0.0, "{area}");
    }
    assert!(strength(1e6, 2e-12).is_finite());
    assert!((strength(800.0, 0.01) - 132.6).abs() < 0.1);
}

/// Planckian locus fit (Kang et al., 2002), xyY to linear sRGB with unit luminance.
/// Changing temperature changes the chromaticity, not the specified luminous flux.
pub(super) fn white(kelvin: u16) -> Vec3 {
    let t = 1000.0 / f64::from(kelvin);
    let x = if kelvin <= 4000 {
        ((-0.2661239 * t - 0.2343580) * t + 0.8776956) * t + 0.179910
    } else {
        ((-3.0258469 * t + 2.1070379) * t + 0.2226347) * t + 0.240390
    };
    let y = match kelvin {
        ..=2222 => ((-1.1063814 * x - 1.34811020) * x + 2.18555832) * x - 0.20219683,
        ..=4000 => ((-0.9549476 * x - 1.37418593) * x + 2.09137015) * x - 0.16748867,
        _ => ((3.0817580 * x - 5.87338670) * x + 3.75112997) * x - 0.37001483,
    };
    let z = 1.0 - x - y;
    let rgb = Vec3::new(
        (3.2406 * x - 1.5372 * y - 0.4986 * z) as f32,
        (-0.9689 * x + 1.8758 * y + 0.0415 * z) as f32,
        (0.0557 * x - 0.2040 * y + 1.0570 * z) as f32,
    )
    .max(Vec3::ZERO);
    rgb / rgb.dot(Vec3::new(0.2126, 0.7152, 0.0722))
}

#[cfg(test)]
mod tests {
    use super::super::{build_scene, PtOpts, Rng};
    use super::*;
    use serde_json::json;

    #[test]
    fn flux_survives_area_temperature_and_round_trip() {
        let mut engine = crate::Engine::new();
        let run = |e: &mut crate::Engine, command: serde_json::Value| {
            let result = e.exec_json(&command.to_string());
            assert_eq!(result["ok"], true, "{result}");
            result
        };
        let name = "Warm diffuser";
        run(
            &mut engine,
            json!({"cmd":"material","name":name,"emission":3}),
        );
        for i in 0..2 {
            let face = run(
                &mut engine,
                json!({"cmd":"rect","from":[i,0,0],"to":[i+1,1,0]}),
            )["face"]
                .clone();
            run(
                &mut engine,
                json!({"cmd":"paint","ids":[face],"material":name}),
            );
            for (lm, k) in [(800, 2700), (1600, 6500), (800, 10000), (800, 2000)] {
                run(
                    &mut engine,
                    json!({"cmd":"material","name":name,"lamp":{"lumens":lm,"kelvin":k}}),
                );
                let file = crate::format::to_string(&engine.model).unwrap();
                assert!(file.contains("\"material_lamp\""));
                let model = serde_json::from_str(&file).unwrap();
                let opts = PtOpts {
                    ground: false,
                    sky_strength: 0.0,
                    sun_strength: 0.0,
                    ..Default::default()
                };
                let s = build_scene(&model, &opts);
                let sample = |z| {
                    s.trace(Vec3::new(0.5, 0.25, z), -Vec3::Z * z, 2, &mut Rng::new(2))
                        .0
                };
                let rgb = sample(1.0);
                let y = rgb.dot(Vec3::new(0.2126, 0.7152, 0.0722));
                let recovered = y * 32.0 * std::f32::consts::PI * (i + 1) as f32;
                assert!((recovered - lm as f32).abs() < 0.01, "{recovered} lm");
                assert_eq!(sample(-1.0), Vec3::ZERO);
                if k == 2700 {
                    assert!(rgb.x > rgb.y && rgb.y > rgb.z);
                }
                if k == 10000 {
                    assert!(rgb.z > rgb.x);
                }
            }
        }
        run(
            &mut engine,
            json!({"cmd":"material","name":name,"lamp":{"lumens":0,"kelvin":2700}}),
        );
        assert!(build_scene(&engine.model, &PtOpts::default())
            .lamps
            .is_empty());
        run(
            &mut engine,
            json!({"cmd":"material","name":name,"clear_lamp":true}),
        );
        let mat = &engine.model.materials[name];
        assert!(mat.lamp.is_none());
        assert!(!crate::format::to_string(&engine.model).unwrap().contains("material_lamp"));
        assert_eq!(mat.emission, Some(3.0));
    }

    #[test]
    fn a_small_panel_follows_inverse_square_at_distance() {
        let mut e = crate::Engine::new();
        let face = e.exec_json(r#"{"cmd":"rect","from":[-0.05,-0.05,0],"to":[0.05,0.05,0]}"#)
            ["face"]
            .clone();
        assert_eq!(
            e.exec_json(r#"{"cmd":"material","name":"Panel","lamp":{"lumens":800,"kelvin":2700}}"#)
                ["ok"],
            true
        );
        assert_eq!(
            e.exec_json(&json!({"cmd":"paint","ids":[face],"material":"Panel"}).to_string())["ok"],
            true
        );
        // A diffuse receiver above the panel, seen from its underside.
        assert_eq!(
            e.exec_json(r#"{"cmd":"rect","from":[-1,-1,2],"to":[1,1,2]}"#)["ok"],
            true
        );
        let opts = PtOpts {
            ground: false,
            sky_strength: 0.0,
            sun_strength: 0.0,
            ..Default::default()
        };
        let light = |model: &crate::model::Model| {
            let scene = build_scene(model, &opts);
            (1..=128)
                .map(|seed| scene.trace(Vec3::Z, Vec3::Z, 2, &mut Rng::new(seed)).0.x)
                .sum::<f32>()
        };
        let near = light(&e.model);
        for v in e.model.vertices.values_mut() {
            if v.p.z > 1.0 {
                v.p.z = 4.0;
            }
        }
        let far = light(&e.model);
        assert!((near / far - 4.0).abs() < 0.08, "{near} / {far}");
    }

    #[test]
    fn invalid_lights_cannot_enter_the_model() {
        for lamp in [
            json!({"lumens":-1,"kelvin":2700}),
            json!({"lumens":1,"kelvin":0}),
            json!({"lumens":1,"kelvin":10001}),
        ] {
            assert!(serde_json::from_value::<crate::model::Lamp>(lamp).is_err());
        }
    }
}
