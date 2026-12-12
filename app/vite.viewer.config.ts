import { defineConfig } from "vite";

// The page File > Export > Web page writes (src/viewer): one classic script (a module script does not load from a file:// page) and
// one style sheet, built into public/export-viewer/ for the app to hand to the engine along with the model.
export const VIEWER_OUT = "public/export-viewer";

export default defineConfig({
  publicDir: false,
  build: {
    outDir: VIEWER_OUT,
    emptyOutDir: true,
    // the same browsers as the app (see vite.config.ts)
    target: ["safari15", "chrome100", "firefox100"],
    cssCodeSplit: false,
    lib: { entry: "src/viewer/embedded.ts", name: "SketchCraftViewer", formats: ["iife"], fileName: () => "viewer.js", cssFileName: "viewer" },
  },
  define: { "import.meta.env.DEV": "false" },
});
