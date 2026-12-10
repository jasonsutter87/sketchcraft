//! A phone keeps the model in its private data folder; the Plugins and Library folders follow it there (they had been
//! looked for under HOME, which is the read-only "/" on Android). Its own test program: the setting is once per process.
use std::path::PathBuf;

#[test]
fn the_phone_doc_moves_the_folders_beside_it() {
    if std::env::var_os("SKETCHCRAFT_DOC").is_some() {
        return; // the override wins, by design
    }
    let doc = PathBuf::from("/data/user/0/app.example/files/live.sketchcraft");
    sketchcraft::live::set_phone_doc(doc.clone());
    assert_eq!(sketchcraft::live::default_doc(), doc);
    assert_eq!(sketchcraft::plugins::dir(), doc.parent().unwrap().join("Plugins"));
}
