import { describe, expect, it } from "vitest";
import filePaths from "../src-tauri/gen/android/app/src/main/res/xml/file_paths.xml?raw";
import activity from "../src-tauri/gen/android/app/src/main/java/com/jasonsutter/sketchcraft/MainActivity.kt?raw";
import manifest from "../src-tauri/gen/android/app/src/main/AndroidManifest.xml?raw";

const read = (p: string) => (p.endsWith("file_paths.xml") ? filePaths : manifest);

describe("Android file sharing", () => {
  it("the FileProvider shares only a folder in the app's own cache", () => {
    const paths = read("res/xml/file_paths.xml").replace(/<!--[\s\S]*?-->/g, "");
    expect(paths).not.toMatch(/external-path|external-files-path|external-media-path|root-path|files-path/);
    expect(paths).not.toMatch(/path="\.?\/?"/);
    expect(paths).toMatch(/<cache-path [^>]*path="shared\/"/);
  });

  it("the app's data is not included in device backups", () => {
    expect(read("AndroidManifest.xml")).toContain('android:allowBackup="false"');
  });

  it("the provider is not exported, and cleartext stays a build setting", () => {
    const m = read("AndroidManifest.xml");
    const provider = m.slice(m.indexOf("<provider"), m.indexOf("</provider>"));
    expect(provider).toContain('android:exported="false"');
    expect(m).toContain('android:usesCleartextTraffic="${usesCleartextTraffic}"');
  });
});

describe("Android on-screen keyboard", () => {
  // drawn edge to edge, the window is not resized for the keyboard unless the app pads itself by it
  it("the window resizes for the keyboard, and the app pads itself by its height", () => {
    expect(manifest).toContain('android:windowSoftInputMode="adjustResize"');
    expect(activity).toMatch(/Type\.ime\(\)/);
    expect(activity).toMatch(/maxOf\(bars\.bottom, keyboard\.bottom\)/);
  });
});
