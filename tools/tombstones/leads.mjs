#!/usr/bin/env node
// The cheap dead-code scan (docs/dev/tombstones.md, "Cadence"): exported TypeScript names in app/src and `pub fn`s in
// core/src whose name appears nowhere else in the repo. No test run needed, so it can run on every pull request.
// A hit is a lead, not a verdict: a name used only through a string table or `window.x` still shows up here.
//   node tools/tombstones/leads.mjs [--root <dir>] [--github]     (--github prints ::warning:: annotations)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SEARCHED = ["core", "app/src", "app/src-tauri", "app/tests", "tools", "plugins", "docs"];
const TEXT_FILE = /\.(rs|tsx?|mjs|rb|md|json|toml)$/;
const TS_EXPORT = /^export\s+(?:async\s+)?(?:function\*?|const|let|class|type|interface|enum)\s+([A-Za-z_$][\w$]*)/gm;
const RUST_PUB_FN = /^\s*pub(?:\(crate\))?\s+(?:const\s+)?fn\s+(\w+)/gm;

const escapeRe = (s) => s.replace(/[$\\^.*+?()[\]{}|]/g, "\\$&");
const lineAt = (text, off) => text.slice(0, off).split("\n").length;

/** `files` is a Map of repo path to text. Returns [{ file, name, line }] for names that occur once in all of it. */
export function findLeads(files) {
  const all = [...files.values()].join("\n");
  const leads = [];
  const scan = (file, text, re) => {
    for (const m of text.matchAll(re)) {
      const seen = all.match(new RegExp(`(?<![\\w$])${escapeRe(m[1])}(?![\\w$])`, "g"));
      if ((seen?.length ?? 0) <= 1) leads.push({ file, name: m[1], line: lineAt(text, m.index) });
    }
  };
  for (const [file, text] of files) {
    if (/^app\/src\/.*\.tsx?$/.test(file) && !/\.d\.ts$/.test(file)) scan(file, text, TS_EXPORT);
    else if (/^core\/src\/.*\.rs$/.test(file)) scan(file, text, RUST_PUB_FN);
  }
  return leads;
}

export function readRepo(root) {
  const listed = execFileSync("git", ["-C", root, "ls-files", ...SEARCHED], { encoding: "utf8", maxBuffer: 1 << 28 });
  const files = new Map();
  for (const f of listed.split("\n")) {
    if (TEXT_FILE.test(f) && fs.existsSync(path.join(root, f))) files.set(f, fs.readFileSync(path.join(root, f), "utf8"));
  }
  return files;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--root");
  const root = at >= 0 ? args[at + 1] : process.cwd();
  const leads = findLeads(readRepo(root));
  for (const l of leads) {
    console.log(args.includes("--github") ? `::warning file=${l.file},line=${l.line}::${l.name} is never mentioned anywhere else (tombstone lead)` : `${l.file}:${l.line} ${l.name}`);
  }
  console.log(`${leads.length} lead(s). Remove what grep and the tests prove unused; tombstone the rest (docs/dev/tombstones.md).`);
}
