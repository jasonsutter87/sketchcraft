// Linux without a GPU (#619): WebKitGTK's DMA-BUF renderer needs a DRM render node (/dev/dri/renderD*). In a
// container on a phone (Termux:X11, Tiny Container, proot), over VNC, or in a VM without one, the window can draw and
// still take no clicks, so the welcome screen can't be closed. Without a render node there is no GPU to lose: WebKit's
// software paths are turned on before the webview starts. Anything the person set themselves is left alone.

/// WebKit's own switches for drawing without a GPU
pub const FALLBACKS: [&str; 2] = ["WEBKIT_DISABLE_DMABUF_RENDERER", "WEBKIT_DISABLE_COMPOSITING_MODE"];
/// where Linux lists its GPUs' render nodes
const DRI: &str = "/dev/dri";
const RENDER_NODE: &str = "renderD";

/// The switches to set: all of FALLBACKS that aren't set already, when there's no render node; none otherwise.
pub fn needed(has_render_node: bool, is_set: impl Fn(&str) -> bool) -> Vec<&'static str> {
    if has_render_node {
        return vec![];
    }
    FALLBACKS.into_iter().filter(|k| !is_set(k)).collect()
}

/// Whether this machine has a render node this program can open.
fn has_render_node() -> bool {
    let Ok(dir) = std::fs::read_dir(DRI) else { return false };
    dir.flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with(RENDER_NODE))
        .any(|e| std::fs::OpenOptions::new().read(true).write(true).open(e.path()).is_ok())
}

/// Turn the software paths on when there's no GPU. Call first thing, before any thread or the webview starts.
pub fn apply() {
    for key in needed(has_render_node(), |k| std::env::var_os(k).is_some()) {
        eprintln!("sketchcraft: no GPU render node in {DRI}, setting {key}=1");
        std::env::set_var(key, "1");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn without_a_render_node_both_software_paths_are_turned_on() {
        assert_eq!(needed(false, |_| false), FALLBACKS.to_vec());
    }

    #[test]
    fn with_a_gpu_nothing_changes() {
        assert!(needed(true, |_| false).is_empty());
    }

    #[test]
    fn what_the_person_set_themselves_is_left_alone() {
        assert_eq!(needed(false, |k| k == FALLBACKS[0]), vec![FALLBACKS[1]]);
    }
}
