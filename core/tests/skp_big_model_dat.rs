//! A SketchUp 2021+ file whose model.dat unpacks to more than 256 MB (a 172 MB file from a tester did): the person
//! opening it gets past the size limit, while an agent's or a plugin's import keeps the 256 MB one and says so.
use glam::DVec3;
use sketchcraft::model::Model;
use std::io::Write;
use std::path::PathBuf;

/// The v21 corpus file's header (everything before its archive), then an archive holding a 300 MB model.dat of zeros.
fn big_file() -> Vec<u8> {
    let real = std::fs::read(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/skp_corpus/v21-components.skp")).unwrap();
    let at = sketchcraft::skp_vff::zip_start(&real).unwrap();
    let mut out = real[..at].to_vec();
    let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
    let o = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated).large_file(true);
    zip.start_file("model.dat", o).unwrap();
    let mb = vec![0u8; 1 << 20];
    for _ in 0..300 {
        zip.write_all(&mb).unwrap();
    }
    out.extend(zip.finish().unwrap().into_inner());
    out
}

#[test]
fn a_model_dat_over_256_mb() {
    let d = big_file();
    assert!(d.len() < 4 << 20, "zeros pack small: {} bytes", d.len());

    // an agent's, a plugin's or the library's import: the 256 MB limit, said plainly
    let e = sketchcraft::skp::import(&mut Model::default(), &d, DVec3::ZERO, "big").unwrap_err().to_string();
    assert!(e.contains("model.dat") && e.contains("300 MB once unpacked") && e.contains("up to 256 MB"), "{e}");

    // the person's own pick reads the whole model.dat; these zeros aren't a model, so what stops it now is the layout
    let e = sketchcraft::skp::import_person_file(&mut Model::default(), &d, DVec3::ZERO, "big").unwrap_err().to_string();
    assert!(!e.contains("MB"), "the size limit still stopped it: {e}");
    assert!(e.contains("layout") || e.contains("model.dat"), "{e}");

    // and the person's limit doesn't leak into the next import
    let e = sketchcraft::skp::import(&mut Model::default(), &d, DVec3::ZERO, "big").unwrap_err().to_string();
    assert!(e.contains("up to 256 MB"), "{e}");
}

/// A file handed over by value (what Open and Import do, #580) reads the same as one lent: same model, same limits,
/// and the person's limit is off again afterwards.
#[test]
fn an_owned_file_imports_like_a_lent_one() {
    let real = std::fs::read(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/skp_corpus/v21-components.skp")).unwrap();
    let mut lent = Model::default();
    let mut owned = Model::default();
    let a = sketchcraft::skp::import(&mut lent, &real, DVec3::ZERO, "x").unwrap();
    let b = sketchcraft::skp::import_owned(&mut owned, real, DVec3::ZERO, "x", false).unwrap();
    assert_eq!((a.faces, a.components, a.placed, a.scenes), (b.faces, b.components, b.placed, b.scenes));
    assert_eq!(lent.faces.len(), owned.faces.len());

    let big = big_file();
    let e = sketchcraft::skp::import_owned(&mut Model::default(), big.clone(), DVec3::ZERO, "big", false).unwrap_err().to_string();
    assert!(e.contains("up to 256 MB"), "{e}");
    let e = sketchcraft::skp::import_owned(&mut Model::default(), big.clone(), DVec3::ZERO, "big", true).unwrap_err().to_string();
    assert!(!e.contains("MB"), "{e}");
    let e = sketchcraft::skp::import(&mut Model::default(), &big, DVec3::ZERO, "big").unwrap_err().to_string();
    assert!(e.contains("up to 256 MB"), "{e}");
}
