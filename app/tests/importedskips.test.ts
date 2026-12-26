import { expect, it, vi } from "vitest";

it("says which material files were too big to read, apart from the pictures", async () => {
  vi.stubGlobal("window", { location: { search: "" } });
  const { importedSkips } = await import("../src/usefiles");
  expect(importedSkips({ ok: true })).toBe("");
  expect(importedSkips({ ok: true, material_files_left_out: ["a.mtl"] })).toBe(" Some colors are missing: a.mtl was too big to read.");
  expect(importedSkips({ ok: true, material_files_left_out: ["a.mtl", "b.mtl"], skipped_pictures: ["x: broken"] })).toBe(
    " 1 picture was left out: x: broken. Some colors are missing: a.mtl, b.mtl were too big to read.",
  );
});
